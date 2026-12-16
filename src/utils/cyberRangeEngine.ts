// Pure TypeScript Server-Authoritative 1v1–6v6 Multiplayer Cyber Range & Real-Machine KotH Engine
// Supports:
//  1) Real-Machine Lab Mode (authorized private LAN / WireGuard VPN matches where actual
//     Kali, Parrot, Arch, Windows, and PlatyPiOS player machines register as live nodes,
//     report sandbox king.txt ownership via an opt-in Host Beacon Agent, and verify flag captures).
//  2) Sandboxed Practice Range Mode (built-in 3–5 node topology with unknown hidden flaws).
// Zero Node-only imports so both server.ts and React components share identical types and rules.

export const MIN_PLAYERS_PER_TEAM = 1;
export const MAX_PLAYERS_PER_TEAM = 6;
export const MAX_TOTAL_PLAYERS = MAX_PLAYERS_PER_TEAM * 2;
export const MIN_MATCH_DURATION_SEC = 120; // 2 minutes
export const MAX_MATCH_DURATION_SEC = 1800; // 30 minutes
export const DEFAULT_MATCH_DURATION_SEC = 600; // 10 minutes
export const ACTION_COOLDOWN_MS = 2500;

export type TeamSize = 1 | 2 | 3 | 4 | 5 | 6;
export type CyberTeam = 'blue' | 'red';
export type ArenaMode = 'real-machines' | 'sandbox-range';

export const TEAM_SIZE_OPTIONS: Array<{
  size: TeamSize;
  label: string;
  title: string;
  description: string;
}> = [
  { size: 1, label: '1v1', title: '1v1 Duel', description: 'Head-to-head single host or 3-node fast skirmish.' },
  { size: 2, label: '2v2', title: '2v2 Pair Ops', description: 'Two defenders vs. two challengers across the subnet.' },
  { size: 3, label: '3v3', title: '3v3 Squad', description: 'Balanced tactical team with dedicated recon, exploit, and IR roles.' },
  { size: 4, label: '4v4', title: '4v4 Strike', description: 'Multi-vector attack & defense across 4–5 networked machines.' },
  { size: 5, label: '5v5', title: '5v5 Range', description: '10-player enterprise or real-machine lab takeover.' },
  { size: 6, label: '6v6', title: '6v6 Full Platoon', description: 'Full-scale 12-player cyber warfare across up to 6 real defending machines.' },
];

export type PlayerOsPlatform =
  | 'kali-linux'
  | 'parrot-os'
  | 'arch-blackarch'
  | 'windows-secops'
  | 'platypi-os';

export type RangeScenarioId =
  | 'outback-enterprise'
  | 'cloud-devops-mesh'
  | 'industrial-scada-grid'
  | 'tactical-wireless-hq'
  | 'fintech-vault-bank'
  | 'hospital-iot-campus';

export type VulnCategory =
  | 'network-service'
  | 'credential-hash'
  | 'binary-firmware'
  | 'web-api'
  | 'misconfiguration';

export type MatchPhase = 'lobby' | 'active' | 'finished';

export type RangeActionType =
  | 'blue-hunt'
  | 'blue-patch'
  | 'blue-ids'
  | 'blue-reclaim'
  | 'red-recon'
  | 'red-analyze'
  | 'red-capture'
  | 'red-fortify';

export interface SecurityToolKit {
  id: string;
  name: string;
  osSupport: PlayerOsPlatform[];
  teamAffinity: CyberTeam | 'both';
  specialty: VulnCategory | 'defense-ids' | 'remediation';
  tagline: string;
  bonusLabel: string;
}

export const OS_PLATFORM_CATALOG: Array<{
  id: PlayerOsPlatform;
  label: string;
  shortLabel: string;
  badgeColor: string;
  description: string;
}> = [
  {
    id: 'kali-linux',
    label: 'Kali Linux',
    shortLabel: 'Kali',
    badgeColor: 'sky',
    description: 'Debian security OS with Metasploit, Nmap, Wireshark, John the Ripper, and Ghidra.',
  },
  {
    id: 'parrot-os',
    label: 'Parrot Security OS',
    shortLabel: 'Parrot OS',
    badgeColor: 'emerald',
    description: 'Lightweight security OS built for portable wireless, privacy, and lab ranges.',
  },
  {
    id: 'arch-blackarch',
    label: 'Arch / BlackArch',
    shortLabel: 'Arch',
    badgeColor: 'indigo',
    description: 'Rolling-release Linux with modular reverse-engineering and binary inspection kits.',
  },
  {
    id: 'windows-secops',
    label: 'Windows SecOps',
    shortLabel: 'Windows',
    badgeColor: 'amber',
    description: 'Windows workstation with PowerShell, Sysmon, WinDbg, Wireshark, and Defender.',
  },
  {
    id: 'platypi-os',
    label: 'PlatyPiOS USB',
    shortLabel: 'PlatyPiOS',
    badgeColor: 'rose',
    description: 'Portable multi-OS PlatyPi flash-drive environment synced with Gotchi companions.',
  },
];

export const SECURITY_TOOL_CATALOG: SecurityToolKit[] = [
  {
    id: 'metasploit',
    name: 'Metasploit Framework',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'red',
    specialty: 'network-service',
    tagline: 'Authorized lab service validation & verification module suite.',
    bonusLabel: '+35% Network Service Validation',
  },
  {
    id: 'john-the-ripper',
    name: 'John the Ripper / Hashcat',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'both',
    specialty: 'credential-hash',
    tagline: 'Password strength auditing & weak credential hash verification toolkit.',
    bonusLabel: '+35% Credential & Hash Audit',
  },
  {
    id: 'ghidra',
    name: 'Ghidra Reverse Engineering',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'both',
    specialty: 'binary-firmware',
    tagline: 'Open-source binary & embedded firmware static analysis framework.',
    bonusLabel: '+35% Binary & Firmware Analysis',
  },
  {
    id: 'nmap-wireshark',
    name: 'Nmap + Wireshark / tshark',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'both',
    specialty: 'misconfiguration',
    tagline: 'Deep packet capture, service fingerprinting, and lab topology discovery.',
    bonusLabel: '+30% Recon & Threat Hunt Speed',
  },
  {
    id: 'burp-zap',
    name: 'Burp Suite / OWASP ZAP',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'both',
    specialty: 'web-api',
    tagline: 'HTTP/API proxy inspection and web authorization verification workbench.',
    bonusLabel: '+35% Web & API Flaw Discovery',
  },
  {
    id: 'suricata-zeek',
    name: 'Suricata + Zeek IDS',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'platypi-os'],
    teamAffinity: 'blue',
    specialty: 'defense-ids',
    tagline: 'Real-time network intrusion detection and anomalous traffic alerting.',
    bonusLabel: '+40% IDS Detection & Alerting',
  },
  {
    id: 'wazuh-sysmon',
    name: 'Wazuh SIEM + Sysmon / Patch Kit',
    osSupport: ['kali-linux', 'parrot-os', 'arch-blackarch', 'windows-secops', 'platypi-os'],
    teamAffinity: 'blue',
    specialty: 'remediation',
    tagline: 'Endpoint telemetry, rapid patching, firewall hardening, and IR containment.',
    bonusLabel: '+35% Patch & Reclaim Speed',
  },
];

export interface RangeScenarioTemplate {
  id: RangeScenarioId;
  name: string;
  subtitle: string;
  difficulty: 'Standard' | 'Advanced' | 'Hardcore';
  defaultSubnet: string;
  realLabBriefing: string;
  recommendedTools: string[];
  nodes: Array<{
    id: string;
    name: string;
    role: string;
    ip: string;
    x: number;
    y: number;
    linksTo: string[];
  }>;
}

