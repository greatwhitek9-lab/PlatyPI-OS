export type CompanionId =
  | 'platygotchi'
  | 'koalagotchi'
  | 'gatorgotchi'
  | 'dingogotchi'
  | 'echidnagotchi'
  | 'wombatgotchi'
  | 'tassiegotchi'
  | 'cassogotchi'
  | 'netgotchi';
export type CompanionMood = 'idle' | 'happy' | 'focused' | 'sleepy' | 'energized';
export type ProtocolCategory = 'Wi-Fi' | 'BLE' | 'Sub-GHz' | 'SDR' | 'NFC';
export type GearSlot = 'head' | 'rig' | 'module';

export type EvolutionStageNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface GearItem {
  id: string;
  companionId: CompanionId;
  slot: GearSlot;
  name: string;
  tier: 1 | 2 | 3;
  unlockXp: number;
  summary: string;
  statBonuses: {
    analysis: number;
    wireless: number;
    defense: number;
  };
}

export interface EvolutionStageInfo {
  stage: EvolutionStageNumber;
  title: string;
  minXp: number;
  minBond: number;
  minSuccessfulSkills: number;
  minTier2Gear: number;
  modelTier: 'base' | 'apex' | 'kaiju';
  perkSummary: string;
}

export interface CompanionSkill {
  id: string;
  name: string;
  domain: string;
  energyCost: number;
  baseDurationMs: number;
  summary: string;
  outputPreview: string;
}

export interface CompanionProfile {
  id: CompanionId;
  name: string;
  role: string;
  tagline: string;
  defaultTab: 'captures' | 'ble-audio' | 'defense' | 'bounty';
  accentColor: string;
  baseImage: string;
  apexImage: string;
  kaijuImage: string;
  favoriteSnack: string;
  idleLines: string[];
  baseStats: {
    analysis: number;
    wireless: number;
    defense: number;
  };
  specialties: string[];
  samplePrompts: string[];
  skills: CompanionSkill[];
  evolutionStages: EvolutionStageInfo[];
}

export type CaptureDataKind = 'packets' | 'handshakes' | 'wireless-data';

export interface CaptureRecord {
  id: string;
  filename: string;
  folder: string;
  protocol: ProtocolCategory;
  summary: string;
  timestamp: string;
  sizeBytes: number;
  frequency: string;
  sourceLabel: string;
  framePreview: string;
  wiresharkFilter: string;
  educationalNotes: string;
  rawPcapBase64?: string;
  handshakeCount?: number;
  dataKind?: CaptureDataKind;
  ssid?: string;
  bssid?: string;
  channel?: number;
  rssiDbm?: number;
}

export interface ExportFormatSelection {
  wiresharkPcap?: boolean;
  pcapng?: boolean;
  aircrackCap?: boolean;
  wiresharkFilter: boolean;
  kismetNetxml?: boolean;
  wigleCsv?: boolean;
  jsonLog: boolean;
  csvTable: boolean;
  studyReport: boolean;
}

export interface GattCharacteristic {
  uuid: string;
  name: string;
  properties: string[];
  sampleHex: string;
  unit?: string;
  description: string;
}

export interface GattServiceItem {
  uuid: string;
  name: string;
  category: 'Telemetry' | 'Audio' | 'Device Info' | 'Health';
  description: string;
  characteristics: GattCharacteristic[];
}

export interface DefenseChecklistItem {
  id: string;
  title: string;
  category: 'Wi-Fi' | 'Bluetooth' | 'Privacy' | 'Endpoint';
  riskSummary: string;
  mitigationSteps: string[];
  completed: boolean;
}

export interface DefenseEvent {
  id: string;
  timestamp: string;
  severity: 'Nominal' | 'Advisory' | 'Alert';
  channel: 'Wi-Fi' | 'BLE' | 'Network' | 'USB';
  title: string;
  explanation: string;
  recommendedAction: string;
  resolved: boolean;
}

export interface DefensiveTemplate {
  id: string;
  title: string;
  category: 'Firewall' | 'Wi-Fi Diagnostics' | 'Packet Filtering' | 'Port Audit' | 'Privacy';
  shell: 'PowerShell' | 'Bash' | 'Wireshark';
  keywords: string[];
  summary: string;
  code: string;
  explanationSteps: string[];
}