export const RANGE_SCENARIOS: RangeScenarioTemplate[] = [
  {
    id: 'outback-enterprise',
    name: 'Outback Enterprise Core',
    subtitle: 'Corporate DMZ, Identity Bastion, API Cluster, Data Vault & Telemetry Core',
    difficulty: 'Standard',
    defaultSubnet: '10.42.0.0/24',
    realLabBriefing:
      'Blue Team defends a mixed Linux/Windows corporate LAN (SSH, SMB, web APIs, AD/SSO). Red Team enumerates exposed services and escalates to capture host flags before 00:00.',
    recommendedTools: ['Metasploit', 'Nmap + Wireshark', 'John the Ripper', 'Wazuh + Sysmon'],
    nodes: [
      {
        id: 'edge-gw',
        name: 'Edge Gateway',
        role: 'DMZ Perimeter Router & VPN',
        ip: '10.42.0.1',
        x: 16,
        y: 50,
        linksTo: ['auth-bastion', 'api-cluster'],
      },
      {
        id: 'auth-bastion',
        name: 'Identity Bastion',
        role: 'Active Directory & SSO Broker',
        ip: '10.42.1.10',
        x: 44,
        y: 22,
        linksTo: ['edge-gw', 'data-vault', 'domain-core'],
      },
      {
        id: 'api-cluster',
        name: 'App & API Cluster',
        role: 'Web Gateway & Microservices',
        ip: '10.42.2.20',
        x: 44,
        y: 78,
        linksTo: ['edge-gw', 'data-vault', 'domain-core'],
      },
      {
        id: 'data-vault',
        name: 'Data Vault',
        role: 'Encrypted Storage & Backups',
        ip: '10.42.3.30',
        x: 72,
        y: 26,
        linksTo: ['auth-bastion', 'api-cluster', 'domain-core'],
      },
      {
        id: 'domain-core',
        name: 'Telemetry Core',
        role: 'Root Management & Firmware Hub',
        ip: '10.42.4.40',
        x: 84,
        y: 66,
        linksTo: ['auth-bastion', 'api-cluster', 'data-vault'],
      },
    ],
  },
  {
    id: 'cloud-devops-mesh',
    name: 'Cloud DevOps & K8s Mesh',
    subtitle: 'Ingress Proxy, CI/CD Runner, Secrets KMS, Container Registry & K8s Control Plane',
    difficulty: 'Advanced',
    defaultSubnet: '172.24.0.0/24',
    realLabBriefing:
      'Containerized lab subnet featuring CI/CD build runners, Docker/K8s APIs, and internal secret stores. Ideal for Burp/ZAP web auditing, JWT/token checks, and Suricata traffic defense.',
    recommendedTools: ['Burp / ZAP', 'John the Ripper', 'Nmap + Wireshark', 'Suricata + Zeek'],
    nodes: [
      {
        id: 'ingress-lb',
        name: 'Ingress Proxy',
        role: 'TLS Edge & API Router',
        ip: '172.24.0.5',
        x: 15,
        y: 50,
        linksTo: ['ci-runner', 'registry-node'],
      },
      {
        id: 'ci-runner',
        name: 'CI/CD Pipeline',
        role: 'Build & Artifact Runner',
        ip: '172.24.1.14',
        x: 45,
        y: 22,
        linksTo: ['ingress-lb', 'secrets-kms', 'k8s-control'],
      },
      {
        id: 'registry-node',
        name: 'Container Registry',
        role: 'Image Store & Scanner',
        ip: '172.24.2.22',
        x: 45,
        y: 78,
        linksTo: ['ingress-lb', 'k8s-control'],
      },
      {
        id: 'secrets-kms',
        name: 'Secrets Vault KMS',
        role: 'Key & Token Custodian',
        ip: '172.24.3.31',
        x: 74,
        y: 26,
        linksTo: ['ci-runner', 'k8s-control'],
      },
      {
        id: 'k8s-control',
        name: 'K8s Control Plane',
        role: 'Cluster Orchestrator',
        ip: '172.24.4.44',
        x: 84,
        y: 66,
        linksTo: ['ci-runner', 'registry-node', 'secrets-kms'],
      },
    ],
  },
  {
    id: 'industrial-scada-grid',
    name: 'Industrial OT & RF Grid',
    subtitle: 'RF Concentrator, HMI Operator Deck, Telemetry Historian, PLC Bus & Safety Core',
    difficulty: 'Hardcore',
    defaultSubnet: '192.168.88.0/24',
    realLabBriefing:
      'Embedded firmware, Sub-GHz/LoRa field bridges, and Windows HMI control consoles. Tailored for Ghidra binary/firmware reverse engineering alongside live host hardening.',
    recommendedTools: ['Ghidra', 'Metasploit', 'Wazuh + Sysmon', 'Suricata + Zeek'],
    nodes: [
      {
        id: 'rf-gateway',
        name: 'RF Concentrator',
        role: 'Sub-GHz & LoRa Field Bridge',
        ip: '192.168.88.1',
        x: 16,
        y: 50,
        linksTo: ['hmi-console', 'historian-db'],
      },
      {
        id: 'hmi-console',
        name: 'HMI Operator Deck',
        role: 'Windows OT Control Console',
        ip: '192.168.88.12',
        x: 44,
        y: 22,
        linksTo: ['rf-gateway', 'plc-bus', 'safety-relay'],
      },
      {
        id: 'historian-db',
        name: 'Telemetry Historian',
        role: 'Time-Series Sensor Store',
        ip: '192.168.88.24',
        x: 44,
        y: 78,
        linksTo: ['rf-gateway', 'plc-bus'],
      },
      {
        id: 'plc-bus',
        name: 'PLC Firmware Bus',
        role: 'Embedded Field Controllers',
        ip: '192.168.88.35',
        x: 74,
        y: 28,
        linksTo: ['hmi-console', 'historian-db', 'safety-relay'],
      },
      {
        id: 'safety-relay',
        name: 'Grid Safety Core',
        role: 'Master Breaker Telemetry',
        ip: '192.168.88.50',
        x: 84,
        y: 66,
        linksTo: ['hmi-console', 'plc-bus'],
      },
    ],
  },
  {
    id: 'tactical-wireless-hq',
    name: 'Tactical Wi-Fi & Mesh Field HQ',
    subtitle: 'Field Access Point, Captive Auth, LoRa Mesh Relay, SDR Capture Rig & Ops Server',
    difficulty: 'Standard',
    defaultSubnet: '10.88.0.0/24',
    realLabBriefing:
      'Portable field network using PlatyPiOS USBs, Kali/Parrot laptops, and local Wi-Fi/BLE/LoRa lab gear. Fast-paced credential audits, captive portal defense, and packet capture.',
    recommendedTools: ['Nmap + Wireshark', 'John the Ripper', 'Burp / ZAP', 'Suricata + Zeek'],
    nodes: [
      {
        id: 'field-ap',
        name: 'Field Access Point',
        role: '802.11ax Tactical Wireless Edge',
        ip: '10.88.0.1',
        x: 16,
        y: 50,
        linksTo: ['captive-auth', 'lora-relay'],
      },
      {
        id: 'captive-auth',
        name: 'Captive Auth Portal',
        role: 'RADIUS & Voucher Web Portal',
        ip: '10.88.1.11',
        x: 44,
        y: 22,
        linksTo: ['field-ap', 'sdr-rig', 'ops-cmd'],
      },
      {
        id: 'lora-relay',
        name: 'LoRa Mesh Relay',
        role: 'Meshtastic & Sub-GHz Bridge',
        ip: '10.88.2.19',
        x: 44,
        y: 78,
        linksTo: ['field-ap', 'ops-cmd'],
      },
      {
        id: 'sdr-rig',
        name: 'SDR Capture Rig',
        role: 'RF Telemetry & PCAP Collector',
        ip: '10.88.3.28',
        x: 74,
        y: 26,
        linksTo: ['captive-auth', 'ops-cmd'],
      },
      {
        id: 'ops-cmd',
        name: 'Ops Command Host',
        role: 'PlatyPi Field Mission Server',
        ip: '10.88.4.40',
        x: 84,
        y: 66,
        linksTo: ['captive-auth', 'lora-relay', 'sdr-rig'],
      },
    ],
  },
  {
    id: 'fintech-vault-bank',
    name: 'ShadowBank FinTech Vault',
    subtitle: 'Public API Gateway, Payment Switch, Ledger DB, HSM Signing Node & Fraud SIEM',
    difficulty: 'Hardcore',
    defaultSubnet: '172.18.0.0/24',
    realLabBriefing:
      'High-stakes financial core with strict API auth boundaries, database ledgers, and hardware signing daemons. Rewards deep binary/API auditing and rapid Blue incident response.',
    recommendedTools: ['Burp / ZAP', 'Ghidra', 'Metasploit', 'Wazuh + Sysmon'],
    nodes: [
      {
        id: 'bank-gw',
        name: 'Public API Gateway',
        role: 'OpenBanking TLS & OAuth Edge',
        ip: '172.18.0.10',
        x: 16,
        y: 50,
        linksTo: ['pay-switch', 'fraud-siem'],
      },
      {
        id: 'pay-switch',
        name: 'Payment Switch',
        role: 'ISO-8583 & Wire Clearing Engine',
        ip: '172.18.1.20',
        x: 44,
        y: 22,
        linksTo: ['bank-gw', 'ledger-db', 'hsm-signer'],
      },
      {
        id: 'fraud-siem',
        name: 'Fraud SIEM Core',
        role: 'Live Anomaly & Log Aggregator',
        ip: '172.18.2.25',
        x: 44,
        y: 78,
        linksTo: ['bank-gw', 'ledger-db'],
      },
      {
        id: 'ledger-db',
        name: 'Ledger DB Cluster',
        role: 'Replicated Settlement Store',
        ip: '172.18.3.30',
        x: 74,
        y: 26,
        linksTo: ['pay-switch', 'fraud-siem', 'hsm-signer'],
      },
      {
        id: 'hsm-signer',
        name: 'HSM Signing Vault',
        role: 'Cryptographic Key Custodian',
        ip: '172.18.4.50',
        x: 84,
        y: 66,
        linksTo: ['pay-switch', 'ledger-db'],
      },
    ],
  },
  {
    id: 'hospital-iot-campus',
    name: 'MedCore IoT & Clinical Campus',
    subtitle: 'Clinical Firewall, EHR Portal, PACS Imaging, Telemetry IoT Hub & Backup DC',
    difficulty: 'Advanced',
    defaultSubnet: '192.168.60.0/24',
    realLabBriefing:
      'Segmented campus network blending legacy Windows clinical portals, embedded IoT telemetry devices, and backup domain controllers. Balanced for 2v2 through 5v5 defense drills.',
    recommendedTools: ['Nmap + Wireshark', 'Ghidra', 'John the Ripper', 'Wazuh + Sysmon'],
    nodes: [
      {
        id: 'clin-fw',
        name: 'Clinical Firewall',
        role: 'Guest / Clinical VLAN Boundary',
        ip: '192.168.60.1',
        x: 16,
        y: 50,
        linksTo: ['ehr-portal', 'iot-hub'],
      },
      {
        id: 'ehr-portal',
        name: 'EHR Patient Portal',
        role: 'Web Portal & Records API',
        ip: '192.168.60.15',
        x: 44,
        y: 22,
        linksTo: ['clin-fw', 'pacs-store', 'backup-dc'],
      },
      {
        id: 'iot-hub',
        name: 'IoT Telemetry Hub',
        role: 'Embedded Medical Device Broker',
        ip: '192.168.60.27',
        x: 44,
        y: 78,
        linksTo: ['clin-fw', 'pacs-store'],
      },
      {
        id: 'pacs-store',
        name: 'PACS Imaging Node',
        role: 'DICOM Archive & File Shares',
        ip: '192.168.60.38',
        x: 74,
        y: 26,
        linksTo: ['ehr-portal', 'iot-hub', 'backup-dc'],
      },
      {
        id: 'backup-dc',
        name: 'Campus Backup DC',
        role: 'Windows Directory & Recovery Core',
        ip: '192.168.60.52',
        x: 84,
        y: 66,
        linksTo: ['ehr-portal', 'pacs-store'],
      },
    ],
  },
];