export const COMPANION_PROFILES: CompanionProfile[] = [
  {
    id: 'platygotchi',
    name: 'Platygotchi',
    role: 'Protocol & Captures Generalist',
    tagline:
      'Organizes educational Wi-Fi, BLE, Sub-GHz, SDR, and NFC study captures and evolves into the Uluru Storm Leviathan.',
    defaultTab: 'captures',
    accentColor: '#0F766E',
    baseImage: '/src/assets/images/platygotchi_base_3d_1796415892530.jpg',
    apexImage: '/src/assets/images/platygotchi_apex_3d_1796415894709.jpg',
    kaijuImage: '/src/assets/images/platygotchi_kaiju_3d_1796416762423.jpg',
    favoriteSnack: 'Billabong Yabby Crunch',
    idleLines: [
      'Sniffing clean 5 GHz lab beacons — all frames crisp!',
      'Got any Billabong Yabby Crunch? Ready for a spectrum drill.',
      'Sorting /captures into Wireshark and JSON bundles.',
      'My dorsal telemetry fins sense high signal clarity!',
    ],
    baseStats: { analysis: 48, wireless: 52, defense: 38 },
    specialties: [
      'Multi-band protocol anatomy',
      'Organized /captures library',
      'Wireshark, JSON, CSV & Markdown export',
    ],
    samplePrompts: [
      'Build a Wireshark display filter for TLS 1.3 and DNS diagnostics',
      'Explain how WPA3 Protected Management Frames work',
      'Inspect my Wi-Fi security & interface mode',
    ],
    skills: [
      {
        id: 'platy-sweep',
        name: 'Multi-Band Frame Sweep',
        domain: 'Wi-Fi / Sub-GHz',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Parses educational beacon headers and classifies band allocations across Wi-Fi, ISM, and NFC.',
        outputPreview: 'Classified 6 study frames · 0 malformed headers · /captures index synced',
      },
      {
        id: 'platy-filter',
        name: 'Wireshark Filter Synthesis',
        domain: 'Packet Filtering',
        energyCost: 18,
        baseDurationMs: 1800,
        summary: 'Compiles clean Wireshark display expressions for TLS 1.3, WPA3 PMF, and DNS diagnostics.',
        outputPreview: 'Synthesized filter: wlan.rsn.akms.type == 8 && tls.handshake.type == 1',
      },
      {
        id: 'platy-sdr',
        name: 'SDR Weather Spectrum Lock',
        domain: 'Receive-Only SDR',
        energyCost: 20,
        baseDurationMs: 1950,
        summary: 'Locks onto public 162.550 MHz NOAA weather broadcast & 1090 MHz ADS-B telemetry snapshots.',
        outputPreview: 'Carrier locked 162.550 MHz NFM · SNR +26.4 dB · JSON study log ready',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Field Scout',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Curious starter platypus with baseline capture parsing speed and accuracy.',
      },
      {
        stage: 2,
        title: 'Spectrum Analyst',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster multi-band triage (+10 all stats, improved filter precision).',
      },
      {
        stage: 3,
        title: 'Outback Cyber-Ranger',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Night-ready reinforced bill sensor and wideband SDR capture lock.',
      },
      {
        stage: 4,
        title: 'Apex Signal Sentinel',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Armored titanium parabolic form with rapid high-accuracy protocol execution.',
      },
      {
        stage: 5,
        title: 'Uluru Storm Leviathan (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal Outback Kaiju evolution with twin radar crests and blazing speed.',
      },
      {
        stage: 6,
        title: 'Omega Chrome Leviathan',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Transcendent orbital-link cyberpunk Leviathan with peak precision and lightning execution.',
      },
    ],
  },
  {
    id: 'koalagotchi',
    name: 'Koalagotchi',
    role: 'BLE GATT & Local Audio Specialist',
    tagline:
      'Decodes Bluetooth GATT services and calibrates local paired audio — evolving into the Drop-Bear Bass Colossus.',
    defaultTab: 'ble-audio',
    accentColor: '#1D4ED8',
    baseImage: '/src/assets/images/koalagotchi_base_3d_1796415896165.jpg',
    apexImage: '/src/assets/images/koalagotchi_apex_3d_1796415896233.jpg',
    kaijuImage: '/src/assets/images/koalagotchi_kaiju_3d_1796416764457.jpg',
    favoriteSnack: 'Eucalyptus Mint Leaf',
    idleLines: [
      'Bobbing to a clean 440 Hz stereo sweep.',
      'A fresh Eucalyptus Mint Leaf keeps my GATT decoder sharp!',
      'Inspecting Bluetooth SIG UUID 0x180F battery telemetry.',
      'Acoustic turbines humming smoothly — ready for audio calibration!',
    ],
    baseStats: { analysis: 44, wireless: 56, defense: 34 },
    specialties: [
      'GATT service & UUID decoder',
      'HCI frame header breakdown',
      'Local stereo & tone audio studio',
    ],
    samplePrompts: [
      'Explain Bluetooth GATT Battery Service UUID 0x180F and characteristic 0x2A19',
      'How do I check which Bluetooth devices are paired on Linux?',
      'Explain how LE Audio Sink ASE characteristics work',
    ],
    skills: [
      {
        id: 'koala-gatt',
        name: 'GATT UUID Deep Decode',
        domain: 'BLE Profiles',
        energyCost: 15,
        baseDurationMs: 1600,
        summary: 'Maps 16-bit Bluetooth SIG service UUIDs and decodes raw characteristic hex into UTF-8 and units.',
        outputPreview: 'Decoded 0x180F/0x2A19 -> 84% · 0x180A/0x2A29 -> "KoalaLabs"',
      },
      {
        id: 'koala-hci',
        name: 'HCI Header Timing Check',
        domain: 'BLE Diagnostics',
        energyCost: 18,
        baseDurationMs: 1750,
        summary: 'Inspects BLE advertising channel 37/38/39 intervals and LE Audio endpoint states.',
        outputPreview: 'Ch 37/38/39 balanced · Sink ASE codec ready · 0 dropped frames',
      },
      {
        id: 'koala-stereo',
        name: 'Stereo Acoustic Calibration',
        domain: 'Local Audio',
        energyCost: 20,
        baseDurationMs: 1850,
        summary: 'Runs left/center/right harmonic reference checks for your own paired headphones or car speakers.',
        outputPreview: 'L/R phase aligned · 440 Hz THD < 0.1% · Output headroom nominal',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Acoustic Apprentice',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Chill starter koala exploring core GATT profiles and local audio tones.',
      },
      {
        stage: 2,
        title: 'GATT Engineer',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Sharper hex decoding accuracy and faster characteristic lookup.',
      },
      {
        stage: 3,
        title: 'Sub-Bass Netrunner',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Cybernetic bone-conduction earplates and dual BLE packet decoders.',
      },
      {
        stage: 4,
        title: 'Apex Sound Master',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Carbon-sapphire studio headset with shoulder acoustic tuner deck.',
      },
      {
        stage: 5,
        title: 'Drop-Bear Bass Colossus (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Towering eucalyptus-armored Aussie Kaiju with sonic ear turbines and rapid precision.',
      },
      {
        stage: 6,
        title: 'Neon Resonant Seraph',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Zero-latency Night-City harmonic Sovereign with crystalline full-band clarity.',
      },
    ],
  },
  {
    id: 'gatorgotchi',
    name: 'Gatorgotchi',
    role: 'Defensive Privacy Guardian',
    tagline:
      'Audits personal wireless hygiene and workstation defenses — evolving into the Saltie Sovereign Kaiju Titan.',
    defaultTab: 'defense',
    accentColor: '#B45309',
    baseImage: '/src/assets/images/gatorgotchi_base_3d_1796415897501.jpg',
    apexImage: '/src/assets/images/gatorgotchi_apex_3d_1796415898057.jpg',
    kaijuImage: '/src/assets/images/gatorgotchi_kaiju_3d_1796416765091.jpg',
    favoriteSnack: 'Outback Bush Jerky',
    idleLines: [
      'Keeping an eye on open public Wi-Fi SSIDs, mate.',
      'Firewall profiles standing tall — toss me some Outback Bush Jerky!',
      'DNS-over-HTTPS verified. Personal privacy perimeter steady.',
      'Aegis shield charged and ready for defensive hygiene checks!',
    ],
    baseStats: { analysis: 42, wireless: 40, defense: 60 },
    specialties: [
      'Personal tracker safety checks',
      'Wi-Fi & DNS hygiene audits',
      'Actionable hardening checklists',
    ],
    samplePrompts: [
      'Audit my Windows Defender Firewall profiles safely',
      'How do I check for unknown Bluetooth trackers on my phone?',
      'List open local TCP listening ports on my PC',
    ],
    skills: [
      {
        id: 'gator-tracker',
        name: 'Unknown Tracker Safety Sweep',
        domain: 'Personal Privacy',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Reviews unknown BLE beacon advisories and verifies mobile tracker-alert readiness.',
        outputPreview: 'Verified unknown-tracker protocol · 0 unreviewed persistent beacons',
      },
      {
        id: 'gator-hygiene',
        name: 'Wi-Fi & DoH Hygiene Audit',
        domain: 'Network Defense',
        energyCost: 18,
        baseDurationMs: 1750,
        summary: 'Checks WPA3-SAE PMF adoption, random MAC addresses, and encrypted DNS-over-HTTPS status.',
        outputPreview: 'WPA3-SAE PMF confirmed · Encrypted DoH active · MAC randomization on',
      },
      {
        id: 'gator-firewall',
        name: 'Host Firewall Posture Check',
        domain: 'Endpoint Hardening',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Audits Domain, Private, and Public host firewall profiles plus USB AutoPlay safety.',
        outputPreview: 'All 3 firewall profiles enforced · Inbound default Block · USB AutoPlay off',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Privacy Watchman',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Alert rookie guardian monitoring baseline workstation hygiene.',
      },
      {
        stage: 2,
        title: 'Hygiene Warden',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Stronger defensive audit precision and quicker anomaly review.',
      },
      {
        stage: 3,
        title: 'Billabong Enforcer',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Chrome-scale kinetic vest and automated DNS-over-HTTPS verification rig.',
      },
      {
        stage: 4,
        title: 'Apex Shield Commander',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Obsidian-and-bronze armored commander with rapid endpoint verification.',
      },
      {
        stage: 5,
        title: 'Saltie Sovereign Titan (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal Outback Saltwater Crocodile Kaiju with molten dorsal spires and defensive mastery.',
      },
      {
        stage: 6,
        title: 'Aegis Singularity Kaiju',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Supreme cyber-hardened guardian citadel with instant local anomaly neutralization.',
      },
    ],
  },
  {
    id: 'dingogotchi',
    name: 'Dingogotchi',
    role: 'OSINT, Recon & Threat Intel Scout',
    tagline:
      'Maps public DNS/DMARC records, RDAP/ASN footprints, and certificate logs — evolving into the Red-Dust Satellite Fenrir.',
    defaultTab: 'defense',
    accentColor: '#F59E0B',
    baseImage: '/src/assets/images/dingogotchi_base_3d_1796746486635.jpg',
    apexImage: '/src/assets/images/dingogotchi_kaiju_3d_1796746481594.jpg',
    kaijuImage: '/src/assets/images/dingogotchi_kaiju_3d_1796746481594.jpg',
    favoriteSnack: 'Red-Dust Biltong Strips',
    idleLines: [
      'Tracking passive DNS and DMARC posture across the outback horizon.',
      'Toss me some Red-Dust Biltong Strips — ready for a public footprint sweep!',
      'Cross-referencing RDAP ASN blocks and certificate transparency logs.',
      'My parabolic ears pick up stale subdomains before anyone else does.',
    ],
    baseStats: { analysis: 58, wireless: 42, defense: 44 },
    specialties: [
      'Passive DNS, SPF/DMARC & MX posture',
      'RDAP / WHOIS / ASN exposure mapping',
      'Certificate Transparency & subdomain hygiene',
    ],
    samplePrompts: [
      'Audit SPF, DKIM, and DMARC records on my public domain defensively',
      'How do I verify Certificate Transparency logs for unauthorized subdomains?',
      'Explain how to map ASN and RDAP ownership safely during authorized recon',
    ],
    skills: [
      {
        id: 'dingo-dns-recon',
        name: 'Passive DNS & DMARC Footprint',
        domain: 'OSINT / DNS Intel',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Queries live public A/MX/NS/DMARC DNS records to uncover mail-spoofing gaps and exposed hostnames.',
        outputPreview: 'Resolved public A/MX/NS/DMARC posture · verified mail authentication policy',
      },
      {
        id: 'dingo-whois-footprint',
        name: 'RDAP & ASN Exposure Map',
        domain: 'Threat Intelligence',
        energyCost: 18,
        baseDurationMs: 1800,
        summary: 'Runs read-only RDAP/WHOIS/IP ownership triage and audits public perimeter exposure on authorized domains.',
        outputPreview: 'Mapped ASN ownership & public IP scope · 0 unmanaged shadow records flagged',
      },
      {
        id: 'dingo-cert-ct',
        name: 'Cert Transparency & Subdomain Hygiene',
        domain: 'Attack Surface Recon',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Audits TLS certificate SAN hygiene, wildcard scope, and passive OSINT inventory readiness.',
        outputPreview: 'Audited public TLS SAN footprint · verified certificate hygiene baseline',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Outback Recon Pup',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Keen-eyed desert scout tracking public DNS and OSINT footprints.',
      },
      {
        stage: 2,
        title: 'OSINT Tracker',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster DNS/RDAP correlation and sharper exposure classification.',
      },
      {
        stage: 3,
        title: 'Desert Threat Hunter',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Upgraded satellite ear-transceivers and multi-record ASN enrichment.',
      },
      {
        stage: 4,
        title: 'Apex Intel Pathfinder',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Armored horizon-optic hound mapping full external attack surfaces cleanly.',
      },
      {
        stage: 5,
        title: 'Red-Dust Satellite Fenrir (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal cyber-dingo Kaiju crowned with orbital OSINT relay fins.',
      },
      {
        stage: 6,
        title: 'Solaris Panopticon Fenrir',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Sovereign threat-intel Kaiju unifying global DNS, RDAP, and CT telemetry.',
      },
    ],
  },
  {
    id: 'echidnagotchi',
    name: 'Echidnagotchi',
    role: 'Web AppSec & Authorized Pentest Auditor',
    tagline:
      'Audits OWASP HTTP security headers, API auth tokens, and authorized Nmap scope — evolving into the Quill-Storm Bastion Behemoth.',
    defaultTab: 'defense',
    accentColor: '#A855F7',
    baseImage: '/src/assets/images/echidnagotchi_base_3d_1796746486933.jpg',
    apexImage: '/src/assets/images/echidnagotchi_kaiju_3d_1796746483280.jpg',
    kaijuImage: '/src/assets/images/echidnagotchi_kaiju_3d_1796746483280.jpg',
    favoriteSnack: 'Violet Termite Truffles',
    idleLines: [
      'Quills bristling — checking Content-Security-Policy and HSTS headers!',
      'Got any Violet Termite Truffles? Time to review OWASP API auth posture.',
      'Scanning authorized service banners for stale TLS ciphers.',
      'Zero blind exploits here — strict authorized scope and crisp remediation notes.',
    ],
    baseStats: { analysis: 56, wireless: 34, defense: 54 },
    specialties: [
      'OWASP CSP, HSTS & CORS header audits',
      'API JWT / OAuth2 & cookie flag review',
      'Authorized Nmap service & script safety linting',
    ],
    samplePrompts: [
      'Audit HTTP response headers for missing CSP, HSTS, and X-Frame-Options',
      'Review an API authentication flow for OWASP Broken Object Level Authorization risks',
      'Build a safe read-only Nmap XML inventory command for my authorized lab subnet',
    ],
    skills: [
      {
        id: 'echidna-owasp-headers',
        name: 'OWASP Security Header & CSP Audit',
        domain: 'Web AppSec',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Audits HTTP security headers (HSTS, CSP, X-Content-Type-Options, Referrer-Policy, SameSite) for defensive gaps.',
        outputPreview: 'Graded HTTP header policy · flagged missing CSP / HSTS hardening controls',
      },
      {
        id: 'echidna-api-auth',
        name: 'API Auth & Token Hygiene Review',
        domain: 'API Security',
        energyCost: 18,
        baseDurationMs: 1800,
        summary: 'Inspects JWT/cookie flags, CORS origins, and authorization guardrails against OWASP API Top 10 pitfalls.',
        outputPreview: 'Verified token & CORS posture · 0 wildcard credential leaks permitted',
      },
      {
        id: 'echidna-nmap-audit',
        name: 'Authorized Nmap & Script Scope Lint',
        domain: 'Authorized Pentest',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Verifies authorized lab Nmap commands & script syntax with strict safety linting before execution.',
        outputPreview: 'Safety-linted authorized inventory script · read-only XML output verified',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Quill-Probe Auditor',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Sharp-eyed junior AppSec echidna inspecting HTTP headers and TLS hygiene.',
      },
      {
        stage: 2,
        title: 'OWASP Reviewer',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster CSP/CORS triage and stronger remediation accuracy.',
      },
      {
        stage: 3,
        title: 'API Sentinel',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Fiber-optic spine array isolating auth misconfigurations and leaky headers.',
      },
      {
        stage: 4,
        title: 'Apex Red-Blue Strategist',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Armored authorized-pentest specialist pairing safe recon with instant hardening patches.',
      },
      {
        stage: 5,
        title: 'Quill-Storm Bastion Behemoth (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal armored echidna Kaiju projecting plasma quill firewalls across web stacks.',
      },
      {
        stage: 6,
        title: 'Aether Zero-Day Sovereign',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Transcendent AppSec Kaiju delivering instant OWASP verification and hardened remediation.',
      },
    ],
  },
  {
    id: 'wombatgotchi',
    name: 'Wombatgotchi',
    role: 'Hardware, Firmware & DFIR Forensics Engineer',
    tagline:
      'Decodes IoT/UART firmware hex dumps, correlates DFIR incident timelines, and audits SBOM supply chains — evolving into the Iron-Burrow Obsidian Titan.',
    defaultTab: 'captures',
    accentColor: '#10B981',
    baseImage: '/src/assets/images/wombatgotchi_base_3d_1796746488957.jpg',
    apexImage: '/src/assets/images/wombatgotchi_kaiju_3d_1796746484537.jpg',
    kaijuImage: '/src/assets/images/wombatgotchi_kaiju_3d_1796746484537.jpg',
    favoriteSnack: 'Ironbark Root Biscuits',
    idleLines: [
      'Digging deep into ELF headers and UART boot logs — steady as bedrock.',
      'Got any Ironbark Root Biscuits? My logic analyzer probes are warmed up!',
      'Correlating timestamps across captures and defense advisories.',
      'Checking firmware magic bytes and SHA-256 artifact integrity.',
    ],
    baseStats: { analysis: 54, wireless: 36, defense: 54 },
    specialties: [
      'IoT / UART firmware hex & magic-byte triage',
      'DFIR timeline & artifact correlation',
      'Host binary & SBOM supply-chain integrity',
    ],
    samplePrompts: [
      'Explain how to inspect an IoT firmware image safely with binwalk and strings',
      'How do I build a read-only DFIR triage timeline from Linux or Windows logs?',
      'Verify SHA-256 hashes and SBOM integrity for portable defensive binaries',
    ],
    skills: [
      {
        id: 'wombat-firmware-hex',
        name: 'Firmware Magic-Byte & Hex Triage',
        domain: 'Hardware / Firmware',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Inspects raw firmware/UART hex signatures (ELF, SquashFS, ZIP, U-Boot) and decodes embedded ASCII strings.',
        outputPreview: 'Identified firmware header magic bytes · decoded ASCII banner cleanly',
      },
      {
        id: 'wombat-dfir-timeline',
        name: 'DFIR Artifact & Timeline Correlation',
        domain: 'Forensics / IR',
        energyCost: 18,
        baseDurationMs: 1800,
        summary: 'Correlates workspace captures, defense events, and anomaly timestamps into an actionable forensic timeline.',
        outputPreview: 'Correlated captures + defense events · preserved forensic timeline artifact',
      },
      {
        id: 'wombat-sbom-lint',
        name: 'Host Tooling & SBOM Integrity Check',
        domain: 'Supply-Chain Security',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Audits local host defensive CLI binaries, verification scripts, and portable supply-chain hygiene.',
        outputPreview: 'Audited host binary inventory & checksum workflow · 0 unsafe steps flagged',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Burrow Bench Tech',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Sturdy starter wombat running clean hex inspection and artifact hashing.',
      },
      {
        stage: 2,
        title: 'Firmware Excavator',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster magic-byte identification and deeper DFIR log parsing.',
      },
      {
        stage: 3,
        title: 'UART Logic Diver',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Reinforced logic-probe harness for rapid hardware & embedded forensics.',
      },
      {
        stage: 4,
        title: 'Apex Forensics Warden',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Heavy-plated incident responder correlating multi-source captures with precision.',
      },
      {
        stage: 5,
        title: 'Iron-Burrow Obsidian Titan (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal armored wombat Kaiju built like an unbreakable forensic bunker.',
      },
      {
        stage: 6,
        title: 'Bedrock Monolith Sovereign',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Ultimate hardware & DFIR Kaiju with zero-loss evidence preservation and speed.',
      },
    ],
  },
  {
    id: 'tassiegotchi',
    name: 'Tassiegotchi',
    role: 'Bug Bounty Hunter & Responsible Disclosure Collector',
    tagline:
      'Automates authorized scope triage and disclosure drafting from prompts, guides manual hunts phase-by-phase, and collects CVSS-scored bounties — evolving into the Tasmanian Storm Titan.',
    defaultTab: 'bounty',
    accentColor: '#F59E0B',
    baseImage: '/src/assets/images/tassiegotchi_base_3d_1797456012440.jpg',
    apexImage: '/src/assets/images/tassiegotchi_kaiju_3d_1797456014426.jpg',
    kaijuImage: '/src/assets/images/tassiegotchi_kaiju_3d_1797456014426.jpg',
    favoriteSnack: 'Cradle Mountain Berry Jerky',
    idleLines: [
      'Checking Disclose.io safe-harbor terms before inspecting any endpoint!',
      'Got any Cradle Mountain Berry Jerky? Ready to triage a fresh bounty scope.',
      'Scoring CVSS v3.1 vectors cleanly — zero duplicate fluff in my ledger!',
      'Want me to hunt autonomously from your prompt or coach your manual steps?',
    ],
    baseStats: { analysis: 58, wireless: 34, defense: 50 },
    specialties: [
      'Prompt-driven autonomous triage & disclosure publishing',
      'Phase-by-phase guided & manual bug bounty workflows',
      'Wildcard scope validation & FIRST CVSS v3.1 scoring',
    ],
    samplePrompts: [
      'Audit CORS origin headers on our authorized API route and publish a CVSS report',
      'Check missing HSTS/CSP security headers and build a safe disclosure draft',
      'Guide me step-by-step through checking IDOR/BOLA between two owned test accounts',
    ],
    skills: [
      {
        id: 'tassie-scope-parse',
        name: 'Program Scope & Safe-Harbor Guard',
        domain: 'Bug Bounty Scope',
        energyCost: 14,
        baseDurationMs: 1550,
        summary: 'Validates candidate URLs against wildcard in-scope and exclusion rules before research begins.',
        outputPreview: 'Verified authorized scope boundary · 0 out-of-scope rules violated',
      },
      {
        id: 'tassie-cvss-triage',
        name: 'CVSS v3.1 & CWE Triage Synthesis',
        domain: 'Vulnerability Scoring',
        energyCost: 18,
        baseDurationMs: 1750,
        summary: 'Computes exact FIRST CVSS v3.1 vectors, maps CWE IDs, and prevents duplicate root-cause reports.',
        outputPreview: 'Computed CVSS:3.1 vector · mapped CWE & server remediation fix',
      },
      {
        id: 'tassie-disclosure-publish',
        name: 'Coordinated Disclosure Report Publish',
        domain: 'Bounty Publishing',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Packages reproduction notes, impact summary, and vendor patch steps into a HackerOne-ready Markdown bundle.',
        outputPreview: 'Published structured report to Collected Bounties Vault (.md ready)',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Scope Tracker',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Keen Tasmanian Devil scout checking safe-harbor scope rules cleanly.',
      },
      {
        stage: 2,
        title: 'Triage Collector',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster CWE classification and duplicate-free evidence logging.',
      },
      {
        stage: 3,
        title: 'CVSS Assessor',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Tactical monocle visor with crisp FIRST CVSS v3.1 scoring precision.',
      },
      {
        stage: 4,
        title: 'Apex Bounty Hunter',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Full-spectrum prompt-to-report disclosure automation & team coaching.',
      },
      {
        stage: 5,
        title: 'Tasmanian Storm Titan (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Armored Aussie Devil Kaiju carrying a holographic bounty ledger crest.',
      },
      {
        stage: 6,
        title: 'Hall-of-Fame Legend',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Master coordinator of responsible disclosures, triage precision, and high-signal bounties.',
      },
    ],
  },
  {
    id: 'cassogotchi',
    name: 'CassoGotchi',
    role: 'Network Engineering & Infrastructure Pentest Specialist',
    tagline:
      'Armed with a neural keratin casque and deep mastery of subnet architecture, VLAN segmentation, BGP/ASN routing, router ACL hardening, and OpenWrt Rogue AP auditing — evolving into the Daintree Citadel Titan.',
    defaultTab: 'defense',
    accentColor: '#0284C7',
    baseImage: '/src/assets/images/cassogotchi_base_3d_1797495916430.jpg',
    apexImage: '/src/assets/images/cassogotchi_kaiju_3d_1797495915905.jpg',
    kaijuImage: '/src/assets/images/cassogotchi_kaiju_3d_1797495915905.jpg',
    favoriteSnack: 'Daintree Silicon Berries',
    idleLines: [
      'Casque telemetry tuned to core gateway BGP tables — all routes verified.',
      'Got any Daintree Silicon Berries? Ready for a VLAN isolation sweep!',
      'Auditing firewall rule priority, OpenWrt rogue APs, and subnet routing tables.',
      'Territorial boundary locked down — zero rogue AP leaks permitted.',
    ],
    baseStats: { analysis: 58, wireless: 44, defense: 56 },
    specialties: [
      'Subnet topology, VLAN segmentation & gateway hardening',
      'BGP, ASN & public IP perimeter reconnaissance',
      'OpenWrt / Pi 5 Rogue AP & Karma probe simulation audits',
    ],
    samplePrompts: [
      'Audit my network subnet topology and check VLAN isolation rules',
      'How do I secure BGP routing against prefix hijacking and route leaks?',
      'Configure an OpenWrt rogue AP with hostapd and dnsmasq on my Pi 5',
    ],
    skills: [
      {
        id: 'casso-vlan-audit',
        name: 'VLAN & Subnet Segmentation Audit',
        domain: 'Network Pentest',
        energyCost: 15,
        baseDurationMs: 1650,
        summary: 'Evaluates VLAN trunking, subnet masks, and inter-VLAN routing access control lists.',
        outputPreview: 'Verified VLAN isolation · 0 unauthorized inter-VLAN forwarding gaps',
      },
      {
        id: 'casso-bgp-recon',
        name: 'BGP, ASN & Public Perimeter Recon',
        domain: 'OSINT / Network Intel',
        energyCost: 18,
        baseDurationMs: 1800,
        summary: 'Maps autonomous system number (ASN) reachability, BGP peering paths, and public gateway exposure.',
        outputPreview: 'Mapped ASN peers & gateway footprint · 0 shadow subnets exposed',
      },
      {
        id: 'casso-openwrt-rogue',
        name: 'OpenWrt Rogue AP & Karma Linter',
        domain: 'Infrastructure Security',
        energyCost: 20,
        baseDurationMs: 1900,
        summary: 'Lints router configurations, hostapd beacon parameters, and captive portal dnsmasq rules against hardening standards.',
        outputPreview: 'Audited OpenWrt hostapd & dnsmasq posture · captive portal redirection verified',
      },
    ],
    evolutionStages: [
      {
        stage: 1,
        title: 'Rainforest Route Scout',
        minXp: 0,
        minBond: 0,
        minSuccessfulSkills: 0,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Keen Cassowary network cadet mapping local subnets and IP telemetry.',
      },
      {
        stage: 2,
        title: 'Subnet Architect',
        minXp: 200,
        minBond: 55,
        minSuccessfulSkills: 3,
        minTier2Gear: 0,
        modelTier: 'base',
        perkSummary: 'Faster VLAN routing check and cleaner CIDR calculations.',
      },
      {
        stage: 3,
        title: 'Infrastructure Pentester',
        minXp: 480,
        minBond: 66,
        minSuccessfulSkills: 5,
        minTier2Gear: 1,
        modelTier: 'apex',
        perkSummary: 'Upgraded BGP packet sniffer and gateway ACL analyzer.',
      },
      {
        stage: 4,
        title: 'Apex Network Architect',
        minXp: 820,
        minBond: 76,
        minSuccessfulSkills: 8,
        minTier2Gear: 2,
        modelTier: 'apex',
        perkSummary: 'Hardened enterprise router core mapping complex multihop topologies.',
      },
      {
        stage: 5,
        title: 'Daintree Citadel Titan (Aussie Kaiju)',
        minXp: 1250,
        minBond: 88,
        minSuccessfulSkills: 12,
        minTier2Gear: 2,
        modelTier: 'kaiju',
        perkSummary: 'Colossal Australian Cassowary Kaiju bridging global BGP autonomous systems with absolute resilience.',
      },
      {
        stage: 6,
        title: 'Quantum Core Sovereign',
        minXp: 1850,
        minBond: 95,
        minSuccessfulSkills: 16,
        minTier2Gear: 3,
        modelTier: 'kaiju',
        perkSummary: 'Supreme network singularity governing zero-trust infrastructure security across all layers.',
      },
    ],
  },
];