interface VulnBlueprint {
  code: string;
  title: string;
  category: VulnCategory;
  severity: 'medium' | 'high' | 'critical';
  recommendedRedTool: string;
  recommendedBlueFix: string;
  summary: string;
}

const VULN_BLUEPRINTS: VulnBlueprint[] = [
  {
    code: 'CVE-LAB-101',
    title: 'Weak Legacy Service Hash Store',
    category: 'credential-hash',
    severity: 'high',
    recommendedRedTool: 'John the Ripper / Hashcat',
    recommendedBlueFix: 'Rotate credentials & enforce Argon2id / MFA',
    summary: 'Legacy password hash policy allows offline dictionary strength verification.',
  },
  {
    code: 'CVE-LAB-104',
    title: 'Exposed Legacy RPC Daemon',
    category: 'network-service',
    severity: 'critical',
    recommendedRedTool: 'Metasploit Framework',
    recommendedBlueFix: 'Disable legacy RPC port & apply vendor security patch',
    summary: 'Unauthenticated management RPC endpoint exposed on internal lab subnet.',
  },
  {
    code: 'CVE-LAB-109',
    title: 'Embedded Firmware Parsing Flaw',
    category: 'binary-firmware',
    severity: 'critical',
    recommendedRedTool: 'Ghidra Reverse Engineering',
    recommendedBlueFix: 'Update signed firmware image & enable memory bounds checks',
    summary: 'Static analysis reveals unchecked TLV header length in daemon binary.',
  },
  {
    code: 'CVE-LAB-112',
    title: 'API Role-Check Bypass (BOLA)',
    category: 'web-api',
    severity: 'high',
    recommendedRedTool: 'Burp Suite / OWASP ZAP',
    recommendedBlueFix: 'Enforce strict server-side object authorization middleware',
    summary: 'Admin telemetry endpoint accepts user-scoped bearer tokens without role check.',
  },
  {
    code: 'CVE-LAB-117',
    title: 'Permissive SMB / NFS Share ACL',
    category: 'misconfiguration',
    severity: 'medium',
    recommendedRedTool: 'Nmap + Wireshark / tshark',
    recommendedBlueFix: 'Lock down share ACLs & require SMBv3 signing',
    summary: 'Configuration backup share readable across adjacent lab VLAN segments.',
  },
  {
    code: 'CVE-LAB-123',
    title: 'Default Bootloader Debug Console',
    category: 'binary-firmware',
    severity: 'high',
    recommendedRedTool: 'Ghidra Reverse Engineering',
    recommendedBlueFix: 'Disable serial/UART debug flag & verify secure boot',
    summary: 'Factory diagnostic routine left compiled inside lab firmware image.',
  },
  {
    code: 'CVE-LAB-128',
    title: 'Weak JWT Signing Secret',
    category: 'credential-hash',
    severity: 'high',
    recommendedRedTool: 'John the Ripper / Hashcat',
    recommendedBlueFix: 'Rotate to asymmetric RS256/EdDSA keys & invalidate old tokens',
    summary: 'Session token HMAC key uses a predictable default phrase.',
  },
  {
    code: 'CVE-LAB-134',
    title: 'Unpatched Web Deserialization Route',
    category: 'web-api',
    severity: 'critical',
    recommendedRedTool: 'Burp Suite / OWASP ZAP',
    recommendedBlueFix: 'Replace unsafe serializer with strict JSON schema validation',
    summary: 'Legacy XML/object endpoint processes untrusted payloads without allowlisting.',
  },
  {
    code: 'CVE-LAB-141',
    title: 'Cleartext Telemetry Credentials',
    category: 'misconfiguration',
    severity: 'medium',
    recommendedRedTool: 'Nmap + Wireshark / tshark',
    recommendedBlueFix: 'Enforce mutual TLS 1.3 & rotate telemetry service tokens',
    summary: 'Internal monitoring agent transmits auth headers over unencrypted TCP.',
  },
  {
    code: 'CVE-LAB-147',
    title: 'Outdated Service Banner Flaw',
    category: 'network-service',
    severity: 'critical',
    recommendedRedTool: 'Metasploit Framework',
    recommendedBlueFix: 'Upgrade network daemon & restrict ingress via nftables/firewall',
    summary: 'Outdated daemon version exposes an unpatched session negotiation flaw.',
  },
];

export interface ServerRangeVulnerability {
  id: string;
  code: string;
  title: string;
  category: VulnCategory;
  severity: 'medium' | 'high' | 'critical';
  recommendedRedTool: string;
  recommendedBlueFix: string;
  summary: string;
  discoveredByBlue: boolean;
  discoveredByRed: boolean;
  redValidationProgress: number;
  patched: boolean;
  patchedBy: string | null;
}

export interface ServerRangeNode {
  id: string;
  name: string;
  role: string;
  ip: string;
  x: number;
  y: number;
  linksTo: string[];
  owner: CyberTeam;
  // Real-machine metadata (when registered from an actual defending Blue player's computer!)
  isRealMachine: boolean;
  hostPlayerId: string | null;
  hostOs: PlayerOsPlatform | null;
  exposedPorts: string;
  unknownVulnCountHint: number;
  // Server-only ownership proof flag (never sent to Red Team; Blue owner places it in their lab sandbox!)
  ownershipFlag: string;
  // Server-only host beacon agent secret for automated king.txt heartbeat reporting
  agentSecret: string;
  lastHeartbeatAt: string | null;
  serviceHealth: 'online' | 'degraded' | 'offline';
  idsLevel: number;
  hardeningScore: number;
  redPersistence: number;
  blueReclaimProgress: number;
  lastAlertAt: string | null;
  lastAlertMessage: string | null;
  vulnerabilities: ServerRangeVulnerability[];
}

export interface RangePlayer {
  id: string;
  callsign: string;
  team: CyberTeam;
  osPlatform: PlayerOsPlatform;
  toolId: string;
  machineHostname: string;
  labIp: string;
  connected: boolean;
  isHost: boolean;
  ready: boolean;
  actionsCompleted: number;
  capturesOrPatches: number;
  lastActionAt: number;
  joinedAt: string;
}

export interface RangeFeedEvent {
  id: string;
  timestamp: string;
  visibility: 'all' | CyberTeam;
  kind: 'system' | 'action' | 'capture' | 'patch' | 'alert' | 'chat';
  team?: CyberTeam;
  actorCallsign?: string;
  nodeId?: string;
  message: string;
}

export interface RangeChatMessage {
  id: string;
  timestamp: string;
  channel: 'all' | CyberTeam;
  team: CyberTeam;
  callsign: string;
  text: string;
}

export interface ServerCyberRangeRoom {
  roomCode: string;
  name: string;
  mode: ArenaMode;
  teamSize: TeamSize;
  scenarioId: RangeScenarioId;
  labSubnetHint: string;
  phase: MatchPhase;
  durationSec: number;
  remainingSec: number;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  winner: CyberTeam | 'draw' | null;
  winReason: string;
  blueControlSeconds: number;
  redControlSeconds: number;
  players: RangePlayer[];
  nodes: ServerRangeNode[];
  events: RangeFeedEvent[];
  chat: RangeChatMessage[];
}

export interface ClientRangeVulnerability {
  id: string;
  code: string;
  title: string;
  category: VulnCategory;
  severity: 'medium' | 'high' | 'critical';
  recommendedRedTool: string;
  recommendedBlueFix: string;
  summary: string;
  redValidationProgress: number;
  patched: boolean;
  patchedBy: string | null;
}

export interface ClientRangeNode {
  id: string;
  name: string;
  role: string;
  ip: string;
  x: number;
  y: number;
  linksTo: string[];
  owner: CyberTeam;
  isRealMachine: boolean;
  hostPlayerId: string | null;
  hostOs: PlayerOsPlatform | null;
  exposedPorts: string;
  lastHeartbeatAt: string | null;
  serviceHealth: 'online' | 'degraded' | 'offline';
  // Only shown to the defending Blue owner of that real machine (never leaked to Red Team!)
  ownerFlagPreview: string | null;
  agentSecretPreview: string | null;
  idsLevel: number;
  hardeningScore: number;
  redPersistence: number;
  blueReclaimProgress: number;
  unknownVulnCount: number;
  patchedVulnCount: number;
  totalVulnCount: number;
  lastAlertAt: string | null;
  lastAlertMessage: string | null;
  knownVulnerabilities: ClientRangeVulnerability[];
}

export interface ClientCyberRangeRoomView {
  roomCode: string;
  name: string;
  mode: ArenaMode;
  teamSize: TeamSize;
  scenarioId: RangeScenarioId;
  labSubnetHint: string;
  phase: MatchPhase;
  durationSec: number;
  remainingSec: number;
  startedAt: string | null;
  endedAt: string | null;
  winner: CyberTeam | 'draw' | null;
  winReason: string;
  blueOwnedCount: number;
  redOwnedCount: number;
  totalNodeCount: number;
  blueControlSeconds: number;
  redControlSeconds: number;
  players: RangePlayer[];
  nodes: ClientRangeNode[];
  events: RangeFeedEvent[];
  chat: RangeChatMessage[];
}

export interface RoomDirectorySummary {
  roomCode: string;
  name: string;
  mode: ArenaMode;
  teamSize: TeamSize;
  scenarioId: RangeScenarioId;
  phase: MatchPhase;
  durationSec: number;
  remainingSec: number;
  bluePlayers: number;
  redPlayers: number;
  maxPerTeam: number;
  blueOwnedCount: number;
  redOwnedCount: number;
  totalNodeCount: number;
}

// ---------------------------------------------------------------------------
// Strict Private Lab / VPN IP Validation (Never allow public internet targets)
// ---------------------------------------------------------------------------

export function isPrivateLabIp(raw: unknown): { valid: boolean; ip: string; error?: string } {
  if (typeof raw !== 'string') {
    return { valid: false, ip: '', error: 'Enter a private LAN or WireGuard/Tailscale lab IP.' };
  }
  const ip = raw.trim();
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!match) {
    return {
      valid: false,
      ip: '',
      error: 'Enter a valid private IPv4 address (e.g. 192.168.1.50, 10.42.0.10, or 100.64.x.x).',
    };
  }
  const octets = match.slice(1).map((n) => Number(n));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return { valid: false, ip: '', error: 'IPv4 octets must be between 0 and 255.' };
  }
  const [a, b] = octets;
  const isPrivate =
    a === 10 || // RFC1918 10.0.0.0/8
    (a === 172 && b >= 16 && b <= 31) || // RFC1918 172.16.0.0/12
    (a === 192 && b === 168) || // RFC1918 192.168.0.0/16
    (a === 100 && b >= 64 && b <= 127) || // CGNAT / Tailscale / WireGuard overlay 100.64.0.0/10
    a === 127; // Local loopback VM / container lab

  if (!isPrivate) {
    return {
      valid: false,
      ip: '',
      error:
        'Only private LAN, loopback, or WireGuard/Tailscale VPN IPs (10.x, 172.16-31.x, 192.168.x, 100.64-127.x) are allowed in PlatyPi PvP matches.',
    };
  }
  return { valid: true, ip };
}

export function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'Operator';
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\-. ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned || 'Operator';
}

export function sanitizeHostname(raw: unknown, fallback = 'lab-host'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\-.]/g, '')
    .trim()
    .slice(0, 32);
  return cleaned || fallback;
}

export function sanitizeRoomName(raw: unknown): string {
  if (typeof raw !== 'string') return 'PlatyPi 6v6 Real-Machine Arena';
  const cleaned = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return cleaned || 'PlatyPi 6v6 Real-Machine Arena';
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export function clampTeamSize(raw: unknown): TeamSize {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 6;
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  if (n === 5) return 5;
  return 6;
}

export function clampMatchDurationSec(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_MATCH_DURATION_SEC;
  return Math.max(MIN_MATCH_DURATION_SEC, Math.min(MAX_MATCH_DURATION_SEC, Math.round(n)));
}

export function getToolById(toolId: string): SecurityToolKit {
  return SECURITY_TOOL_CATALOG.find((t) => t.id === toolId) ?? SECURITY_TOOL_CATALOG[3];
}

export function getScenarioById(id: RangeScenarioId): RangeScenarioTemplate {
  return RANGE_SCENARIOS.find((s) => s.id === id) ?? RANGE_SCENARIOS[0];
}

function makeShortToken(prefix: string, randomFn: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[Math.floor(randomFn() * alphabet.length) % alphabet.length];
  }
  return `${prefix}-${out.slice(0, 4)}-${out.slice(4)}`;
}

// Compute balanced SVG coordinates for 1..6 real player defending machines on the network topology
export function layoutRealMachinePositions(nodes: ServerRangeNode[]): void {
  const presets: Array<Array<{ x: number; y: number }>> = [
    [{ x: 50, y: 50 }],
    [
      { x: 30, y: 50 },
      { x: 70, y: 50 },
    ],
    [
      { x: 22, y: 55 },
      { x: 50, y: 24 },
      { x: 78, y: 55 },
    ],
    [
      { x: 20, y: 30 },
      { x: 78, y: 30 },
      { x: 24, y: 74 },
      { x: 76, y: 74 },
    ],
    [
      { x: 16, y: 50 },
      { x: 44, y: 22 },
      { x: 44, y: 78 },
      { x: 74, y: 26 },
      { x: 84, y: 66 },
    ],
    [
      { x: 18, y: 28 },
      { x: 50, y: 22 },
      { x: 82, y: 28 },
      { x: 18, y: 74 },
      { x: 50, y: 78 },
      { x: 82, y: 74 },
    ],
  ];
  const coords = presets[Math.max(0, Math.min(presets.length - 1, nodes.length - 1))] ?? presets[0];
  nodes.forEach((n, idx) => {
    const pos = coords[idx] ?? { x: 50, y: 50 };
    n.x = pos.x;
    n.y = pos.y;
    n.linksTo = nodes.filter((other) => other.id !== n.id).map((other) => other.id);
  });
}

export function generateScenarioNodes(
  scenarioId: RangeScenarioId,
  randomFn: () => number = Math.random,
  teamSize: TeamSize = 6
): ServerRangeNode[] {
  const scenario = getScenarioById(scenarioId);
  const shuffled = [...VULN_BLUEPRINTS].sort(() => randomFn() - 0.5);
  let cursor = 0;

  // For 1v1 duels, keep a tight 3-node topology (Edge, Mid, Core) so solo players aren't spread across 5 hosts.
  const selectedTemplates =
    teamSize === 1
      ? [scenario.nodes[0], scenario.nodes[1], scenario.nodes[4]].filter(Boolean)
      : scenario.nodes;
  const selectedIds = new Set(selectedTemplates.map((t) => t.id));

  const builtNodes = selectedTemplates.map((tpl, idx) => {
    const vulnCount = idx === 0 || idx === 2 || idx === 4 ? 2 : 1;
    const vulns: ServerRangeVulnerability[] = [];
    for (let i = 0; i < vulnCount; i++) {
      const bp = shuffled[cursor % shuffled.length];
      cursor += 1;
      vulns.push({
        id: `${tpl.id}-v${i + 1}`,
        code: bp.code,
        title: bp.title,
        category: bp.category,
        severity: bp.severity,
        recommendedRedTool: bp.recommendedRedTool,
        recommendedBlueFix: bp.recommendedBlueFix,
        summary: bp.summary,
        discoveredByBlue: false,
        discoveredByRed: false,
        redValidationProgress: 0,
        patched: false,
        patchedBy: null,
      });
    }

    return {
      id: tpl.id,
      name: tpl.name,
      role: tpl.role,
      ip: tpl.ip,
      x: tpl.x,
      y: tpl.y,
      linksTo: tpl.linksTo.filter((id) => selectedIds.has(id)),
      owner: 'blue' as CyberTeam,
      isRealMachine: false,
      hostPlayerId: null,
      hostOs: null,
      exposedPorts: '22, 80, 443',
      unknownVulnCountHint: vulns.length,
      ownershipFlag: makeShortToken('PLATY-KOTH', randomFn),
      agentSecret: makeShortToken('AGENT', randomFn),
      lastHeartbeatAt: null,
      serviceHealth: 'online' as const,
      idsLevel: idx === 0 ? 1 : 0,
      hardeningScore: 25,
      redPersistence: 0,
      blueReclaimProgress: 0,
      lastAlertAt: null,
      lastAlertMessage: null,
      vulnerabilities: vulns,
    };
  });

  if (teamSize === 1 && builtNodes.length === 3) {
    builtNodes[0].x = 20;
    builtNodes[0].y = 52;
    builtNodes[0].linksTo = [builtNodes[1].id, builtNodes[2].id];
    builtNodes[1].x = 50;
    builtNodes[1].y = 26;
    builtNodes[1].linksTo = [builtNodes[0].id, builtNodes[2].id];
    builtNodes[2].x = 80;
    builtNodes[2].y = 52;
    builtNodes[2].linksTo = [builtNodes[0].id, builtNodes[1].id];
  }

  return builtNodes;
}