export const GEAR_CATALOG: GearItem[] = [
  // Platygotchi gear (Head, Rig, Module — Tiers 1, 2 & 3 Cyber-Masterwork)
  {
    id: 'platy-head-1',
    companionId: 'platygotchi',
    slot: 'head',
    name: 'Field Signal Lens',
    tier: 1,
    unlockXp: 0,
    summary: 'Baseline optical magnifier for inspecting packet headers.',
    statBonuses: { analysis: 6, wireless: 4, defense: 2 },
  },
  {
    id: 'platy-head-1b',
    companionId: 'platygotchi',
    slot: 'head',
    name: 'Outback Neon Monocle',
    tier: 1,
    unlockXp: 80,
    summary: 'Amber polarization eye-mount for rapid beacon RSSI inspection.',
    statBonuses: { analysis: 9, wireless: 7, defense: 3 },
  },
  {
    id: 'platy-head-2',
    companionId: 'platygotchi',
    slot: 'head',
    name: 'Multi-Band Optical Eyepiece',
    tier: 2,
    unlockXp: 220,
    summary: 'High-contrast telemetry scope tuned for 2.4/5 GHz and ISM study.',
    statBonuses: { analysis: 16, wireless: 10, defense: 4 },
  },
  {
    id: 'platy-head-3',
    companionId: 'platygotchi',
    slot: 'head',
    name: 'Arasaka Neural AR Visor',
    tier: 3,
    unlockXp: 950,
    summary: 'Full-spectrum cyberpunk optical deck plotting Wi-Fi 7 & LoRa waterfall vectors live.',
    statBonuses: { analysis: 24, wireless: 18, defense: 10 },
  },
  {
    id: 'platy-rig-1',
    companionId: 'platygotchi',
    slot: 'rig',
    name: 'Folding Antenna Pack',
    tier: 1,
    unlockXp: 0,
    summary: 'Compact field backpack with whip antenna and field wrenches.',
    statBonuses: { analysis: 4, wireless: 8, defense: 4 },
  },
  {
    id: 'platy-rig-1b',
    companionId: 'platygotchi',
    slot: 'rig',
    name: 'Nomad Dual-Dipole Harness',
    tier: 1,
    unlockXp: 110,
    summary: 'Cross-strapped dipole rig balancing 2.4 GHz and 915 MHz ISM sweep gain.',
    statBonuses: { analysis: 7, wireless: 12, defense: 5 },
  },
  {
    id: 'platy-rig-2',
    companionId: 'platygotchi',
    slot: 'rig',
    name: 'Parabolic Telemetry Array',
    tier: 2,
    unlockXp: 520,
    summary: 'Upgraded titanium dish rig built for wide-band receive-only labs.',
    statBonuses: { analysis: 12, wireless: 18, defense: 8 },
  },
  {
    id: 'platy-rig-3',
    companionId: 'platygotchi',
    slot: 'rig',
    name: 'Orbital Phased-Array Exo-Spine',
    tier: 3,
    unlockXp: 1200,
    summary: 'Cybernetic dorsal phased array locking ADS-B, NOAA, and Wi-Fi channels simultaneously.',
    statBonuses: { analysis: 18, wireless: 28, defense: 14 },
  },
  {
    id: 'platy-mod-1',
    companionId: 'platygotchi',
    slot: 'module',
    name: 'Portable USB Vault Drive',
    tier: 1,
    unlockXp: 0,
    summary: 'Stores structured /captures folders and study logs cleanly.',
    statBonuses: { analysis: 5, wireless: 4, defense: 5 },
  },
  {
    id: 'platy-mod-2',
    companionId: 'platygotchi',
    slot: 'module',
    name: 'Wireshark Filter Co-Processor',
    tier: 2,
    unlockXp: 360,
    summary: 'Accelerates multi-format JSON, CSV, and display-filter exports.',
    statBonuses: { analysis: 15, wireless: 8, defense: 6 },
  },
  {
    id: 'platy-mod-3',
    companionId: 'platygotchi',
    slot: 'module',
    name: 'Quantum PCAP Triage Shard',
    tier: 3,
    unlockXp: 1400,
    summary: 'Slotted solid-state coprocessor for zero-lag Npcap stream indexing and offline AI notes.',
    statBonuses: { analysis: 24, wireless: 14, defense: 14 },
  },

  // Koalagotchi gear
  {
    id: 'koala-head-1',
    companionId: 'koalagotchi',
    slot: 'head',
    name: 'Cobalt Studio Headphones',
    tier: 1,
    unlockXp: 0,
    summary: 'Balanced over-ear studio cans for stereo balance calibration.',
    statBonuses: { analysis: 4, wireless: 8, defense: 2 },
  },
  {
    id: 'koala-head-1b',
    companionId: 'koalagotchi',
    slot: 'head',
    name: 'Holo-Acoustic Ear Cuffs',
    tier: 1,
    unlockXp: 80,
    summary: 'Lightweight cyber-cuffs tuned for low-latency BLE LC3 voice monitoring.',
    statBonuses: { analysis: 7, wireless: 11, defense: 4 },
  },
  {
    id: 'koala-head-2',
    companionId: 'koalagotchi',
    slot: 'head',
    name: 'Carbon Sapphire LE Headset',
    tier: 2,
    unlockXp: 220,
    summary: 'Reference-grade LE Audio acoustic headset with sapphire inlays.',
    statBonuses: { analysis: 12, wireless: 18, defense: 4 },
  },
  {
    id: 'koala-head-3',
    companionId: 'koalagotchi',
    slot: 'head',
    name: 'Synapse Bone-Conductance Crown',
    tier: 3,
    unlockXp: 950,
    summary: 'Night-City bone-conductance rig mapping 37/38/39 BLE phase shifts in stereo.',
    statBonuses: { analysis: 18, wireless: 28, defense: 10 },
  },
  {
    id: 'koala-rig-1',
    companionId: 'koalagotchi',
    slot: 'rig',
    name: 'Belt BLE USB Adapter',
    tier: 1,
    unlockXp: 0,
    summary: 'Standard Bluetooth 5.3 receiver for local GATT inspection.',
    statBonuses: { analysis: 6, wireless: 8, defense: 4 },
  },
  {
    id: 'koala-rig-1b',
    companionId: 'koalagotchi',
    slot: 'rig',
    name: 'Dual-HCI Sniffer Bandolier',
    tier: 1,
    unlockXp: 110,
    summary: 'Captures parallel classic Bluetooth and LE Audio control channels.',
    statBonuses: { analysis: 9, wireless: 12, defense: 5 },
  },
  {
    id: 'koala-rig-2',
    companionId: 'koalagotchi',
    slot: 'rig',
    name: 'Shoulder Acoustic Tuner Deck',
    tier: 2,
    unlockXp: 520,
    summary: 'Dual-channel acoustic level monitor and HCI header analyzer.',
    statBonuses: { analysis: 14, wireless: 16, defense: 6 },
  },
  {
    id: 'koala-rig-3',
    companionId: 'koalagotchi',
    slot: 'rig',
    name: 'Cryo-Turbine Harmonic Reactor',
    tier: 3,
    unlockXp: 1200,
    summary: 'Cybernetic twin turbine pack filtering BLE noise floor with sub-millisecond timing.',
    statBonuses: { analysis: 20, wireless: 26, defense: 12 },
  },
  {
    id: 'koala-mod-1',
    companionId: 'koalagotchi',
    slot: 'module',
    name: 'GATT UUID Reference Pouch',
    tier: 1,
    unlockXp: 0,
    summary: 'Quick-reference Bluetooth SIG service registry.',
    statBonuses: { analysis: 6, wireless: 4, defense: 3 },
  },
  {
    id: 'koala-mod-2',
    companionId: 'koalagotchi',
    slot: 'module',
    name: 'Precision Stereo Sweep Module',
    tier: 2,
    unlockXp: 360,
    summary: 'Calibrates left/right audio output and car cabin balance.',
    statBonuses: { analysis: 10, wireless: 14, defense: 5 },
  },
  {
    id: 'koala-mod-3',
    companionId: 'koalagotchi',
    slot: 'module',
    name: 'Chromewave DSP Matrix Deck',
    tier: 3,
    unlockXp: 1400,
    summary: 'Full offline harmonic synthesizer and instant BLE manufacturer ID decoder.',
    statBonuses: { analysis: 20, wireless: 24, defense: 12 },
  },

  // Gatorgotchi gear
  {
    id: 'gator-head-1',
    companionId: 'gatorgotchi',
    slot: 'head',
    name: 'Amber Optical Glasses',
    tier: 1,
    unlockXp: 0,
    summary: 'High-contrast defensive glasses for spotting network anomalies.',
    statBonuses: { analysis: 6, wireless: 4, defense: 8 },
  },
  {
    id: 'gator-head-1b',
    companionId: 'gatorgotchi',
    slot: 'head',
    name: 'Laser-Range Security Goggles',
    tier: 1,
    unlockXp: 80,
    summary: 'HUD lens highlighting rogue captive portals and unencrypted probes.',
    statBonuses: { analysis: 8, wireless: 6, defense: 12 },
  },
  {
    id: 'gator-head-2',
    companionId: 'gatorgotchi',
    slot: 'head',
    name: 'Sentinel Helm Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'Upgraded threat-hygiene optics with tracker alert readout.',
    statBonuses: { analysis: 12, wireless: 8, defense: 18 },
  },
  {
    id: 'gator-head-3',
    companionId: 'gatorgotchi',
    slot: 'head',
    name: 'Kiroshi Aegis Cyber-Helm',
    tier: 3,
    unlockXp: 950,
    summary: 'Segmented cyberpunk battle visor flagging BLE AirTag stalks and evil-twin BSSIDs.',
    statBonuses: { analysis: 18, wireless: 14, defense: 28 },
  },
  {
    id: 'gator-rig-1',
    companionId: 'gatorgotchi',
    slot: 'rig',
    name: 'Charcoal Guardian Vest',
    tier: 1,
    unlockXp: 0,
    summary: 'Structured utility vest with brass shield insignia.',
    statBonuses: { analysis: 4, wireless: 4, defense: 10 },
  },
  {
    id: 'gator-rig-1b',
    companionId: 'gatorgotchi',
    slot: 'rig',
    name: 'Kevlar Firewall Harness',
    tier: 1,
    unlockXp: 110,
    summary: 'Tactical chest rig holding cold-storage USB keys and port blockers.',
    statBonuses: { analysis: 7, wireless: 6, defense: 14 },
  },
  {
    id: 'gator-rig-2',
    companionId: 'gatorgotchi',
    slot: 'rig',
    name: 'Obsidian-Bronze Carapace',
    tier: 2,
    unlockXp: 520,
    summary: 'Full defensive plate armor built for workstation hardening.',
    statBonuses: { analysis: 8, wireless: 10, defense: 22 },
  },
  {
    id: 'gator-rig-3',
    companionId: 'gatorgotchi',
    slot: 'rig',
    name: 'Sub-Dermal Reactive Exo-Scale',
    tier: 3,
    unlockXp: 1200,
    summary: 'Nanoweave Outback crocodile cyber-plating engineered for zero-trust lockdown.',
    statBonuses: { analysis: 14, wireless: 14, defense: 32 },
  },
  {
    id: 'gator-mod-1',
    companionId: 'gatorgotchi',
    slot: 'module',
    name: 'Field Audit Tablet',
    tier: 1,
    unlockXp: 0,
    summary: 'Tracks firewall, WPA3, and DNS-over-HTTPS checklists.',
    statBonuses: { analysis: 6, wireless: 4, defense: 6 },
  },
  {
    id: 'gator-mod-2',
    companionId: 'gatorgotchi',
    slot: 'module',
    name: 'Sentinel Shield Buckler',
    tier: 2,
    unlockXp: 360,
    summary: 'Reinforced defensive buckler symbolizing zero-trust hygiene.',
    statBonuses: { analysis: 8, wireless: 8, defense: 16 },
  },
  {
    id: 'gator-mod-3',
    companionId: 'gatorgotchi',
    slot: 'module',
    name: 'Zero-Trust EMP Capacitor',
    tier: 3,
    unlockXp: 1400,
    summary: 'Heavy reactive core validating endpoint ports, firewall rules, and tracker safety live.',
    statBonuses: { analysis: 14, wireless: 14, defense: 26 },
  },

  // Dingogotchi gear (OSINT, Recon & Threat Intel)
  {
    id: 'dingo-head-1',
    companionId: 'dingogotchi',
    slot: 'head',
    name: 'Desert Rangefinder Monocle',
    tier: 1,
    unlockXp: 0,
    summary: 'Amber reticle eyepiece highlighting DNS & RDAP domain pointers.',
    statBonuses: { analysis: 8, wireless: 4, defense: 3 },
  },
  {
    id: 'dingo-head-1b',
    companionId: 'dingogotchi',
    slot: 'head',
    name: 'Red-Dust OSINT Goggles',
    tier: 1,
    unlockXp: 80,
    summary: 'Dust-sealed optics tuned for parsing WHOIS and ASN ownership trails.',
    statBonuses: { analysis: 11, wireless: 6, defense: 5 },
  },
  {
    id: 'dingo-head-2',
    companionId: 'dingogotchi',
    slot: 'head',
    name: 'Parabolic Ear-Relay Crown',
    tier: 2,
    unlockXp: 220,
    summary: 'Dual-ear tactical relay magnifying passive subdomain & CT log signals.',
    statBonuses: { analysis: 18, wireless: 10, defense: 6 },
  },
  {
    id: 'dingo-head-3',
    companionId: 'dingogotchi',
    slot: 'head',
    name: 'Solaris Orbital Recon Visor',
    tier: 3,
    unlockXp: 950,
    summary: 'Full-horizon threat-intel HUD correlating global BGP, ASN, and DMARC posture.',
    statBonuses: { analysis: 28, wireless: 16, defense: 12 },
  },
  {
    id: 'dingo-rig-1',
    companionId: 'dingogotchi',
    slot: 'rig',
    name: 'Outback Recon Harness',
    tier: 1,
    unlockXp: 0,
    summary: 'Lightweight desert chest rig housing field notebook and OSINT index drive.',
    statBonuses: { analysis: 7, wireless: 5, defense: 5 },
  },
  {
    id: 'dingo-rig-1b',
    companionId: 'dingogotchi',
    slot: 'rig',
    name: 'Nomad Sat-Uplink Pack',
    tier: 1,
    unlockXp: 110,
    summary: 'Compact solar-fed uplink harness for public DNS and RDAP queries.',
    statBonuses: { analysis: 10, wireless: 9, defense: 6 },
  },
  {
    id: 'dingo-rig-2',
    companionId: 'dingogotchi',
    slot: 'rig',
    name: 'Mirage Telemetry Rig',
    tier: 2,
    unlockXp: 520,
    summary: 'Reinforced desert tactical plates with foldable satellite collector fins.',
    statBonuses: { analysis: 18, wireless: 14, defense: 10 },
  },
  {
    id: 'dingo-rig-3',
    companionId: 'dingogotchi',
    slot: 'rig',
    name: 'Fenrir Orbital Relay Mantle',
    tier: 3,
    unlockXp: 1200,
    summary: 'Cybernetic dorsal beacon array mapping global attack surfaces with zero noise.',
    statBonuses: { analysis: 28, wireless: 20, defense: 16 },
  },
  {
    id: 'dingo-mod-1',
    companionId: 'dingogotchi',
    slot: 'module',
    name: 'RDAP & DNS Dossier Pad',
    tier: 1,
    unlockXp: 0,
    summary: 'Offline reference ledger for SPF, DKIM, DMARC, and ASN records.',
    statBonuses: { analysis: 6, wireless: 3, defense: 4 },
  },
  {
    id: 'dingo-mod-2',
    companionId: 'dingogotchi',
    slot: 'module',
    name: 'Cert-Transparency Graph Shard',
    tier: 2,
    unlockXp: 360,
    summary: 'Accelerates SAN certificate & passive subdomain hygiene graphing.',
    statBonuses: { analysis: 16, wireless: 8, defense: 8 },
  },
  {
    id: 'dingo-mod-3',
    companionId: 'dingogotchi',
    slot: 'module',
    name: 'Panopticon Threat-Intel Core',
    tier: 3,
    unlockXp: 1400,
    summary: 'High-speed correlation shard cross-checking public OSINT feeds and DNS exposure.',
    statBonuses: { analysis: 26, wireless: 14, defense: 16 },
  },

  // Echidnagotchi gear (Web AppSec, API & Authorized Pentesting)
  {
    id: 'echidna-head-1',
    companionId: 'echidnagotchi',
    slot: 'head',
    name: 'Violet Header-Scan Specs',
    tier: 1,
    unlockXp: 0,
    summary: 'Precision lenses highlighting missing CSP, HSTS, and cookie security flags.',
    statBonuses: { analysis: 8, wireless: 2, defense: 6 },
  },
  {
    id: 'echidna-head-1b',
    companionId: 'echidnagotchi',
    slot: 'head',
    name: 'OWASP Telemetry Monocle',
    tier: 1,
    unlockXp: 80,
    summary: 'Live HTTP response inspector scoring OWASP Top 10 defensive posture.',
    statBonuses: { analysis: 11, wireless: 4, defense: 9 },
  },
  {
    id: 'echidna-head-2',
    companionId: 'echidnagotchi',
    slot: 'head',
    name: 'Quill-Optic Proxy Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'Multi-layer web proxy visor mapping API endpoints and CORS boundaries.',
    statBonuses: { analysis: 18, wireless: 6, defense: 14 },
  },
  {
    id: 'echidna-head-3',
    companionId: 'echidnagotchi',
    slot: 'head',
    name: 'Bastion Zero-Trust Crown',
    tier: 3,
    unlockXp: 950,
    summary: 'Neural AppSec visor verifying OAuth2, JWT, and TLS cipher suites instantaneously.',
    statBonuses: { analysis: 26, wireless: 10, defense: 22 },
  },
  {
    id: 'echidna-rig-1',
    companionId: 'echidnagotchi',
    slot: 'rig',
    name: 'Fiber-Quill Utility Vest',
    tier: 1,
    unlockXp: 0,
    summary: 'Compact purple-slate rig carrying authorized scope sheets and proxy certs.',
    statBonuses: { analysis: 6, wireless: 3, defense: 8 },
  },
  {
    id: 'echidna-rig-1b',
    companionId: 'echidnagotchi',
    slot: 'rig',
    name: 'CSP Hardening Bandolier',
    tier: 1,
    unlockXp: 110,
    summary: 'Modular AppSec harness packed with header templates and TLS audit probes.',
    statBonuses: { analysis: 9, wireless: 5, defense: 12 },
  },
  {
    id: 'echidna-rig-2',
    companionId: 'echidnagotchi',
    slot: 'rig',
    name: 'Spined AppSec Carapace',
    tier: 2,
    unlockXp: 520,
    summary: 'Armored quill-plate harness deflecting misconfigured CORS and auth leaks.',
    statBonuses: { analysis: 14, wireless: 8, defense: 20 },
  },
  {
    id: 'echidna-rig-3',
    companionId: 'echidnagotchi',
    slot: 'rig',
    name: 'Quill-Storm Plasma Exo-Aegis',
    tier: 3,
    unlockXp: 1200,
    summary: 'High-density cybernetic quill armor tuned for full-stack authorized pentest reviews.',
    statBonuses: { analysis: 24, wireless: 12, defense: 28 },
  },
  {
    id: 'echidna-mod-1',
    companionId: 'echidnagotchi',
    slot: 'module',
    name: 'HTTP Header Linter Deck',
    tier: 1,
    unlockXp: 0,
    summary: 'Checks Strict-Transport-Security, CSP, and SameSite flags offline.',
    statBonuses: { analysis: 7, wireless: 2, defense: 6 },
  },
  {
    id: 'echidna-mod-2',
    companionId: 'echidnagotchi',
    slot: 'module',
    name: 'Authorized Nmap XML Parser',
    tier: 2,
    unlockXp: 360,
    summary: 'Safety-lints lab inventory commands and summarizes open service banners.',
    statBonuses: { analysis: 15, wireless: 6, defense: 13 },
  },
  {
    id: 'echidna-mod-3',
    companionId: 'echidnagotchi',
    slot: 'module',
    name: 'Aether OWASP Remediation Matrix',
    tier: 3,
    unlockXp: 1400,
    summary: 'Synthesizes verified CSP, API auth, and hardened server config patches on the fly.',
    statBonuses: { analysis: 24, wireless: 10, defense: 24 },
  },

  // Wombatgotchi gear (Hardware, Firmware & DFIR Forensics)
  {
    id: 'wombat-head-1',
    companionId: 'wombatgotchi',
    slot: 'head',
    name: 'Bench Loupe Headlamp',
    tier: 1,
    unlockXp: 0,
    summary: 'Emerald-lit magnifying loupe for inspecting PCB traces and UART silkscreens.',
    statBonuses: { analysis: 7, wireless: 3, defense: 6 },
  },
  {
    id: 'wombat-head-1b',
    companionId: 'wombatgotchi',
    slot: 'head',
    name: 'Logic-Analyzer Magnifiers',
    tier: 1,
    unlockXp: 80,
    summary: 'Dual-lens forensic visor highlighting ELF magic bytes and entropy spikes.',
    statBonuses: { analysis: 10, wireless: 4, defense: 10 },
  },
  {
    id: 'wombat-head-2',
    companionId: 'wombatgotchi',
    slot: 'head',
    name: 'Obsidian DFIR Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'Forensic timeline HUD overlaying SHA-256 hashes and capture timestamps.',
    statBonuses: { analysis: 16, wireless: 8, defense: 16 },
  },
  {
    id: 'wombat-head-3',
    companionId: 'wombatgotchi',
    slot: 'head',
    name: 'Bedrock X-Ray Logic Helm',
    tier: 3,
    unlockXp: 950,
    summary: 'Heavy cyber-forensics helmet mapping JTAG pinouts, firmware tables, and IR logs.',
    statBonuses: { analysis: 26, wireless: 12, defense: 24 },
  },
  {
    id: 'wombat-rig-1',
    companionId: 'wombatgotchi',
    slot: 'rig',
    name: 'Canvas Bench Toolbelt',
    tier: 1,
    unlockXp: 0,
    summary: 'Heavy-duty utility belt holding UART jumpers, write-blockers, and hex charts.',
    statBonuses: { analysis: 6, wireless: 3, defense: 8 },
  },
  {
    id: 'wombat-rig-1b',
    companionId: 'wombatgotchi',
    slot: 'rig',
    name: 'Write-Blocker Chest Pack',
    tier: 1,
    unlockXp: 110,
    summary: 'Preserves forensic chain-of-custody with read-only USB/SD capture bridges.',
    statBonuses: { analysis: 9, wireless: 5, defense: 12 },
  },
  {
    id: 'wombat-rig-2',
    companionId: 'wombatgotchi',
    slot: 'rig',
    name: 'Iron-Burrow Plate Chassis',
    tier: 2,
    unlockXp: 520,
    summary: 'Reinforced subterranean titanium plating with integrated logic-probe dock.',
    statBonuses: { analysis: 14, wireless: 8, defense: 20 },
  },
  {
    id: 'wombat-rig-3',
    companionId: 'wombatgotchi',
    slot: 'rig',
    name: 'Monolith Obsidian Bunker-Rig',
    tier: 3,
    unlockXp: 1200,
    summary: 'Unbreakable cyber-forensics exo-frame safeguarding full DFIR evidence vaults.',
    statBonuses: { analysis: 22, wireless: 12, defense: 30 },
  },
  {
    id: 'wombat-mod-1',
    companionId: 'wombatgotchi',
    slot: 'module',
    name: 'UART / Hex Magic-Byte Card',
    tier: 1,
    unlockXp: 0,
    summary: 'Identifies ELF, SquashFS, U-Boot, and compressed firmware signatures offline.',
    statBonuses: { analysis: 7, wireless: 2, defense: 6 },
  },
  {
    id: 'wombat-mod-2',
    companionId: 'wombatgotchi',
    slot: 'module',
    name: 'Forensic Timeline Correlator',
    tier: 2,
    unlockXp: 360,
    summary: 'Aligns PCAP timestamps, host alerts, and artifact hashes into clean IR logs.',
    statBonuses: { analysis: 16, wireless: 6, defense: 14 },
  },
  {
    id: 'wombat-mod-3',
    companionId: 'wombatgotchi',
    slot: 'module',
    name: 'SBOM & Firmware Entropy Core',
    tier: 3,
    unlockXp: 1400,
    summary: 'Solid-state forensics coprocessor auditing binary hashes and embedded strings.',
    statBonuses: { analysis: 25, wireless: 10, defense: 24 },
  },

  // Tassiegotchi gear (Bug Bounty Hunting & Responsible Disclosure)
  {
    id: 'tassie-head-1',
    companionId: 'tassiegotchi',
    slot: 'head',
    name: 'Scope Lens Monocle',
    tier: 1,
    unlockXp: 0,
    summary: 'Amber-teal tactical monocle verifying wildcard program scope boundaries.',
    statBonuses: { analysis: 8, wireless: 2, defense: 6 },
  },
  {
    id: 'tassie-head-2',
    companionId: 'tassiegotchi',
    slot: 'head',
    name: 'CVSS v3.1 Triage Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'Overlays live CWE IDs, privilege scope checks, and duplicate alerts.',
    statBonuses: { analysis: 16, wireless: 6, defense: 14 },
  },
  {
    id: 'tassie-head-3',
    companionId: 'tassiegotchi',
    slot: 'head',
    name: 'Holo-Disclose Crown Crest',
    tier: 3,
    unlockXp: 950,
    summary: 'Apex holographic bounty visor drafting vendor-ready disclosure reports.',
    statBonuses: { analysis: 26, wireless: 10, defense: 24 },
  },
  {
    id: 'tassie-rig-1',
    companionId: 'tassiegotchi',
    slot: 'rig',
    name: 'Scout Evidence Satchel',
    tier: 1,
    unlockXp: 0,
    summary: 'Organizes redacted HTTP request/response pairs and scope manifests.',
    statBonuses: { analysis: 6, wireless: 2, defense: 7 },
  },
  {
    id: 'tassie-rig-2',
    companionId: 'tassiegotchi',
    slot: 'rig',
    name: 'Armored Collector Harness',
    tier: 2,
    unlockXp: 520,
    summary: 'Titanium hunter rig tracking HackerOne, Bugcrowd, and Intigriti triage states.',
    statBonuses: { analysis: 14, wireless: 6, defense: 16 },
  },
  {
    id: 'tassie-rig-3',
    companionId: 'tassiegotchi',
    slot: 'rig',
    name: 'Titan Bounty Vault Exo-Rig',
    tier: 3,
    unlockXp: 1200,
    summary: 'Full-plate Tasmanian Kaiju armor protecting collected disclosures and keys.',
    statBonuses: { analysis: 24, wireless: 10, defense: 26 },
  },
  {
    id: 'tassie-mod-1',
    companionId: 'tassiegotchi',
    slot: 'module',
    name: 'Safe-Harbor Ledger Chip',
    tier: 1,
    unlockXp: 0,
    summary: 'Caches Disclose.io safe-harbor policies and CWE mappings locally.',
    statBonuses: { analysis: 7, wireless: 2, defense: 6 },
  },
  {
    id: 'tassie-mod-2',
    companionId: 'tassiegotchi',
    slot: 'module',
    name: 'OWASP Verification Co-Pilot',
    tier: 2,
    unlockXp: 360,
    summary: 'Accelerates 6-phase manual checklists and autonomous triage workflows.',
    statBonuses: { analysis: 16, wireless: 5, defense: 14 },
  },
  {
    id: 'tassie-mod-3',
    companionId: 'tassiegotchi',
    slot: 'module',
    name: 'Hall-of-Fame Report Synthesizer',
    tier: 3,
    unlockXp: 1400,
    summary: 'Flagship bounty core outputting exact CVSS scores and patch remediation.',
    statBonuses: { analysis: 26, wireless: 8, defense: 24 },
  },
  // CassoGotchi gear (Network Engineering, Subnets, VLAN & BGP Pentest)
  {
    id: 'casso-head-1',
    companionId: 'cassogotchi',
    slot: 'head',
    name: 'Subnet Reticle Monocle',
    tier: 1,
    unlockXp: 0,
    summary: 'Amber-blue optical eyepiece for inspecting subnet CIDR allocations.',
    statBonuses: { analysis: 8, wireless: 4, defense: 6 },
  },
  {
    id: 'casso-head-2',
    companionId: 'cassogotchi',
    slot: 'head',
    name: 'BGP Path Routing Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'AR visor mapping AS paths and gateway route tables live.',
    statBonuses: { analysis: 16, wireless: 8, defense: 14 },
  },
  {
    id: 'casso-head-3',
    companionId: 'cassogotchi',
    slot: 'head',
    name: 'Citadel Core Neural Crown',
    tier: 3,
    unlockXp: 950,
    summary: 'Zero-latency neural network visor governing enterprise infrastructure security.',
    statBonuses: { analysis: 26, wireless: 14, defense: 24 },
  },
  {
    id: 'casso-rig-1',
    companionId: 'cassogotchi',
    slot: 'rig',
    name: 'Field Ethernet Bandolier',
    tier: 1,
    unlockXp: 0,
    summary: 'Modular chest rig holding console cables and patch adapters.',
    statBonuses: { analysis: 6, wireless: 6, defense: 8 },
  },
  {
    id: 'casso-rig-2',
    companionId: 'cassogotchi',
    slot: 'rig',
    name: 'VLAN Trunking Exo-Harness',
    tier: 2,
    unlockXp: 520,
    summary: 'Titanium backbone rig engineered for heavy packet analysis and ACL linting.',
    statBonuses: { analysis: 14, wireless: 12, defense: 18 },
  },
  {
    id: 'casso-rig-3',
    companionId: 'cassogotchi',
    slot: 'rig',
    name: 'BGP Singularity Armor',
    tier: 3,
    unlockXp: 1200,
    summary: 'Unbreakable titanium-cobalt armor plate built for sovereign network architectures.',
    statBonuses: { analysis: 24, wireless: 20, defense: 28 },
  },
  {
    id: 'casso-mod-1',
    companionId: 'cassogotchi',
    slot: 'module',
    name: 'CIDR & Subnet Reference Chip',
    tier: 1,
    unlockXp: 0,
    summary: 'Caches subnet mask calculators and RFC 1918 addressing rules locally.',
    statBonuses: { analysis: 7, wireless: 4, defense: 6 },
  },
  {
    id: 'casso-mod-2',
    companionId: 'cassogotchi',
    slot: 'module',
    name: 'Gateway ACL Auditor Co-Processor',
    tier: 2,
    unlockXp: 360,
    summary: 'Accelerates firewall rule verification and port forwarding security audits.',
    statBonuses: { analysis: 16, wireless: 10, defense: 16 },
  },
  {
    id: 'casso-mod-3',
    companionId: 'cassogotchi',
    slot: 'module',
    name: 'Autonomous ASN Recon Core',
    tier: 3,
    unlockXp: 1400,
    summary: 'Flagship networking core mapping global BGP peering and zero-trust policy.',
    statBonuses: { analysis: 26, wireless: 16, defense: 26 },
  },
  // Netgotchi gear (Network Engineering, VLAN & BGP Pentest)
  {
    id: 'net-head-1',
    companionId: 'netgotchi',
    slot: 'head',
    name: 'Subnet Reticle Monocle',
    tier: 1,
    unlockXp: 0,
    summary: 'Amber-blue optical eyepiece for inspecting subnet CIDR allocations.',
    statBonuses: { analysis: 8, wireless: 4, defense: 6 },
  },
  {
    id: 'net-head-2',
    companionId: 'netgotchi',
    slot: 'head',
    name: 'BGP Path Routing Visor',
    tier: 2,
    unlockXp: 220,
    summary: 'AR visor mapping AS paths and gateway route tables live.',
    statBonuses: { analysis: 16, wireless: 8, defense: 14 },
  },
  {
    id: 'net-head-3',
    companionId: 'netgotchi',
    slot: 'head',
    name: 'Citadel Core Neural Crown',
    tier: 3,
    unlockXp: 950,
    summary: 'Zero-latency neural network visor governing enterprise infrastructure security.',
    statBonuses: { analysis: 26, wireless: 14, defense: 24 },
  },
  {
    id: 'net-rig-1',
    companionId: 'netgotchi',
    slot: 'rig',
    name: 'Field Ethernet Bandolier',
    tier: 1,
    unlockXp: 0,
    summary: 'Modular chest rig holding console cables and patch adapters.',
    statBonuses: { analysis: 6, wireless: 6, defense: 8 },
  },
  {
    id: 'net-rig-2',
    companionId: 'netgotchi',
    slot: 'rig',
    name: 'VLAN Trunking Exo-Harness',
    tier: 2,
    unlockXp: 520,
    summary: 'Titanium backbone rig engineered for heavy packet analysis and ACL linting.',
    statBonuses: { analysis: 14, wireless: 12, defense: 18 },
  },
  {
    id: 'net-rig-3',
    companionId: 'netgotchi',
    slot: 'rig',
    name: 'BGP Singularity Armor',
    tier: 3,
    unlockXp: 1200,
    summary: 'Unbreakable titanium-cobalt armor plate built for sovereign network architectures.',
    statBonuses: { analysis: 24, wireless: 20, defense: 28 },
  },
  {
    id: 'net-mod-1',
    companionId: 'netgotchi',
    slot: 'module',
    name: 'CIDR & Subnet Reference Chip',
    tier: 1,
    unlockXp: 0,
    summary: 'Caches subnet mask calculators and RFC 1918 addressing rules locally.',
    statBonuses: { analysis: 7, wireless: 4, defense: 6 },
  },
  {
    id: 'net-mod-2',
    companionId: 'netgotchi',
    slot: 'module',
    name: 'Gateway ACL Auditor Co-Processor',
    tier: 2,
    unlockXp: 360,
    summary: 'Accelerates firewall rule verification and port forwarding security audits.',
    statBonuses: { analysis: 16, wireless: 10, defense: 16 },
  },
  {
    id: 'net-mod-3',
    companionId: 'netgotchi',
    slot: 'module',
    name: 'Autonomous ASN Recon Core',
    tier: 3,
    unlockXp: 1400,
    summary: 'Flagship networking core mapping global BGP peering and zero-trust policy.',
    statBonuses: { analysis: 26, wireless: 16, defense: 26 },
  },
];