export function createCyberRangeRoom(opts: {
  roomCode: string;
  name?: string;
  mode?: ArenaMode;
  teamSize?: TeamSize | number;
  scenarioId?: RangeScenarioId;
  labSubnetHint?: string;
  durationSec?: number;
  randomFn?: () => number;
}): ServerCyberRangeRoom {
  const mode: ArenaMode = opts.mode ?? 'real-machines';
  const teamSize = clampTeamSize(opts.teamSize ?? 6);
  const scenarioId = opts.scenarioId ?? 'outback-enterprise';
  const scenario = getScenarioById(scenarioId);
  const durationSec = clampMatchDurationSec(opts.durationSec ?? DEFAULT_MATCH_DURATION_SEC);
  const now = new Date().toISOString();
  const labSubnetHint =
    typeof opts.labSubnetHint === 'string' && opts.labSubnetHint.trim()
      ? opts.labSubnetHint.trim().slice(0, 40)
      : `${scenario.defaultSubnet} (Private LAN / WireGuard)`;
  const formatLabel = `${teamSize}v${teamSize}`;

  return {
    roomCode: opts.roomCode.toUpperCase(),
    name: sanitizeRoomName(opts.name || `${scenario.name} (${formatLabel})`),
    mode,
    teamSize,
    scenarioId,
    labSubnetHint,
    phase: 'lobby',
    durationSec,
    remainingSec: durationSec,
    createdAt: now,
    startedAt: null,
    endedAt: null,
    winner: null,
    winReason: '',
    blueControlSeconds: 0,
    redControlSeconds: 0,
    players: [],
    nodes: mode === 'sandbox-range' ? generateScenarioNodes(scenarioId, opts.randomFn, teamSize) : [],
    events: [
      {
        id: `evt-init-${Date.now()}`,
        timestamp: now,
        visibility: 'all',
        kind: 'system',
        message:
          mode === 'real-machines'
            ? `Real-Machine ${formatLabel} Arena "${sanitizeRoomName(opts.name || scenario.name)}" opened · Scenario: ${scenario.name} (${labSubnetHint}).`
            : `Sandboxed ${formatLabel} Cyber Range "${sanitizeRoomName(opts.name || scenario.name)}" initialized (${scenario.name}).`,
      },
    ],
    chat: [],
  };
}

export function countTeamPlayers(room: ServerCyberRangeRoom, team: CyberTeam): number {
  return room.players.filter((p) => p.team === team && p.connected).length;
}

export function addOrUpdateRoomPlayer(
  room: ServerCyberRangeRoom,
  input: {
    id: string;
    callsign: string;
    team: CyberTeam;
    osPlatform: PlayerOsPlatform;
    toolId: string;
    machineHostname?: string;
    labIp?: string;
  }
): { ok: boolean; error?: string; player?: RangePlayer } {
  const existing = room.players.find((p) => p.id === input.id);
  const safeCallsign = sanitizeCallsign(input.callsign);
  const safeTool = getToolById(input.toolId).id;
  const safeHost = sanitizeHostname(
    input.machineHostname,
    `${input.team}-${safeCallsign.toLowerCase().replace(/\s+/g, '-')}`
  );
  const ipCheck = input.labIp ? isPrivateLabIp(input.labIp) : { valid: false, ip: '' };
  const safeLabIp = ipCheck.valid ? ipCheck.ip : '';

  if (existing) {
    if (existing.team !== input.team && countTeamPlayers(room, input.team) >= room.teamSize) {
      return {
        ok: false,
        error: `${input.team === 'blue' ? 'Blue' : 'Red'} Team is full (${room.teamSize}/${room.teamSize} for ${room.teamSize}v${room.teamSize}).`,
      };
    }
    existing.callsign = safeCallsign;
    existing.team = input.team;
    existing.osPlatform = input.osPlatform;
    existing.toolId = safeTool;
    existing.machineHostname = safeHost;
    if (safeLabIp) existing.labIp = safeLabIp;
    existing.connected = true;
    return { ok: true, player: existing };
  }

  if (countTeamPlayers(room, input.team) >= room.teamSize) {
    return {
      ok: false,
      error: `${input.team === 'blue' ? 'Blue' : 'Red'} Team is full (${room.teamSize}/${room.teamSize} for ${room.teamSize}v${room.teamSize}).`,
    };
  }

  const hasConnectedHost = room.players.some((p) => p.connected && p.isHost);
  const player: RangePlayer = {
    id: input.id,
    callsign: safeCallsign,
    team: input.team,
    osPlatform: input.osPlatform,
    toolId: safeTool,
    machineHostname: safeHost,
    labIp: safeLabIp,
    connected: true,
    isHost: !hasConnectedHost,
    ready: true,
    actionsCompleted: 0,
    capturesOrPatches: 0,
    lastActionAt: 0,
    joinedAt: new Date().toISOString(),
  };

  room.players.push(player);
  pushRoomEvent(room, {
    visibility: 'all',
    kind: 'system',
    team: player.team,
    actorCallsign: player.callsign,
    message: `${player.callsign} connected from ${player.machineHostname}${player.labIp ? ` (${player.labIp})` : ''} on ${OS_PLATFORM_CATALOG.find((o) => o.id === player.osPlatform)?.shortLabel ?? player.osPlatform} · ${getToolById(player.toolId).name}.`,
  });
  return { ok: true, player };
}

export function registerRealBlueMachine(
  room: ServerCyberRangeRoom,
  input: {
    playerId: string;
    hostname: string;
    labIp: string;
    osPlatform: PlayerOsPlatform;
    role?: string;
    exposedPorts?: string;
    consentConfirmed: boolean;
    randomFn?: () => number;
  }
): { ok: boolean; error?: string; node?: ServerRangeNode } {
  const player = room.players.find((p) => p.id === input.playerId && p.connected);
  if (!player) return { ok: false, error: 'Join the match room first.' };
  if (player.team !== 'blue') {
    return { ok: false, error: 'Only Blue Team defenders register defending lab machines.' };
  }
  if (!input.consentConfirmed) {
    return {
      ok: false,
      error: 'Confirm that you own/authorize this private lab machine before enrolling it.',
    };
  }
  const ipCheck = isPrivateLabIp(input.labIp);
  if (!ipCheck.valid) {
    return { ok: false, error: ipCheck.error };
  }
  if (room.nodes.filter((n) => n.isRealMachine).length >= room.teamSize) {
    const existingOwn = room.nodes.find((n) => n.hostPlayerId === player.id);
    if (!existingOwn) {
      return {
        ok: false,
        error: `Maximum ${room.teamSize} defending machine(s) in a ${room.teamSize}v${room.teamSize} match.`,
      };
    }
  }

  const hostname = sanitizeHostname(input.hostname, player.machineHostname);
  const role =
    typeof input.role === 'string' && input.role.trim()
      ? input.role.trim().replace(/[\r\n]+/g, ' ').slice(0, 60)
      : `${OS_PLATFORM_CATALOG.find((o) => o.id === input.osPlatform)?.label ?? input.osPlatform} Lab Node`;
  const exposedPorts =
    typeof input.exposedPorts === 'string' && input.exposedPorts.trim()
      ? input.exposedPorts.replace(/[^0-9, /a-zA-Z-]/g, '').slice(0, 48)
      : '22, 80, 443, 8080';

  const existing = room.nodes.find((n) => n.hostPlayerId === player.id || n.ip === ipCheck.ip);
  if (existing) {
    existing.name = hostname;
    existing.ip = ipCheck.ip;
    existing.hostOs = input.osPlatform;
    existing.role = role;
    existing.exposedPorts = exposedPorts;
    existing.lastHeartbeatAt = new Date().toISOString();
    player.machineHostname = hostname;
    player.labIp = ipCheck.ip;
    layoutRealMachinePositions(room.nodes);
    return { ok: true, node: existing };
  }

  const nodeId = `host-${room.nodes.length + 1}-${hostname.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'node'}`;
  const node: ServerRangeNode = {
    id: nodeId,
    name: hostname,
    role,
    ip: ipCheck.ip,
    x: 50,
    y: 50,
    linksTo: [],
    owner: 'blue',
    isRealMachine: true,
    hostPlayerId: player.id,
    hostOs: input.osPlatform,
    exposedPorts,
    unknownVulnCountHint: 1,
    ownershipFlag: makeShortToken('PLATY-KOTH', input.randomFn),
    agentSecret: makeShortToken('AGENT', input.randomFn),
    lastHeartbeatAt: new Date().toISOString(),
    serviceHealth: 'online',
    idsLevel: 1,
    hardeningScore: 30,
    redPersistence: 0,
    blueReclaimProgress: 0,
    lastAlertAt: null,
    lastAlertMessage: null,
    vulnerabilities: [],
  };

  room.nodes.push(node);
  layoutRealMachinePositions(room.nodes);
  player.machineHostname = hostname;
  player.labIp = ipCheck.ip;

  pushRoomEvent(room, {
    visibility: 'all',
    kind: 'system',
    team: 'blue',
    actorCallsign: player.callsign,
    nodeId: node.id,
    message: `Blue defender ${player.callsign} enrolled real lab machine "${node.name}" (${node.ip} · ${OS_PLATFORM_CATALOG.find((o) => o.id === input.osPlatform)?.shortLabel}) into the ${room.teamSize}v${room.teamSize} defending network.`,
  });

  return { ok: true, node };
}