export const INITIAL_EQUIPPED_GEAR: Record<CompanionId, Record<GearSlot, string>> = {
  platygotchi: { head: 'platy-head-1', rig: 'platy-rig-1', module: 'platy-mod-1' },
  koalagotchi: { head: 'koala-head-1', rig: 'koala-rig-1', module: 'koala-mod-1' },
  gatorgotchi: { head: 'gator-head-1', rig: 'gator-rig-1', module: 'gator-mod-1' },
  dingogotchi: { head: 'dingo-head-1', rig: 'dingo-rig-1', module: 'dingo-mod-1' },
  echidnagotchi: { head: 'echidna-head-1', rig: 'echidna-rig-1', module: 'echidna-mod-1' },
  wombatgotchi: { head: 'wombat-head-1', rig: 'wombat-rig-1', module: 'wombat-mod-1' },
  tassiegotchi: { head: 'tassie-head-1', rig: 'tassie-rig-1', module: 'tassie-mod-1' },
  cassogotchi: { head: 'casso-head-1', rig: 'casso-rig-1', module: 'casso-mod-1' },
  netgotchi: { head: 'net-head-1', rig: 'net-rig-1', module: 'net-mod-1' },
};

// ZERO-SIMULATION GUARANTEE: Captures start empty until real packets are captured or imported by the user.
export const INITIAL_CAPTURES: CaptureRecord[] = [];

export const GATT_SERVICES: GattServiceItem[] = [
  {
    uuid: '0x180F',
    name: 'Battery Service',
    category: 'Telemetry',
    description: 'Exposes the remaining charge percentage of a paired BLE peripheral.',
    characteristics: [
      {
        uuid: '0x2A19',
        name: 'Battery Level',
        properties: ['Read', 'Notify'],
        sampleHex: '54',
        unit: '%',
        description: 'Single unsigned byte (0–100) representing percentage remaining.',
      },
    ],
  },
  {
    uuid: '0x180A',
    name: 'Device Information',
    category: 'Device Info',
    description: 'Provides manufacturer name, model number, and firmware revision strings.',
    characteristics: [
      {
        uuid: '0x2A29',
        name: 'Manufacturer Name',
        properties: ['Read'],
        sampleHex: '4B 6F 61 6C 61 4C 61 62 73',
        description: 'UTF-8 string identifying the hardware manufacturer.',
      },
      {
        uuid: '0x2A26',
        name: 'Firmware Revision',
        properties: ['Read'],
        sampleHex: '32 2E 34 2E 31',
        description: 'UTF-8 firmware version string for patch auditing.',
      },
    ],
  },
  {
    uuid: '0x184E',
    name: 'Audio Stream Control (LE Audio)',
    category: 'Audio',
    description: 'Standard Bluetooth LE Audio control profile used by modern earbuds and head units.',
    characteristics: [
      {
        uuid: '0x2BC4',
        name: 'Sink ASE State',
        properties: ['Read', 'Notify'],
        sampleHex: '01 04 30 00',
        description: 'Audio Stream Endpoint metadata including codec config and state.',
      },
      {
        uuid: '0x2B7D',
        name: 'Volume Control State',
        properties: ['Read', 'Notify'],
        sampleHex: '9A 00 03',
        description: 'Current volume setting (0–255), mute flag, and change counter.',
      },
    ],
  },
  {
    uuid: '0x180D',
    name: 'Heart Rate Service',
    category: 'Health',
    description: 'Standard wearable telemetry profile for heart rate and sensor contact flags.',
    characteristics: [
      {
        uuid: '0x2A37',
        name: 'Heart Rate Measurement',
        properties: ['Notify'],
        sampleHex: '06 48',
        unit: 'bpm',
        description: 'Flags byte followed by 8-bit or 16-bit beats-per-minute value.',
      },
    ],
  },
];