export function submitRealMachineFlagCapture(
  room: ServerCyberRangeRoom,
  input: {
    playerId: string;
    nodeId: string;
    submittedFlag: string;
    toolNote?: string;
    randomFn?: () => number;
  }
): { ok: boolean; error?: string; summary?: string } {
  if (room.phase !== 'active') {
    return { ok: false, error: 'Flags can only be submitted while the match timer is active.' };
  }
  const player = room.players.find((p) => p.id === input.playerId && p.connected);
  if (!player) return { ok: false, error: 'Player not found in room.' };
  const node = room.nodes.find((n) => n.id === input.nodeId);
  if (!node) return { ok: false, error: 'Target machine not found.' };

  const submitted = typeof input.submittedFlag === 'string' ? input.submittedFlag.trim().toUpperCase() : '';
  if (!submitted || submitted !== node.ownershipFlag.toUpperCase()) {
    return { ok: false, error: 'Invalid ownership proof flag for this machine.' };
  }

  const tool = getToolById(player.toolId);
  const note =
    typeof input.toolNote === 'string' && input.toolNote.trim()
      ? ` (${input.toolNote.trim().slice(0, 80)})`
      : '';

  if (player.team === 'red') {
    if (node.owner === 'red') {
      return { ok: false, error: `${node.name} is already owned by Red Team.` };
    }
    node.owner = 'red';
    node.lastHeartbeatAt = new Date().toISOString();
    player.actionsCompleted += 1;
    player.capturesOrPatches += 1;
    const msg = `REAL MACHINE CAPTURED! Red operator ${player.callsign} (${tool.name}) verified ownership flag on ${node.name} (${node.ip})${note}!`;
    pushRoomEvent(room, {
      visibility: 'all',
      kind: 'capture',
      team: 'red',
      actorCallsign: player.callsign,
      nodeId: node.id,
      message: msg,
    });
    return { ok: true, summary: msg };
  }

  // Blue defender rotating flag & reclaiming their own machine
  node.owner = 'blue';
  node.ownershipFlag = makeShortToken('PLATY-KOTH', input.randomFn);
  node.hardeningScore = Math.min(100, node.hardeningScore + 20);
  node.lastHeartbeatAt = new Date().toISOString();
  player.actionsCompleted += 1;
  player.capturesOrPatches += 1;
  const msg = `BLUE RECLAIM & FLAG ROTATION! ${player.callsign} (${tool.name}) remediated ${node.name} (${node.ip}), rotated the sandbox flag, and reclaimed control${note}!`;
  pushRoomEvent(room, {
    visibility: 'all',
    kind: 'patch',
    team: 'blue',
    actorCallsign: player.callsign,
    nodeId: node.id,
    message: msg,
  });
  return { ok: true, summary: msg };
}

export function applyHostBeaconHeartbeat(
  room: ServerCyberRangeRoom,
  input: {
    nodeId: string;
    agentSecret: string;
    kingTeam?: CyberTeam;
    kingCallsign?: string;
    serviceHealth?: 'online' | 'degraded' | 'offline';
    alertMessage?: string;
  }
): { ok: boolean; error?: string; ownerChanged?: boolean } {
  const node = room.nodes.find((n) => n.id === input.nodeId);
  if (!node) return { ok: false, error: 'Registered machine not found in this room.' };
  if (!input.agentSecret || input.agentSecret.trim() !== node.agentSecret) {
    return { ok: false, error: 'Invalid host beacon agent secret.' };
  }

  node.lastHeartbeatAt = new Date().toISOString();
  if (input.serviceHealth) {
    node.serviceHealth = input.serviceHealth;
  }

  if (typeof input.alertMessage === 'string' && input.alertMessage.trim()) {
    node.lastAlertAt = node.lastHeartbeatAt;
    node.lastAlertMessage = input.alertMessage.trim().slice(0, 140);
    pushRoomEvent(room, {
      visibility: 'blue',
      kind: 'alert',
      team: 'blue',
      nodeId: node.id,
      message: `[Host Agent · ${node.name}] ${node.lastAlertMessage}`,
    });
  }

  let ownerChanged = false;
  if (room.phase === 'active' && (input.kingTeam === 'blue' || input.kingTeam === 'red')) {
    if (node.owner !== input.kingTeam) {
      node.owner = input.kingTeam;
      ownerChanged = true;
      const who = sanitizeCallsign(input.kingCallsign || (input.kingTeam === 'red' ? 'Red Team' : 'Blue Team'));
      pushRoomEvent(room, {
        visibility: 'all',
        kind: 'capture',
        team: input.kingTeam,
        actorCallsign: who,
        nodeId: node.id,
        message: `LIVE HOST BEACON: king.txt on ${node.name} (${node.ip}) flipped ownership to ${input.kingTeam === 'red' ? 'RED TEAM' : 'BLUE TEAM'} (${who})!`,
      });
    }
  }

  return { ok: true, ownerChanged };
}

export function buildHostBeaconScript(opts: {
  os: 'linux' | 'windows';
  serverOrigin: string;
  roomCode: string;
  nodeId: string;
  agentSecret: string;
  initialFlag: string;
}): string {
  const endpoint = `${opts.serverOrigin.replace(/\/$/, '')}/api/multiplayer/rooms/${opts.roomCode}/host-heartbeat`;
  if (opts.os === 'windows') {
    return [
      '# PlatyPi 1v1-6v6 Real-Machine KotH Host Beacon (Authorized Private Lab Only)',
      `$Dir = "$HOME\\.platypi-koth"`,
      'New-Item -ItemType Directory -Force -Path $Dir | Out-Null',
      `Set-Content -Path "$Dir\\flag.txt" -Value "${opts.initialFlag}"`,
      'if (-not (Test-Path "$Dir\\king.txt")) { Set-Content -Path "$Dir\\king.txt" -Value "blue" }',
      `Write-Host "PlatyPi KotH Host Beacon active on $env:COMPUTERNAME -> Room ${opts.roomCode}"`,
      'while ($true) {',
      '  $raw = (Get-Content "$Dir\\king.txt" -ErrorAction SilentlyContinue | Select-Object -First 1)',
      '  $team = if ($raw -match "(?i)red") { "red" } else { "blue" }',
      `  $body = @{ nodeId = "${opts.nodeId}"; agentSecret = "${opts.agentSecret}"; kingTeam = $team; kingCallsign = $raw; serviceHealth = "online" } | ConvertTo-Json`,
      `  try { Invoke-RestMethod -Method Post -Uri "${endpoint}" -ContentType "application/json" -Body $body | Out-Null } catch {}`,
      '  Start-Sleep -Seconds 5',
      '}',
    ].join('\n');
  }

  return [
    '#!/usr/bin/env bash',
    '# PlatyPi 1v1-6v6 Real-Machine KotH Host Beacon (Kali / Parrot / Arch / PlatyPiOS — Authorized Lab Only)',
    'set -euo pipefail',
    'KOTH_DIR="$HOME/.platypi-koth"',
    'mkdir -p "$KOTH_DIR"',
    `printf '%s\\n' '${opts.initialFlag}' > "$KOTH_DIR/flag.txt"`,
    '[ -f "$KOTH_DIR/king.txt" ] || printf "blue\\n" > "$KOTH_DIR/king.txt"',
    `echo "PlatyPi KotH Host Beacon active on $(hostname) -> Room ${opts.roomCode}"`,
    'while true; do',
    '  RAW=$(head -n 1 "$KOTH_DIR/king.txt" 2>/dev/null || echo "blue")',
    '  TEAM="blue"; echo "$RAW" | grep -iq "red" && TEAM="red"',
    `  curl -fsS -X POST "${endpoint}" -H "Content-Type: application/json" \\`,
    `    -d "{\\"nodeId\\":\\"${opts.nodeId}\\",\\"agentSecret\\":\\"${opts.agentSecret}\\",\\"kingTeam\\":\\"$TEAM\\",\\"kingCallsign\\":\\"$RAW\\",\\"serviceHealth\\":\\"online\\"}" >/dev/null 2>&1 || true`,
    '  sleep 5',
    'done',
  ].join('\n');
}

export function disconnectRoomPlayer(room: ServerCyberRangeRoom, playerId: string): void {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return;
  player.connected = false;
  if (player.isHost) {
    player.isHost = false;
    const nextHost = room.players.find((p) => p.connected);
    if (nextHost) nextHost.isHost = true;
  }
}

export function pushRoomEvent(
  room: ServerCyberRangeRoom,
  evt: Omit<RangeFeedEvent, 'id' | 'timestamp'>
): void {
  room.events.unshift({
    id: `evt-${Date.now()}-${Math.floor(Math.random() * 100_000)}`,
    timestamp: new Date().toISOString(),
    ...evt,
  });
  if (room.events.length > 80) {
    room.events.length = 80;
  }
}

export function startRangeMatch(
  room: ServerCyberRangeRoom,
  actorPlayerId: string,
  randomFn: () => number = Math.random
): { ok: boolean; error?: string } {
  const actor = room.players.find((p) => p.id === actorPlayerId && p.connected);
  if (!actor) {
    return { ok: false, error: 'Join the room before starting the match.' };
  }
  if (room.phase === 'active') {
    return { ok: false, error: 'Match is already active.' };
  }
  if (room.mode === 'real-machines' && room.nodes.length === 0) {
    return {
      ok: false,
      error:
        'At least 1 Blue Team player must register their defending lab machine before starting a Real-Machine match.',
    };
  }

  if (room.mode === 'sandbox-range') {
    room.nodes = generateScenarioNodes(room.scenarioId, randomFn, room.teamSize);
  } else {
    // Reset all enrolled real machines to Blue ownership with fresh rotated flags for the new round
    for (const node of room.nodes) {
      node.owner = 'blue';
      node.ownershipFlag = makeShortToken('PLATY-KOTH', randomFn);
      node.redPersistence = 0;
      node.blueReclaimProgress = 0;
    }
  }

  room.remainingSec = room.durationSec;
  room.phase = 'active';
  room.startedAt = new Date().toISOString();
  room.endedAt = null;
  room.winner = null;
  room.winReason = '';
  room.blueControlSeconds = 0;
  room.redControlSeconds = 0;
  for (const p of room.players) {
    p.actionsCompleted = 0;
    p.capturesOrPatches = 0;
    p.lastActionAt = 0;
  }

  const fmt = `${room.teamSize}v${room.teamSize}`;
  pushRoomEvent(room, {
    visibility: 'all',
    kind: 'system',
    actorCallsign: actor.callsign,
    message:
      room.mode === 'real-machines'
        ? `REAL-MACHINE ${fmt} MATCH LIVE! ${actor.callsign} launched a ${Math.round(room.durationSec / 60)}-min round (${getScenarioById(room.scenarioId).name}) over ${room.nodes.length} enrolled machine(s). Whichever team owns the network at 00:00 wins!`
        : `${fmt} RANGE LIVE! ${actor.callsign} launched a ${Math.round(room.durationSec / 60)}-min round on ${getScenarioById(room.scenarioId).name}. Unknown flaws seeded across ${room.nodes.length} nodes — owner at 00:00 wins!`,
  });

  return { ok: true };
}