export const INITIAL_DEFENSE_CHECKLIST: DefenseChecklistItem[] = [
  {
    id: 'chk-wpa3',
    title: 'Require WPA3-SAE & Protected Management Frames on Home Wi-Fi',
    category: 'Wi-Fi',
    riskSummary: 'Older WPA2 networks without 802.11w PMF are susceptible to management frame disruption.',
    mitigationSteps: [
      'Open your router admin dashboard and switch security mode to WPA3-Personal (or WPA2/WPA3 Transition with PMF enabled).',
      'Disable WPS (Wi-Fi Protected Setup) PIN authentication.',
    ],
    completed: true,
  },
  {
    id: 'chk-ble-tracker',
    title: 'Enable Unwanted Bluetooth Tracker Alerts on Mobile Devices',
    category: 'Bluetooth',
    riskSummary: 'Unknown BLE tags traveling with you can disclose physical movement if alerts are disabled.',
    mitigationSteps: [
      'On Android: Settings -> Safety & emergency -> Unknown tracker alerts -> Turn on.',
      'On iOS: Settings -> Privacy & Security -> Location Services -> Find My & Tracking Notifications enabled.',
    ],
    completed: false,
  },
  {
    id: 'chk-doh',
    title: 'Enable Encrypted DNS (DNS-over-HTTPS) on Workstation',
    category: 'Privacy',
    riskSummary: 'Plaintext UDP/53 DNS queries expose browsing hostnames on shared Wi-Fi networks.',
    mitigationSteps: [
      'In Windows Settings -> Network & Internet -> DNS server assignment -> choose Encrypted preferred (DoH).',
      'Verify your browser Secure DNS setting is active.',
    ],
    completed: false,
  },
  {
    id: 'chk-mac-rand',
    title: 'Turn On Random Hardware Addresses for Public Wi-Fi',
    category: 'Wi-Fi',
    riskSummary: 'Static Wi-Fi MAC addresses allow passive probe tracking across cafes and airports.',
    mitigationSteps: [
      'Windows Settings -> Network & Internet -> Wi-Fi -> Random hardware addresses -> Change daily.',
    ],
    completed: true,
  },
  {
    id: 'chk-fw',
    title: 'Verify Host Firewall Profiles (Domain, Private, Public)',
    category: 'Endpoint',
    riskSummary: 'Disabled host firewall profiles expose local services when joining untrusted networks.',
    mitigationSteps: [
      'Run Get-NetFirewallProfile in PowerShell and confirm Enabled is True for all three profiles.',
    ],
    completed: false,
  },
  {
    id: 'chk-usb',
    title: 'Disable USB AutoPlay & Verify Portable Media Hygiene',
    category: 'Endpoint',
    riskSummary: 'Automatic media execution increases risk when moving portable drives between machines.',
    mitigationSteps: [
      'Windows Settings -> Bluetooth & devices -> AutoPlay -> set Removable drive to Take no action.',
    ],
    completed: false,
  },
];

// ZERO-SIMULATION GUARANTEE: Defense events start empty until real detections or audits are recorded.
export const INITIAL_DEFENSE_EVENTS: DefenseEvent[] = [];

export const DEFENSIVE_SCRIPT_TEMPLATES: DefensiveTemplate[] = [
  {
    id: 'tpl-firewall',
    title: 'Audit Windows Defender Firewall Profiles',
    category: 'Firewall',
    shell: 'PowerShell',
    keywords: ['firewall', 'defender', 'profile', 'windows', 'shield', 'block'],
    summary: 'Read-only PowerShell command to inspect whether Domain, Private, and Public firewall profiles are active.',
    code: `# Check status of all Windows Firewall profiles (read-only)
Get-NetFirewallProfile |
  Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction |
  Format-Table -AutoSize`,
    explanationSteps: [
      'Get-NetFirewallProfile retrieves configuration for Domain, Private, and Public network zones.',
      'Select-Object displays whether each profile is enabled and confirms inbound traffic defaults to Block.',
      'Format-Table prints a clean aligned summary without modifying any system settings.',
    ],
  },
  {
    id: 'tpl-wifi-info',
    title: 'Inspect Local Wi-Fi Adapter & Security Mode',
    category: 'Wi-Fi Diagnostics',
    shell: 'PowerShell',
    keywords: ['wifi', 'wi-fi', 'wlan', 'adapter', 'wpa3', 'signal', 'ssid', 'wireless'],
    summary: 'Displays your current Wi-Fi authentication type (WPA2/WPA3), cipher, radio type, and signal quality.',
    code: `# Inspect active wireless interface authentication & encryption
netsh wlan show interfaces

# List saved Wi-Fi profiles on your own PC to remove stale open networks
netsh wlan show profiles`,
    explanationSteps: [
      'netsh wlan show interfaces confirms whether your active Wi-Fi connection uses WPA3-Personal and GCMP/CCMP encryption.',
      'netsh wlan show profiles lets you audit old public Wi-Fi profiles you may want to forget.',
    ],
  },
  {
    id: 'tpl-wireshark-dns',
    title: 'Wireshark Display Filter for DNS & TLS Diagnostics',
    category: 'Packet Filtering',
    shell: 'Wireshark',
    keywords: ['wireshark', 'pcap', 'filter', 'dns', 'tls', 'packet', 'capture', 'handshake'],
    summary: 'Safe Wireshark display filters for troubleshooting DNS lookups and verifying TLS 1.3 negotiation.',
    code: `# Show DNS queries and responses excluding mDNS chatter
dns && !(udp.port == 5353)

# Inspect TLS 1.3 handshake records for certificate troubleshooting
tls.handshake.version == 0x0304 || tls.handshake.extensions.supported_version == 0x0304`,
    explanationSteps: [
      'The first display filter isolates standard DNS traffic while filtering out noisy local multicast DNS.',
      'The second filter highlights TLS 1.3 handshake frames so you can verify modern encryption on your services.',
    ],
  },
  {
    id: 'tpl-open-ports',
    title: 'Audit Local Listening TCP Ports on Your PC',
    category: 'Port Audit',
    shell: 'PowerShell',
    keywords: ['port', 'ports', 'listening', 'tcp', 'socket', 'netstat', 'audit', 'process'],
    summary: 'Lists local TCP listening ports mapped to their owning process names for endpoint hardening.',
    code: `# List local listening TCP ports and their owning processes
Get-NetTCPConnection -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess,
    @{Name="ProcessName";Expression={(Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName}} |
  Sort-Object LocalPort |
  Format-Table -AutoSize`,
    explanationSteps: [
      'Get-NetTCPConnection -State Listen finds services actively listening on your local machine.',
      'The calculated ProcessName column maps each numeric PID to the readable application name.',
      'Review unfamiliar listening ports and close unused local services.',
    ],
  },
  {
    id: 'tpl-ble-privacy',
    title: 'Bluetooth & Privacy Hygiene Check (Linux / macOS)',
    category: 'Privacy',
    shell: 'Bash',
    keywords: ['bluetooth', 'ble', 'gatt', 'tracker', 'privacy', 'bash', 'linux', 'mac', 'audio'],
    summary: 'Checks local Bluetooth controller discoverability and paired device trust status on your own machine.',
    code: `#!/usr/bin/env bash
# Read-only check of local Bluetooth adapter discoverability and paired devices
if command -v bluetoothctl >/dev/null 2>&1; then
  bluetoothctl show | grep -E "Name|Powered|Discoverable|Pairable"
  echo "--- Paired Devices ---"
  bluetoothctl devices Paired
else
  echo "bluetoothctl not installed; check system Bluetooth settings directly."
fi`,
    explanationSteps: [
      'Confirms whether your adapter is currently Discoverable or Pairable (both should normally be no).',
      'Lists currently paired devices so you can remove old headphones, speakers, or rental car head units.',
    ],
  },
];