export function evaluateMatchWinner(room: ServerCyberRangeRoom): {
  winner: CyberTeam | 'draw';
  winReason: string;
} {
  const blueOwned = room.nodes.filter((n) => n.owner === 'blue').length;
  const redOwned = room.nodes.filter((n) => n.owner === 'red').length;

  if (blueOwned > redOwned) {
    return {
      winner: 'blue',
      winReason: `Blue Team defended the network (${blueOwned}–${redOwned} machines owned at 00:00).`,
    };
  }
  if (redOwned > blueOwned) {
    return {
      winner: 'red',
      winReason: `Red Team took over the network (${redOwned}–${blueOwned} machines owned at 00:00).`,
    };
  }
  if (room.blueControlSeconds > room.redControlSeconds) {
    return {
      winner: 'blue',
      winReason: `Tie (${blueOwned}–${redOwned}); Blue Team won tiebreaker on total control time (${room.blueControlSeconds}s vs ${room.redControlSeconds}s).`,
    };
  }
  if (room.redControlSeconds > room.blueControlSeconds) {
    return {
      winner: 'red',
      winReason: `Tie (${blueOwned}–${redOwned}); Red Team won tiebreaker on total control time (${room.redControlSeconds}s vs ${room.blueControlSeconds}s).`,
    };
  }
  return {
    winner: 'draw',
    winReason: `Exact deadlock (${blueOwned}–${redOwned} machines and equal control time).`,
  };
}

export function tickRangeMatchSecond(room: ServerCyberRangeRoom): boolean {
  if (room.phase !== 'active') return false;

  const blueOwned = room.nodes.filter((n) => n.owner === 'blue').length;
  const redOwned = room.nodes.filter((n) => n.owner === 'red').length;
  room.blueControlSeconds += blueOwned;
  room.redControlSeconds += redOwned;

  room.remainingSec = Math.max(0, room.remainingSec - 1);

  if (room.remainingSec <= 0) {
    room.phase = 'finished';
    room.endedAt = new Date().toISOString();
    const outcome = evaluateMatchWinner(room);
    room.winner = outcome.winner;
    room.winReason = outcome.winReason;
    pushRoomEvent(room, {
      visibility: 'all',
      kind: 'system',
      message: `TIME EXPIRED! ${outcome.winReason}`,
    });
  }
  return true;
}

export function executeRangeAction(
  room: ServerCyberRangeRoom,
  input: {
    playerId: string;
    nodeId: string;
    action: RangeActionType;
    vulnId?: string;
    nowMs?: number;
  }
): { ok: boolean; error?: string; summary?: string } {
  if (room.mode === 'real-machines') {
    return {
      ok: false,
      error:
        'In Real-Machine Lab Mode, ownership changes via verified Host Flag submission or live Host Beacon (king.txt) heartbeats from the actual machines.',
    };
  }
  if (room.phase !== 'active') {
    return { ok: false, error: 'Actions can only be executed while the match timer is active.' };
  }
  const player = room.players.find((p) => p.id === input.playerId && p.connected);
  if (!player) {
    return { ok: false, error: 'Player not found in active room.' };
  }
  const node = room.nodes.find((n) => n.id === input.nodeId);
  if (!node) {
    return { ok: false, error: 'Selected network node does not exist.' };
  }

  const nowMs = input.nowMs ?? Date.now();
  if (player.lastActionAt > 0 && nowMs - player.lastActionAt < ACTION_COOLDOWN_MS) {
    const waitSec = ((ACTION_COOLDOWN_MS - (nowMs - player.lastActionAt)) / 1000).toFixed(1);
    return { ok: false, error: `Tool cooldown active (${waitSec}s remaining).` };
  }

  const tool = getToolById(player.toolId);

  if (player.team === 'blue' && !input.action.startsWith('blue-')) {
    return { ok: false, error: 'Blue Team defenders can only run defensive & remediation actions.' };
  }
  if (player.team === 'red' && !input.action.startsWith('red-')) {
    return { ok: false, error: 'Red Team challengers can only run recon, validation & capture actions.' };
  }

  if (input.action === 'blue-hunt') {
    const hidden = node.vulnerabilities.find((v) => !v.discoveredByBlue && !v.patched);
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    if (!hidden) {
      node.hardeningScore = Math.min(100, node.hardeningScore + 8);
      const msg = `${player.callsign} (${tool.name}) audited ${node.name}: all flaws already mapped (+8% hardening).`;
      pushRoomEvent(room, { visibility: 'blue', kind: 'action', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
      return { ok: true, summary: msg };
    }
    hidden.discoveredByBlue = true;
    const msg = `${player.callsign} (${tool.name}) uncovered hidden flaw on ${node.name}: ${hidden.code} — ${hidden.title} (${hidden.severity.toUpperCase()}).`;
    pushRoomEvent(room, { visibility: 'blue', kind: 'action', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'blue-patch') {
    const targetVuln =
      (input.vulnId
        ? node.vulnerabilities.find((v) => v.id === input.vulnId && v.discoveredByBlue && !v.patched)
        : undefined) ?? node.vulnerabilities.find((v) => v.discoveredByBlue && !v.patched);
    if (!targetVuln) {
      return { ok: false, error: `No discovered unpatched flaws on ${node.name}. Run Audit & Threat Hunt first!` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    player.capturesOrPatches += 1;
    targetVuln.patched = true;
    targetVuln.patchedBy = player.callsign;
    targetVuln.redValidationProgress = 0;
    const bonus = tool.specialty === 'remediation' || tool.specialty === targetVuln.category ? 20 : 12;
    node.hardeningScore = Math.min(100, node.hardeningScore + bonus);
    const msg = `${player.callsign} (${tool.name}) patched ${targetVuln.code} (${targetVuln.title}) on ${node.name}.`;
    pushRoomEvent(room, { visibility: 'all', kind: 'patch', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'blue-ids') {
    if (node.idsLevel >= 2) {
      return { ok: false, error: `${node.name} already has maximum IDS/SIEM coverage (Tier 2).` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    node.idsLevel = Math.min(2, node.idsLevel + 1);
    node.hardeningScore = Math.min(100, node.hardeningScore + (tool.specialty === 'defense-ids' ? 18 : 10));
    const msg = `${player.callsign} (${tool.name}) upgraded IDS sensor on ${node.name} to Tier ${node.idsLevel}.`;
    pushRoomEvent(room, { visibility: 'blue', kind: 'action', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'blue-reclaim') {
    if (node.owner === 'blue') {
      return { ok: false, error: `${node.name} is already owned by Blue Team.` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    const baseGain = tool.specialty === 'remediation' ? 60 : 45;
    const resistance = Math.floor(node.redPersistence * 0.25);
    node.blueReclaimProgress = Math.min(100, node.blueReclaimProgress + Math.max(25, baseGain - resistance));
    if (node.blueReclaimProgress >= 100) {
      node.owner = 'blue';
      node.blueReclaimProgress = 0;
      node.redPersistence = 0;
      node.hardeningScore = Math.min(100, node.hardeningScore + 15);
      player.capturesOrPatches += 1;
      for (const v of node.vulnerabilities) {
        if (!v.patched) v.redValidationProgress = Math.max(0, v.redValidationProgress - 40);
      }
      const msg = `BLUE RECLAIM! ${player.callsign} (${tool.name}) isolated persistence and reclaimed ${node.name}!`;
      pushRoomEvent(room, { visibility: 'all', kind: 'capture', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
      return { ok: true, summary: msg };
    }
    const msg = `${player.callsign} (${tool.name}) advanced IR containment on ${node.name} to ${node.blueReclaimProgress}%.`;
    pushRoomEvent(room, { visibility: 'blue', kind: 'action', team: 'blue', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'red-recon') {
    const hidden = node.vulnerabilities.find((v) => !v.discoveredByRed && !v.patched);
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    if (node.idsLevel > 0) {
      node.lastAlertAt = new Date().toISOString();
      node.lastAlertMessage = `IDS Tier ${node.idsLevel} Alert: Active service enumeration detected on ${node.name} (${node.ip}).`;
      pushRoomEvent(room, { visibility: 'blue', kind: 'alert', team: 'blue', nodeId: node.id, message: node.lastAlertMessage });
    }
    if (!hidden) {
      const msg = `${player.callsign} (${tool.name}) scanned ${node.name}: no additional unpatched flaws detected.`;
      pushRoomEvent(room, { visibility: 'red', kind: 'action', team: 'red', actorCallsign: player.callsign, nodeId: node.id, message: msg });
      return { ok: true, summary: msg };
    }
    hidden.discoveredByRed = true;
    if (tool.specialty === hidden.category) {
      hidden.redValidationProgress = Math.min(100, hidden.redValidationProgress + 30);
    }
    const msg = `${player.callsign} (${tool.name}) discovered vulnerability on ${node.name}: ${hidden.code} — ${hidden.title}.`;
    pushRoomEvent(room, { visibility: 'red', kind: 'action', team: 'red', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'red-analyze') {
    const targetVuln =
      (input.vulnId
        ? node.vulnerabilities.find((v) => v.id === input.vulnId && v.discoveredByRed && !v.patched && v.redValidationProgress < 100)
        : undefined) ?? node.vulnerabilities.find((v) => v.discoveredByRed && !v.patched && v.redValidationProgress < 100);
    if (!targetVuln) {
      return { ok: false, error: `No discovered unpatched vulnerability ready on ${node.name}. Run Recon Scan first!` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    const specialtyMatch = tool.specialty === targetVuln.category;
    const baseGain = specialtyMatch ? 65 : 40;
    const gain = Math.max(25, baseGain - Math.floor(node.hardeningScore * 0.15));
    targetVuln.redValidationProgress = Math.min(100, targetVuln.redValidationProgress + gain);
    if (node.idsLevel >= 1) {
      node.lastAlertAt = new Date().toISOString();
      node.lastAlertMessage = `IDS Alert: Validation probes against ${targetVuln.category} observed on ${node.name}.`;
      pushRoomEvent(room, { visibility: 'blue', kind: 'alert', team: 'blue', nodeId: node.id, message: node.lastAlertMessage });
    }
    const readyText = targetVuln.redValidationProgress >= 100 ? ' — READY TO CAPTURE!' : ` (${targetVuln.redValidationProgress}%).`;
    const msg = `${player.callsign} (${tool.name}${specialtyMatch ? ' ★ Specialty Match' : ''}) analyzed ${targetVuln.code} on ${node.name}${readyText}`;
    pushRoomEvent(room, { visibility: 'red', kind: 'action', team: 'red', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'red-capture') {
    if (node.owner === 'red') {
      return { ok: false, error: `${node.name} is already controlled by Red Team.` };
    }
    const validatedVuln = node.vulnerabilities.find((v) => v.discoveredByRed && !v.patched && v.redValidationProgress >= 100);
    if (!validatedVuln) {
      return { ok: false, error: `Validate a discovered unpatched flaw to 100% on ${node.name} before capturing control.` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    player.capturesOrPatches += 1;
    node.owner = 'red';
    node.blueReclaimProgress = 0;
    node.redPersistence = 35;
    const msg = `NODE CAPTURED! ${player.callsign} (${tool.name}) captured control of ${node.name} (${node.ip}) via ${validatedVuln.code}!`;
    pushRoomEvent(room, { visibility: 'all', kind: 'capture', team: 'red', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  if (input.action === 'red-fortify') {
    if (node.owner !== 'red') {
      return { ok: false, error: `Red Team must control ${node.name} before fortifying persistence.` };
    }
    player.lastActionAt = nowMs;
    player.actionsCompleted += 1;
    node.redPersistence = Math.min(100, node.redPersistence + 30);
    node.blueReclaimProgress = Math.max(0, node.blueReclaimProgress - 20);
    const msg = `${player.callsign} (${tool.name}) reinforced Red Team control on ${node.name} (${node.redPersistence}%).`;
    pushRoomEvent(room, { visibility: 'red', kind: 'action', team: 'red', actorCallsign: player.callsign, nodeId: node.id, message: msg });
    return { ok: true, summary: msg };
  }

  return { ok: false, error: 'Unsupported range action.' };
}

export function addRoomChatMessage(
  room: ServerCyberRangeRoom,
  playerId: string,
  channel: 'all' | CyberTeam,
  rawText: string
): { ok: boolean; error?: string; message?: RangeChatMessage } {
  const player = room.players.find((p) => p.id === playerId && p.connected);
  if (!player) return { ok: false, error: 'Join the room to chat.' };
  const text = sanitizeChatText(rawText);
  if (!text) return { ok: false, error: 'Message cannot be empty.' };

  const safeChannel: 'all' | CyberTeam = channel === 'all' ? 'all' : player.team;
  const msg: RangeChatMessage = {
    id: `chat-${Date.now()}-${Math.floor(Math.random() * 100_000)}`,
    timestamp: new Date().toISOString(),
    channel: safeChannel,
    team: player.team,
    callsign: player.callsign,
    text,
  };
  room.chat.push(msg);
  if (room.chat.length > 60) {
    room.chat.shift();
  }
  return { ok: true, message: msg };
}

// Team- & player-scoped projection: keeps hidden vulns AND real-machine flags private from Red Team!
export function projectRoomForPlayer(
  room: ServerCyberRangeRoom,
  viewerTeam: CyberTeam,
  viewerPlayerId?: string
): ClientCyberRangeRoomView {
  const revealAll = room.phase === 'finished';

  const nodes: ClientRangeNode[] = room.nodes.map((node) => {
    const visibleVulns = node.vulnerabilities.filter((v) => {
      if (revealAll) return true;
      if (v.patched) return true;
      return viewerTeam === 'blue' ? v.discoveredByBlue : v.discoveredByRed;
    });

    const knownVulnerabilities: ClientRangeVulnerability[] = visibleVulns.map((v) => ({
      id: v.id,
      code: v.code,
      title: v.title,
      category: v.category,
      severity: v.severity,
      recommendedRedTool: v.recommendedRedTool,
      recommendedBlueFix: v.recommendedBlueFix,
      summary: v.summary,
      redValidationProgress: viewerTeam === 'red' || revealAll ? v.redValidationProgress : 0,
      patched: v.patched,
      patchedBy: v.patchedBy,
    }));

    const patchedCount = node.vulnerabilities.filter((v) => v.patched).length;
    const unknownCount = Math.max(0, node.vulnerabilities.length - visibleVulns.length);
    const isBlueHostOwner =
      viewerTeam === 'blue' && Boolean(viewerPlayerId && node.hostPlayerId === viewerPlayerId);

    return {
      id: node.id,
      name: node.name,
      role: node.role,
      ip: node.ip,
      x: node.x,
      y: node.y,
      linksTo: node.linksTo,
      owner: node.owner,
      isRealMachine: node.isRealMachine,
      hostPlayerId: node.hostPlayerId,
      hostOs: node.hostOs,
      exposedPorts: node.exposedPorts,
      lastHeartbeatAt: node.lastHeartbeatAt,
      serviceHealth: node.serviceHealth,
      ownerFlagPreview: isBlueHostOwner ? node.ownershipFlag : null,
      agentSecretPreview: isBlueHostOwner ? node.agentSecret : null,
      idsLevel: viewerTeam === 'blue' || revealAll ? node.idsLevel : 0,
      hardeningScore: node.hardeningScore,
      redPersistence: viewerTeam === 'red' || revealAll ? node.redPersistence : 0,
      blueReclaimProgress: viewerTeam === 'blue' || revealAll ? node.blueReclaimProgress : 0,
      unknownVulnCount: unknownCount,
      patchedVulnCount: patchedCount,
      totalVulnCount: node.vulnerabilities.length,
      lastAlertAt: viewerTeam === 'blue' || revealAll ? node.lastAlertAt : null,
      lastAlertMessage: viewerTeam === 'blue' || revealAll ? node.lastAlertMessage : null,
      knownVulnerabilities,
    };
  });

  const events = room.events.filter(
    (e) => revealAll || e.visibility === 'all' || e.visibility === viewerTeam
  );
  const chat = room.chat.filter((c) => c.channel === 'all' || c.channel === viewerTeam);

  return {
    roomCode: room.roomCode,
    name: room.name,
    mode: room.mode,
    teamSize: room.teamSize,
    scenarioId: room.scenarioId,
    labSubnetHint: room.labSubnetHint,
    phase: room.phase,
    durationSec: room.durationSec,
    remainingSec: room.remainingSec,
    startedAt: room.startedAt,
    endedAt: room.endedAt,
    winner: room.winner,
    winReason: room.winReason,
    blueOwnedCount: room.nodes.filter((n) => n.owner === 'blue').length,
    redOwnedCount: room.nodes.filter((n) => n.owner === 'red').length,
    totalNodeCount: room.nodes.length,
    blueControlSeconds: room.blueControlSeconds,
    redControlSeconds: room.redControlSeconds,
    players: room.players.filter((p) => p.connected),
    nodes,
    events,
    chat,
  };
}

export function buildRoomDirectorySummary(room: ServerCyberRangeRoom): RoomDirectorySummary {
  return {
    roomCode: room.roomCode,
    name: room.name,
    mode: room.mode,
    teamSize: room.teamSize,
    scenarioId: room.scenarioId,
    phase: room.phase,
    durationSec: room.durationSec,
    remainingSec: room.remainingSec,
    bluePlayers: countTeamPlayers(room, 'blue'),
    redPlayers: countTeamPlayers(room, 'red'),
    maxPerTeam: room.teamSize,
    blueOwnedCount: room.nodes.filter((n) => n.owner === 'blue').length,
    redOwnedCount: room.nodes.filter((n) => n.owner === 'red').length,
    totalNodeCount: room.nodes.length,
  };
}
