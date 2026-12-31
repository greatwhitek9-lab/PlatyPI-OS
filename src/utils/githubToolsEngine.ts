/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CompanionId } from '../data/seedData.ts';
import type { HardwareCategoryId, SavedHardwareInventoryState } from './hardwareInventoryEngine.ts';
import { getOwnedItemsList } from './hardwareInventoryEngine.ts';

export type GithubToolCategory =
  | 'wifi'
  | 'ble'
  | 'sdr'
  | 'recon'
  | 'web-appsec'
  | 'forensics'
  | 'defense'
  | 'automation';

export type AgentToolMasteryStage = 'undiscovered' | 'discovered' | 'mastered' | 'implemented';

export interface GithubSecurityToolRepo {
  id: string;
  fullName: string; // e.g. 'projectdiscovery/nuclei'
  name: string;
  owner: string;
  category: GithubToolCategory;
  description: string;
  stars: number;
  language: string;
  license: string;
  topics: string[];
  url: string;
  installCommand: string;
  runTemplate: string;
  requiredHardwareCategories: HardwareCategoryId[];
  bestGotchis: CompanionId[];
  whyBetterForJob: string;
  readmeHighlights: string[];
  source: 'curated' | 'github-live';
}

export interface GithubToolMasteryRecord {
  repoId: string;
  fullName: string;
  stage: AgentToolMasteryStage;
  masteryScore: number; // 0-100
  leadGotchi: CompanionId;
  implementedCommand: string;
  notes: string;
  updatedAt: string;
}

export interface GithubToolsWorkspaceState {
  masteryByRepoId: Record<string, GithubToolMasteryRecord>;
  pinnedRepoIds: string[];
  lastSearchQuery: string;
}

export const PLATYPI_GITHUB_MASTERY_STORAGE_KEY = 'platypi_github_tool_mastery_v1';
export const PLATYPI_GITHUB_MASTERY_CHANGED_EVENT = 'platypi:github-mastery-changed';

export const GITHUB_TOOL_CATEGORIES: Array<{ id: 'all' | GithubToolCategory; label: string }> = [
  { id: 'all', label: 'All Repos' },
  { id: 'wifi', label: 'Wi-Fi & 802.11' },
  { id: 'ble', label: 'BLE & Bluetooth' },
  { id: 'sdr', label: 'SDR & Sub-GHz' },
  { id: 'recon', label: 'OSINT & Recon' },
  { id: 'web-appsec', label: 'Web & AppSec' },
  { id: 'forensics', label: 'Forensics & Firmware' },
  { id: 'defense', label: 'Blue Team & IDS' },
  { id: 'automation', label: 'Agent Automation' },
];

export const CURATED_GITHUB_TOOL_REPOS: GithubSecurityToolRepo[] = [
  {
    id: 'gh-projectdiscovery-nuclei',
    fullName: 'projectdiscovery/nuclei',
    name: 'nuclei',
    owner: 'projectdiscovery',
    category: 'web-appsec',
    description: 'Fast, customizable vulnerability scanner based on simple YAML templates across HTTP, DNS, TCP, and SSL.',
    stars: 21500,
    language: 'Go',
    license: 'MIT',
    topics: ['security', 'scanner', 'yaml', 'cve', 'appsec', 'templates'],
    url: 'https://github.com/projectdiscovery/nuclei',
    installCommand: 'sudo apt install -y nuclei || go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest',
    runTemplate: 'nuclei -u https://target.example -severity medium,high,critical -silent',
    requiredHardwareCategories: [],
    bestGotchis: ['echidnagotchi', 'tassiegotchi'],
    whyBetterForJob: 'Outperforms legacy Nikto when scanning modern APIs, TLS misconfigurations, and CVE templates with zero false-positive noise.',
    readmeHighlights: [
      'YAML-driven CVE, exposure, and security header template engine',
      'Supports HTTP, DNS, SSL, Headless, and Network protocol probes',
      'Ideal for automated bug bounty verification & continuous posture checks',
    ],
    source: 'curated',
  },
  {
    id: 'gh-projectdiscovery-subfinder',
    fullName: 'projectdiscovery/subfinder',
    name: 'subfinder',
    owner: 'projectdiscovery',
    category: 'recon',
    description: 'Passive subdomain discovery tool that enumerates valid subdomains for websites using passive online sources.',
    stars: 11200,
    language: 'Go',
    license: 'MIT',
    topics: ['osint', 'subdomains', 'recon', 'passive', 'dns'],
    url: 'https://github.com/projectdiscovery/subfinder',
    installCommand: 'sudo apt install -y subfinder || go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest',
    runTemplate: 'subfinder -d example.org -silent',
    requiredHardwareCategories: [],
    bestGotchis: ['dingogotchi', 'tassiegotchi'],
    whyBetterForJob: 'Far faster and lighter on Raspberry Pi 5 than heavy Amass graph runs for rapid passive subdomain enumeration.',
    readmeHighlights: [
      'Pure passive OSINT discovery using Certificate Transparency & public feeds',
      'JSONL pipeline ready for httpx and nuclei workflows',
      'Low CPU/RAM footprint tailored for field SBC rigs',
    ],
    source: 'curated',
  },
  {
    id: 'gh-bettercap-bettercap',
    fullName: 'bettercap/bettercap',
    name: 'bettercap',
    owner: 'bettercap',
    category: 'ble',
    description: 'Swiss Army knife for Wi-Fi networks, Bluetooth Low Energy devices, wireless HID hijacking, and Ethernet reconnaissance.',
    stars: 17400,
    language: 'Go',
    license: 'GPL-3.0',
    topics: ['ble', 'bluetooth', 'wifi', 'sniffing', 'mitm', 'recon'],
    url: 'https://github.com/bettercap/bettercap',
    installCommand: 'sudo apt install -y bettercap',
    runTemplate: 'sudo bettercap -eval "ble.recon on; events.stream on"',
    requiredHardwareCategories: ['ble', 'wifi'],
    bestGotchis: ['koalagotchi', 'platygotchi'],
    whyBetterForJob: 'Replaces fragmented hcitool + gatttool commands with live interactive BLE GATT enumeration and dual Wi-Fi recon.',
    readmeHighlights: [
      'Real-time BLE peripheral, manufacturer ID, and GATT service enumeration',
      'Scriptable .cap caplets for repeatable authorized field audits',
      'Modular Web UI and event-stream API compatibility',
    ],
    source: 'curated',
  },
  {
    id: 'gh-zerbea-hcxdumptool',
    fullName: 'ZerBea/hcxdumptool',
    name: 'hcxdumptool',
    owner: 'ZerBea',
    category: 'wifi',
    description: 'Small tool to capture packets from wlan devices for authorized WPA2/WPA3 PMKID and EAPOL handshake analysis.',
    stars: 5200,
    language: 'C',
    license: 'MIT',
    topics: ['wifi', 'pmkid', 'handshake', '80211', 'pcapng', 'wardriving'],
    url: 'https://github.com/ZerBea/hcxdumptool',
    installCommand: 'sudo apt install -y hcxdumptool hcxtools',
    runTemplate: 'sudo hcxdumptool -i wlan1 -w capture.pcapng --enable_status=15',
    requiredHardwareCategories: ['wifi'],
    bestGotchis: ['platygotchi'],
    whyBetterForJob: 'Superior to airodump-ng for modern PMKID + M1/M2 handshake capture with strict pcapng output for Hashcat 22000.',
    readmeHighlights: [
      'Native pcapng capture compatible with Wireshark & hcxpcapngtool',
      'Supports modern 802.11ax/ac adapters (RTL8812AU, MT7612U, AR9271)',
      'Minimal overhead for headless Raspberry Pi 5 wardriving',
    ],
    source: 'curated',
  },
  {
    id: 'gh-kismetwireless-kismet',
    fullName: 'kismetwireless/kismet',
    name: 'kismet',
    owner: 'kismetwireless',
    category: 'wifi',
    description: 'Wireless network and device detector, sniffer, wardriving tool, and WIDS (wireless intrusion detection) framework.',
    stars: 4100,
    language: 'C++',
    license: 'GPL-2.0',
    topics: ['wifi', 'sdr', 'bluetooth', 'wardriving', 'wids', 'gps'],
    url: 'https://github.com/kismetwireless/kismet',
    installCommand: 'sudo apt install -y kismet',
    runTemplate: 'kismet --no-ncurses -c wlan1 --daemonize',
    requiredHardwareCategories: ['wifi', 'ble', 'gps'],
    bestGotchis: ['platygotchi', 'gatorgotchi'],
    whyBetterForJob: 'Unifies Wi-Fi, Bluetooth, RTL-433 SDR, and u-blox GPS logging into a single persistent SQLite / WiGLE telemetry engine.',
    readmeHighlights: [
      'Multi-radio sensor fusion across Wi-Fi, BT/BLE, and RTL-SDR',
      'Built-in WIDS deauth/rogue-AP alerting & REST API',
      'Exports WiGLE CSV, KismetDB, and PCAPNG logs natively',
    ],
    source: 'curated',
  },
  {
    id: 'gh-merbanan-rtl433',
    fullName: 'merbanan/rtl_433',
    name: 'rtl_433',
    owner: 'merbanan',
    category: 'sdr',
    description: 'Program to decode radio transmissions from devices on the ISM bands (315, 433.92, 868, 915 MHz) using RTL-SDR or HackRF.',
    stars: 6300,
    language: 'C',
    license: 'GPL-2.0',
    topics: ['sdr', 'rtlsdr', 'subghz', '433mhz', '915mhz', 'iot'],
    url: 'https://github.com/merbanan/rtl_433',
    installCommand: 'sudo apt install -y rtl-433',
    runTemplate: 'rtl_433 -f 433.92M -F json',
    requiredHardwareCategories: ['sdr'],
    bestGotchis: ['platygotchi', 'koalagotchi'],
    whyBetterForJob: 'Includes 260+ ready-made ISM protocol decoders out of the box—saving hours of manual IQ demodulation in GQRX.',
    readmeHighlights: [
      'Supports RTL-SDR V3/V4 and SoapySDR / HackRF hardware',
      'Structured JSON telemetry stream for PlatyPi Radar Skymap',
      'Decodes weather stations, TPMS, and industrial ISM telemetry',
    ],
    source: 'curated',
  },
  {
    id: 'gh-greatscottgadgets-ubertooth',
    fullName: 'greatscottgadgets/ubertooth',
    name: 'ubertooth',
    owner: 'greatscottgadgets',
    category: 'ble',
    description: 'Host tools, libbtbb baseband utilities, and firmware for the Ubertooth One open-source 2.4 GHz Bluetooth test platform.',
    stars: 2600,
    language: 'C',
    license: 'GPL-2.0',
    topics: ['ble', 'bluetooth', 'ubertooth', 'sniffing', '24ghz', 'rf'],
    url: 'https://github.com/greatscottgadgets/ubertooth',
    installCommand: 'sudo apt install -y ubertooth libbtbb1',
    runTemplate: 'ubertooth-btle -f -c ble_capture.pcap',
    requiredHardwareCategories: ['ble'],
    bestGotchis: ['koalagotchi'],
    whyBetterForJob: 'Essential when standard HCI USB dongles cannot observe raw advertising channel hops or follow BLE connection establishment.',
    readmeHighlights: [
      'Promiscuous BLE Ch 37/38/39 frame capture & connection following',
      'Classic Bluetooth LAP/UAP survey via ubertooth-rx',
      '2.4 GHz spectrum analyzer (ubertooth-specan)',
    ],
    source: 'curated',
  },
  {
    id: 'gh-meshtastic-cli',
    fullName: 'meshtastic/python',
    name: 'meshtastic-python',
    owner: 'meshtastic',
    category: 'sdr',
    description: 'Official Python CLI and API for configuring, monitoring, and exchanging telemetry with Meshtastic LoRa nodes (Heltec T114 / T-Echo).',
    stars: 1200,
    language: 'Python',
    license: 'GPL-3.0',
    topics: ['meshtastic', 'lora', 'heltec', 'mesh', 'nrf52840', 'radio'],
    url: 'https://github.com/meshtastic/python',
    installCommand: 'pipx install meshtastic || pip3 install --upgrade meshtastic',
    runTemplate: 'meshtastic --info',
    requiredHardwareCategories: ['sdr'],
    bestGotchis: ['platygotchi', 'wombatgotchi'],
    whyBetterForJob: 'Automates node channel keys, GPS position telemetry, and serial bridge diagnostics directly from Kali CLI.',
    readmeHighlights: [
      'Supports Heltec T114 v2, T-Echo, and ESP32 LoRa nodes over USB/BLE',
      'Scriptable mesh packet inspection and channel export',
      'Ideal companion to the T114 UF2 WebFlasher',
    ],
    source: 'curated',
  },
  {
    id: 'gh-ffuf-ffuf',
    fullName: 'ffuf/ffuf',
    name: 'ffuf',
    owner: 'ffuf',
    category: 'web-appsec',
    description: 'Fast web fuzzer written in Go for directory discovery, vhost enumeration, and API parameter fuzzing.',
    stars: 13200,
    language: 'Go',
    license: 'MIT',
    topics: ['fuzzing', 'web', 'api', 'appsec', 'bugbounty'],
    url: 'https://github.com/ffuf/ffuf',
    installCommand: 'sudo apt install -y ffuf',
    runTemplate: 'ffuf -u https://target.local/FUZZ -w /usr/share/wordlists/dirb/common.txt -mc 200,301,403',
    requiredHardwareCategories: [],
    bestGotchis: ['tassiegotchi', 'echidnagotchi'],
    whyBetterForJob: 'Significantly faster and more flexible with multi-wordlists, rate limiting, and JSON filtering than DirBuster or Gobuster.',
    readmeHighlights: [
      'Multi-position FUZZ keyword placement across URL, headers, and POST JSON',
      'Smart auto-calibration filtering (-ac) eliminates wildcard noise',
      'Pairs cleanly with Tassie Bounty-Hunter triage workflows',
    ],
    source: 'curated',
  },
  {
    id: 'gh-projectdiscovery-httpx',
    fullName: 'projectdiscovery/httpx',
    name: 'httpx',
    owner: 'projectdiscovery',
    category: 'recon',
    description: 'Fast and multi-purpose HTTP toolkit that runs multiple probers using retryablehttp library.',
    stars: 8400,
    language: 'Go',
    license: 'MIT',
    topics: ['http', 'recon', 'tls', 'fingerprinting', 'bugbounty'],
    url: 'https://github.com/projectdiscovery/httpx',
    installCommand: 'go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest',
    runTemplate: 'echo "example.org" | httpx -title -status-code -tech-detect -silent',
    requiredHardwareCategories: [],
    bestGotchis: ['dingogotchi', 'echidnagotchi'],
    whyBetterForJob: 'Validates live web surfaces, TLS certs, and tech stacks across hundreds of hosts in seconds without browser bloat.',
    readmeHighlights: [
      'Live title, status code, ASN, CDN, and Wappalyzer tech detection',
      'TLS probe extracts SANs and expiring certs for OSINT recon',
      'Reads directly from stdin pipelines (subfinder | httpx)',
    ],
    source: 'curated',
  },
  {
    id: 'gh-refirmlabs-binwalk',
    fullName: 'ReFirmLabs/binwalk',
    name: 'binwalk',
    owner: 'ReFirmLabs',
    category: 'forensics',
    description: 'Fast, easy-to-use tool for analyzing, reverse engineering, and extracting firmware images.',
    stars: 11800,
    language: 'Rust',
    license: 'MIT',
    topics: ['firmware', 'reverse-engineering', 'iot', 'squashfs', 'dfir'],
    url: 'https://github.com/ReFirmLabs/binwalk',
    installCommand: 'sudo apt install -y binwalk',
    runTemplate: 'binwalk -e firmware.bin',
    requiredHardwareCategories: ['mcu'],
    bestGotchis: ['wombatgotchi'],
    whyBetterForJob: 'Automatically identifies embedded SquashFS, U-Boot, LZMA, and certificates inside router/MCU firmware dumps.',
    readmeHighlights: [
      'High-speed Rust v3 signature & entropy analysis engine',
      'Extracts embedded root filesystems safely for offline review',
      'Matches Wombatgotchi Magic-Byte & SPI flash dump workflows',
    ],
    source: 'curated',
  },
  {
    id: 'gh-volatility3',
    fullName: 'volatilityfoundation/volatility3',
    name: 'volatility3',
    owner: 'volatilityfoundation',
    category: 'forensics',
    description: 'The volatile memory extraction framework for incident response and malware forensics.',
    stars: 3400,
    language: 'Python',
    license: 'VSL-1.0',
    topics: ['dfir', 'memory', 'forensics', 'incident-response', 'python'],
    url: 'https://github.com/volatilityfoundation/volatility3',
    installCommand: 'sudo apt install -y volatility3 || pip3 install volatility3',
    runTemplate: 'vol -f memory.raw windows.pslist',
    requiredHardwareCategories: [],
    bestGotchis: ['wombatgotchi', 'dingogotchi'],
    whyBetterForJob: 'Modern Python 3 replacement for Volatility 2 with automated symbol table resolution across Windows, Linux, and macOS.',
    readmeHighlights: [
      'Extracts processes, network sockets, loaded DLLs, and injected regions',
      'No manual OS profile guessing needed on modern kernels',
      'Outputs JSON/CSV timelines for Blue Team triage',
    ],
    source: 'curated',
  },
  {
    id: 'gh-oisf-suricata',
    fullName: 'OISF/suricata',
    name: 'suricata',
    owner: 'OISF',
    category: 'defense',
    description: 'High performance Network IDS, IPS and Network Security Monitoring engine.',
    stars: 5000,
    language: 'C',
    license: 'GPL-2.0',
    topics: ['ids', 'ips', 'blue-team', 'soc', 'pcap', 'defense'],
    url: 'https://github.com/OISF/suricata',
    installCommand: 'sudo apt install -y suricata',
    runTemplate: 'sudo suricata -r capture.pcapng -l ./logs',
    requiredHardwareCategories: [],
    bestGotchis: ['gatorgotchi'],
    whyBetterForJob: 'Multi-threaded protocol inspection & EVE JSON logging make it superior to legacy single-threaded Snort setups.',
    readmeHighlights: [
      'Offline PCAP replay mode (-r) plus live AF_PACKET monitoring',
      'TLS JA3/JA4, HTTP, DNS, and SMB anomaly detection',
      'Standardized EVE JSON alerts ready for Defense Lab triage',
    ],
    source: 'curated',
  },
  {
    id: 'gh-cisofy-lynis',
    fullName: 'CISOfy/lynis',
    name: 'lynis',
    owner: 'CISOfy',
    category: 'defense',
    description: 'Security auditing tool for Unix-based systems to perform compliance testing, hardening verification, and vulnerability detection.',
    stars: 13600,
    language: 'Shell',
    license: 'GPL-3.0',
    topics: ['hardening', 'linux', 'audit', 'compliance', 'blue-team'],
    url: 'https://github.com/CISOfy/lynis',
    installCommand: 'sudo apt install -y lynis',
    runTemplate: 'sudo lynis audit system --quick',
    requiredHardwareCategories: ['mcu'],
    bestGotchis: ['gatorgotchi', 'echidnagotchi'],
    whyBetterForJob: 'Agentless shell audit tailored for Raspberry Pi 5, Debian, and Kali field hosts with actionable hardening index scores.',
    readmeHighlights: [
      'Zero external dependencies; runs natively on Raspberry Pi 5',
      'Audits SSHd, kernel sysctls, file permissions, and firewall posture',
      'Generates a weighted Hardening Index and remediation list',
    ],
    source: 'curated',
  },
  {
    id: 'gh-yara-rules-yara',
    fullName: 'VirusTotal/yara',
    name: 'yara',
    owner: 'VirusTotal',
    category: 'forensics',
    description: 'The pattern matching swiss knife for malware researchers and DFIR analysts.',
    stars: 8500,
    language: 'C',
    license: 'BSD-3-Clause',
    topics: ['yara', 'malware', 'forensics', 'signatures', 'dfir'],
    url: 'https://github.com/VirusTotal/yara',
    installCommand: 'sudo apt install -y yara',
    runTemplate: 'yara -r rules.yar ./target_dir',
    requiredHardwareCategories: [],
    bestGotchis: ['wombatgotchi', 'echidnagotchi'],
    whyBetterForJob: 'Deterministic binary & text signature matching far more reliable than ad-hoc grep on firmware or suspicious artifacts.',
    readmeHighlights: [
      'Matches hex byte patterns, regexes, and PE/ELF structural conditions',
      'Fast recursive scanning over extracted firmware trees',
      'Standardized rule syntax shared across Blue Team SOC workflows',
    ],
    source: 'curated',
  },
  {
    id: 'gh-justcallmekoko-esp32marauder',
    fullName: 'justcallmekoko/ESP32Marauder',
    name: 'ESP32Marauder',
    owner: 'justcallmekoko',
    category: 'wifi',
    description: 'Suite of WiFi and Bluetooth analysis tools for ESP32/ESP32-S3 microcontrollers including Flipper companion and PCAP logging.',
    stars: 6800,
    language: 'C++',
    license: 'MIT',
    topics: ['esp32', 'wifi', 'ble', 'wardriving', 'pcap', 'hardware'],
    url: 'https://github.com/justcallmekoko/ESP32Marauder',
    installCommand: 'git clone https://github.com/justcallmekoko/ESP32Marauder.git',
    runTemplate: 'marauder-cli -p /dev/ttyACM0 -c "scanap"',
    requiredHardwareCategories: ['mcu', 'wifi', 'ble'],
    bestGotchis: ['platygotchi', 'koalagotchi'],
    whyBetterForJob: 'Turns an inexpensive ESP32-S3 / Biscuit board into a portable Wi-Fi + BLE packet & AirTag detector.',
    readmeHighlights: [
      'Captures 802.11 probes, beacons, and Pwnagotchi frames to SD PCAP',
      'BLE AirTag / Flipper / spam detection over serial UART',
      'Integrates cleanly with PlatyPi Radar & Hardware Inventory',
    ],
    source: 'curated',
  },
  {
    id: 'gh-evilsocket-pwnagotchi',
    fullName: 'evilsocket/pwnagotchi',
    name: 'pwnagotchi',
    owner: 'evilsocket',
    category: 'automation',
    description: 'A2C-based AI buddy powered by bettercap that learns from its surrounding Wi-Fi environment to maximize auditable captures.',
    stars: 8200,
    language: 'Python',
    license: 'GPL-3.0',
    topics: ['pwnagotchi', 'wifi', 'bettercap', 'raspberry-pi', 'ai'],
    url: 'https://github.com/evilsocket/pwnagotchi',
    installCommand: 'git clone https://github.com/evilsocket/pwnagotchi.git',
    runTemplate: 'pwnagotchi --manual',
    requiredHardwareCategories: ['wifi', 'mcu'],
    bestGotchis: ['platygotchi'],
    whyBetterForJob: 'Automates adaptive Wi-Fi channel hopping strategies on Raspberry Pi hardware better than fixed-interval scanners.',
    readmeHighlights: [
      'Inspiration for Gotchi companion field autonomy & peer bonding',
      'Plugin architecture for GPS, WebUI, and handshake hashing',
      'Runs headless on Pi Zero / Pi 4 / Pi 5 with external Wi-Fi',
    ],
    source: 'curated',
  },
  {
    id: 'gh-sherlock-project-sherlock',
    fullName: 'sherlock-project/sherlock',
    name: 'sherlock',
    owner: 'sherlock-project',
    category: 'recon',
    description: 'Hunt down social media accounts by username across 400+ public social networks for authorized OSINT investigations.',
    stars: 61500,
    language: 'Python',
    license: 'MIT',
    topics: ['osint', 'username', 'recon', 'python', 'investigations'],
    url: 'https://github.com/sherlock-project/sherlock',
    installCommand: 'pipx install sherlock-project || sudo apt install -y sherlock',
    runTemplate: 'sherlock target_handle --print-found',
    requiredHardwareCategories: [],
    bestGotchis: ['dingogotchi'],
    whyBetterForJob: 'Automates cross-platform username correlation in seconds with curated false-positive detection.',
    readmeHighlights: [
      'Checks 400+ sites concurrently using async Python requests',
      'Exports CSV/XLSX dossiers for Akademia OSINT investigations',
      'Zero external API keys required',
    ],
    source: 'curated',
  },
  {
    id: 'gh-trufflesecurity-trufflehog',
    fullName: 'trufflesecurity/trufflehog',
    name: 'trufflehog',
    owner: 'trufflesecurity',
    category: 'web-appsec',
    description: 'Find, verify, and analyze leaked credentials across Git repositories, filesystems, S3 buckets, and Docker images.',
    stars: 17300,
    language: 'Go',
    license: 'AGPL-3.0',
    topics: ['secrets', 'appsec', 'git', 'credentials', 'blue-team'],
    url: 'https://github.com/trufflesecurity/trufflehog',
    installCommand: 'brew install trufflehog || docker run --rm trufflesecurity/trufflehog:latest --help',
    runTemplate: 'trufflehog filesystem ./project --no-verification',
    requiredHardwareCategories: [],
    bestGotchis: ['echidnagotchi', 'tassiegotchi'],
    whyBetterForJob: 'Uses entropy + 700+ credential regex detectors with live verification to avoid noisy regex-only secret scanners.',
    readmeHighlights: [
      'Scans local directories, Git commit history, and container layers',
      'Reduces false positives compared to basic regex grep',
      'Core defensive hygiene tool for Blue Team & AppSec audits',
    ],
    source: 'curated',
  },
  {
    id: 'gh-kimocoder-wifite2',
    fullName: 'kimocoder/wifite2',
    name: 'wifite2',
    owner: 'kimocoder',
    category: 'wifi',
    description: 'Python 3 rewrite of Wifite (v2) wireless auditing framework packaged as `wifite` on Kali Linux, Parrot OS, and Raspberry Pi 5 (run via WSL2 on Windows).',
    stars: 3200,
    language: 'Python',
    license: 'GPL-2.0',
    topics: ['wifi', 'wifite', 'wifite2', 'wireless', 'auditing', 'kali', 'parrot', 'pi5', 'wsl2'],
    url: 'https://github.com/kimocoder/wifite2',
    installCommand: 'sudo apt install -y wifite',
    runTemplate: 'wifite --help',
    requiredHardwareCategories: ['wifi'],
    bestGotchis: ['platygotchi', 'dingogotchi'],
    whyBetterForJob: 'Recommended active Wifite generation for Kali Linux, Parrot OS, Raspberry Pi 5, and Windows WSL2 with modern iw/ip tooling and Python 3 support.',
    readmeHighlights: [
      'Packaged directly as wifite in Kali Linux, Parrot OS, and Debian/Pi OS repos',
      'Supports modern 2.4/5/6 GHz external adapters (e.g. Panda PAU0F AXE3000, Alfa, AR9271)',
      'On Windows 10/11, run inside Kali/Parrot WSL2 with usbipd-win USB passthrough',
    ],
    source: 'curated',
  },
  {
    id: 'gh-derv82-wifite1',
    fullName: 'derv82/wifite',
    name: 'wifite (v1 legacy)',
    owner: 'derv82',
    category: 'wifi',
    description: 'Original Wifite v1 (Python 2, legacy/archived) wireless auditing script referenced for historical lab compatibility on Kali, Parrot, Pi 5, and WSL2.',
    stars: 4100,
    language: 'Python',
    license: 'GPL-2.0',
    topics: ['wifi', 'wifite', 'wifite1', 'legacy', 'wireless', 'auditing', 'kali', 'parrot', 'pi5'],
    url: 'https://github.com/derv82/wifite',
    installCommand: 'git clone https://github.com/derv82/wifite.git',
    runTemplate: 'python2 wifite.py --help',
    requiredHardwareCategories: ['wifi'],
    bestGotchis: ['platygotchi', 'dingogotchi'],
    whyBetterForJob: 'Preserved for legacy courseware reference; prefer Wifite2 (`apt install wifite`) on current Kali, Parrot, Pi 5, and WSL2 systems because Python 2 is EOL.',
    readmeHighlights: [
      'Original Python 2 script (archived; superseded by Wifite2)',
      'Requires legacy Python 2 runtime and wireless tools (ifconfig/iwconfig)',
      'Documented for comparison alongside Wifite2 and Wifite3 in authorized labs',
    ],
    source: 'curated',
  },
  {
    id: 'gh-derv82-wifit3',
    fullName: 'derv82/wifit3',
    name: 'wifit3 (Wifite 3 · Native Windows)',
    owner: 'derv82',
    category: 'wifi',
    description: 'Ground-up pure Python 3 rewrite of Wifite with native Windows 10/11, Linux, macOS, and Pi 5 support via PyUSB and WinUSB (Zadig) — no WSL2 or aircrack-ng binaries required.',
    stars: 2400,
    language: 'Python',
    license: 'GPL-2.0',
    topics: ['wifi', 'wifite', 'wifite3', 'wifit3', 'windows', 'native', 'pyusb', 'winusb', 'zadig', 'kali', 'parrot', 'pi5'],
    url: 'https://github.com/derv82/wifit3',
    installCommand: 'git clone https://github.com/derv82/wifit3.git && cd wifit3 && uv sync',
    runTemplate: 'wifit3 --help',
    requiredHardwareCategories: ['wifi'],
    bestGotchis: ['dingogotchi', 'platygotchi'],
    whyBetterForJob: 'Best Wifite 3 option for Windows 10/11: runs natively via wifit3-windows-x64.exe or `uv run wifit3` directly over USB (WinUSB/Zadig) with Grade A support for AR9271, MT7921AU (Panda PAU0F AXE3000), and RTL8812AU.',
    readmeHighlights: [
      'Native Windows 10/11 executable (wifit3-windows-x64.exe) plus cross-platform Python 3/uv source install',
      'Userland USB driver stack via PyUSB + Zadig WinUSB (bypasses Windows NDIS limitations; internal Wi-Fi cards not supported)',
      'Grade A chipset support: AR9271, MT7921AU (Panda PAU0F AXE3000, Alfa AWUS036AXML), and RTL8812AU',
    ],
    source: 'curated',
  },
  {
    id: 'gh-r33v-wifite3',
    fullName: 'R33V/wifite3',
    name: 'wifite3 (community Linux fork)',
    owner: 'R33V',
    category: 'wifi',
    description: 'Community Python 3 successor/rewrite of Wifite2 for Kali Linux, Parrot OS, Raspberry Pi 5, and Windows via WSL2. For native Windows without WSL2, use derv82/wifit3.',
    stars: 180,
    language: 'Python',
    license: 'GPL-2.0',
    topics: ['wifi', 'wifite', 'wifite3', 'wireless', 'auditing', 'kali', 'parrot', 'pi5', 'wsl2'],
    url: 'https://github.com/R33V/wifite3',
    installCommand: 'git clone https://github.com/R33V/wifite3.git',
    runTemplate: 'python3 wifite3.py --help',
    requiredHardwareCategories: ['wifi'],
    bestGotchis: ['platygotchi', 'dingogotchi'],
    whyBetterForJob: 'Alternative community Wifite3 Python 3 codebase tracked alongside Wifite2 for authorized lab evaluation on Linux and Pi 5 (use derv82/wifit3 for native Windows).',
    readmeHighlights: [
      'Built on Wifite2 foundations with Python 3 support',
      'Works on Kali Linux, Parrot OS, Raspberry Pi 5, and Windows WSL2 (with usbipd-win)',
      'For native Windows 10/11 USB execution without WSL2, prefer derv82/wifit3',
    ],
    source: 'curated',
  },
];

function tokenMatchesText(text: string, token: string): boolean {
  if (!token) return true;
  if (token.length <= 4 && /^[a-z0-9]+$/i.test(token)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  }
  return text.includes(token);
}

export function searchCuratedGithubRepos(
  query: string,
  category: 'all' | GithubToolCategory = 'all'
): GithubSecurityToolRepo[] {
  const q = query.trim().toLowerCase();
  return CURATED_GITHUB_TOOL_REPOS.filter((repo) => {
    if (category !== 'all' && repo.category !== category) return false;
    if (!q) return true;
    const haystack = [
      repo.fullName,
      repo.name,
      repo.owner,
      repo.category,
      repo.description,
      repo.language,
      repo.whyBetterForJob,
      ...repo.topics,
      ...repo.readmeHighlights,
    ]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((token) => tokenMatchesText(haystack, token));
  });
}

export function inferCategoryFromGithubRepo(raw: {
  name?: string;
  description?: string | null;
  topics?: string[];
}): GithubToolCategory {
  const text = `${raw.name ?? ''} ${raw.description ?? ''} ${(raw.topics ?? []).join(' ')}`.toLowerCase();
  if (/(ble|bluetooth|ubertooth|gatt|hci)/.test(text)) return 'ble';
  if (/(wifi|802\.11|wpa|aircrack|kismet|wardriv|deauth)/.test(text)) return 'wifi';
  if (/(sdr|lora|meshtastic|subghz|433|915|rf|hackrf|rtl_433|radio)/.test(text)) return 'sdr';
  if (/(forensic|firmware|binwalk|yara|volatility|ghidra|reverse|dfir)/.test(text)) return 'forensics';
  if (/(ids|suricata|firewall|hardening|lynis|blue-team|soc|defense)/.test(text)) return 'defense';
  if (/(osint|subdomain|recon|sherlock|dns|whois|amass|harvester)/.test(text)) return 'recon';
  if (/(agent|automation|workflow|pwnagotchi|orchestrat)/.test(text)) return 'automation';
  return 'web-appsec';
}

const SECURITY_RELEVANCE_REGEX =
  /(security|cyber|pentest|ctf|osint|recon|scanner|sniffer|wireless|wifi|802\.11|bluetooth|\bble\b|gatt|ubertooth|hackrf|rtl[-_]?sdr|\bsdr\b|lora|meshtastic|radio|rfid|nfc|forensic|dfir|firmware|binwalk|yara|volatility|reverse|exploit|vuln|cve|nuclei|nmap|wireshark|tshark|packet|pcap|ids|ips|suricata|firewall|hardening|audit|malware|red[-_ ]team|blue[-_ ]team|appsec|devsecops|secrets|kali|parrot|hardware|debugger|jtag|uart|swd)/i;

const EXCLUDED_NOISE_REPO_REGEX = /(china-dictatorship|awesome-.*list$|^\\.github$)/i;

export function isRelevantSecurityToolRepo(raw: {
  name?: string;
  fullName?: string;
  description?: string | null;
  topics?: string[];
  language?: string | null;
}): boolean {
  const name = (raw.name ?? '').trim();
  const fullName = (raw.fullName ?? '').trim();
  if (!name || name === '.github' || EXCLUDED_NOISE_REPO_REGEX.test(fullName) || EXCLUDED_NOISE_REPO_REGEX.test(name)) {
    return false;
  }
  const combined = `${fullName} ${name} ${raw.description ?? ''} ${(raw.topics ?? []).join(' ')}`;
  return SECURITY_RELEVANCE_REGEX.test(combined);
}

export function buildGithubToolSearchQuery(
  rawQuery: string,
  category: 'all' | GithubToolCategory = 'all'
): string {
  const clean = rawQuery.trim().replace(/[^\w\s./+-]+/g, ' ').trim();
  const categoryHints: Record<'all' | GithubToolCategory, string> = {
    all: 'security',
    wifi: 'wifi',
    ble: 'bluetooth',
    sdr: 'radio',
    recon: 'osint',
    'web-appsec': 'scanner',
    forensics: 'forensics',
    defense: 'security',
    automation: 'security',
  };
  const hint = categoryHints[category] || 'security';
  const needsHint = !clean.toLowerCase().includes(hint);
  return [clean, needsHint ? hint : '', 'in:name,description', 'archived:false']
    .filter(Boolean)
    .join(' ');
}

export function mergeLiveAndCuratedGithubRepos(
  liveRepos: GithubSecurityToolRepo[],
  curatedRepos: GithubSecurityToolRepo[],
  query: string
): GithubSecurityToolRepo[] {
  const byName = new Map<string, GithubSecurityToolRepo>();
  for (const repo of curatedRepos) {
    byName.set(repo.fullName.toLowerCase(), repo);
  }
  for (const live of liveRepos) {
    if (!isRelevantSecurityToolRepo(live)) continue;
    const key = live.fullName.toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, live);
    }
  }
  const combined = Array.from(byName.values());
  const q = query.trim().toLowerCase();
  return combined.sort((a, b) => {
    const aExact =
      q &&
      (a.name.toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.topics.some((t) => t.toLowerCase() === q) ||
        a.category === q)
        ? 1
        : 0;
    const bExact =
      q &&
      (b.name.toLowerCase().includes(q) ||
        b.fullName.toLowerCase().includes(q) ||
        b.topics.some((t) => t.toLowerCase() === q) ||
        b.category === q)
        ? 1
        : 0;
    if (aExact !== bExact) return bExact - aExact;
    // Prefer curated verified Playbooks slightly on tie or similar tier over generic live matches
    const aCurated = a.source === 'curated' ? 1 : 0;
    const bCurated = b.source === 'curated' ? 1 : 0;
    if (aCurated !== bCurated) return bCurated - aCurated;
    return b.stars - a.stars;
  });
}

export interface GithubJobRecommendation {
  repo: GithubSecurityToolRepo;
  score: number;
  matchReasons: string[];
  hardwareMatched: string[];
  masteryStage: AgentToolMasteryStage;
}

export function recommendGithubToolsForJob(params: {
  jobQuery: string;
  inventoryState: SavedHardwareInventoryState;
  companionId: CompanionId;
  masteryByRepoId: Record<string, GithubToolMasteryRecord>;
  extraRepos?: GithubSecurityToolRepo[];
  limit?: number;
}): GithubJobRecommendation[] {
  const {
    jobQuery,
    inventoryState,
    companionId,
    masteryByRepoId,
    extraRepos = [],
    limit = 6,
  } = params;

  const pool = mergeLiveAndCuratedGithubRepos(extraRepos, CURATED_GITHUB_TOOL_REPOS, jobQuery);
  const ownedItems = getOwnedItemsList(inventoryState);
  const activeCats = new Set<HardwareCategoryId>(
    (Object.keys(inventoryState.enabledCategories || {}) as HardwareCategoryId[]).filter((k) =>
      Boolean(inventoryState.enabledCategories[k])
    )
  );
  const qTokens = jobQuery
    .toLowerCase()
    .split(/[^a-z0-9._-]+/)
    .filter((t) => t.length >= 2);

  const scored: GithubJobRecommendation[] = pool.map((repo) => {
    let score = 0;
    const matchReasons: string[] = [];
    const hardwareMatched: string[] = [];

    const hay = `${repo.fullName} ${repo.description} ${repo.whyBetterForJob} ${repo.topics.join(' ')} ${repo.category}`.toLowerCase();
    for (const tok of qTokens) {
      if (hay.includes(tok)) {
        score += repo.name.toLowerCase().includes(tok) ? 35 : 18;
      }
    }
    if (qTokens.length > 0 && score > 0) {
      matchReasons.push(`Matches job keywords (${qTokens.slice(0, 3).join(', ')})`);
    }

    // Hardware inventory synergy
    for (const reqCat of repo.requiredHardwareCategories) {
      if (activeCats.has(reqCat)) {
        const matchingGear = ownedItems.filter((item) => item.category === reqCat);
        if (matchingGear.length > 0) {
          score += 28;
          hardwareMatched.push(...matchingGear.map((g) => g.chipset));
        } else {
          score += 12;
        }
      }
    }
    if (hardwareMatched.length > 0) {
      matchReasons.push(`Hardware synergy: ${Array.from(new Set(hardwareMatched)).join(', ')}`);
    }

    // Gotchi specialist synergy
    if (repo.bestGotchis.includes(companionId)) {
      score += 20;
      matchReasons.push(`Specialist fit for ${companionId}`);
    }

    // Popularity tiebreaker
    score += Math.min(15, Math.floor(repo.stars / 2000));

    const masteryRecord = masteryByRepoId[repo.id];
    const masteryStage: AgentToolMasteryStage = masteryRecord?.stage ?? 'undiscovered';

    return {
      repo,
      score,
      matchReasons,
      hardwareMatched: Array.from(new Set(hardwareMatched)),
      masteryStage,
    };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function createEmptyGithubWorkspaceState(): GithubToolsWorkspaceState {
  return {
    masteryByRepoId: {},
    pinnedRepoIds: [],
    lastSearchQuery: '',
  };
}

export function loadGithubToolMastery(): GithubToolsWorkspaceState {
  if (typeof window === 'undefined') return createEmptyGithubWorkspaceState();
  try {
    const raw = window.localStorage.getItem(PLATYPI_GITHUB_MASTERY_STORAGE_KEY);
    if (!raw) return createEmptyGithubWorkspaceState();
    const parsed = JSON.parse(raw) as Partial<GithubToolsWorkspaceState>;
    return {
      masteryByRepoId:
        parsed.masteryByRepoId && typeof parsed.masteryByRepoId === 'object'
          ? parsed.masteryByRepoId
          : {},
      pinnedRepoIds: Array.isArray(parsed.pinnedRepoIds)
        ? parsed.pinnedRepoIds.filter((x): x is string => typeof x === 'string')
        : [],
      lastSearchQuery: typeof parsed.lastSearchQuery === 'string' ? parsed.lastSearchQuery : '',
    };
  } catch {
    return createEmptyGithubWorkspaceState();
  }
}

export function saveGithubToolMastery(state: GithubToolsWorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLATYPI_GITHUB_MASTERY_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(PLATYPI_GITHUB_MASTERY_CHANGED_EVENT, { detail: state }));
  } catch {
    // Ignore storage errors
  }
}

export function advanceAgentToolMastery(
  state: GithubToolsWorkspaceState,
  repo: GithubSecurityToolRepo,
  companionId: CompanionId,
  targetAction: 'discover' | 'master' | 'implement',
  customCommand?: string
): {
  nextState: GithubToolsWorkspaceState;
  record: GithubToolMasteryRecord;
  xpEarned: number;
  bondDelta: number;
} {
  const existing = state.masteryByRepoId[repo.id];
  const prevStage: AgentToolMasteryStage = existing?.stage ?? 'undiscovered';
  let nextStage: AgentToolMasteryStage = prevStage;
  let nextScore = existing?.masteryScore ?? 0;
  let xpEarned = 0;
  let bondDelta = 0;

  if (targetAction === 'discover') {
    if (prevStage === 'undiscovered') {
      nextStage = 'discovered';
      nextScore = 35;
      xpEarned = 15;
      bondDelta = 1;
    }
  } else if (targetAction === 'master') {
    if (prevStage === 'undiscovered' || prevStage === 'discovered') {
      nextStage = 'mastered';
      nextScore = 75;
      xpEarned = 35;
      bondDelta = 3;
    } else if (nextScore < 90) {
      nextScore = Math.min(100, nextScore + 10);
      xpEarned = 10;
    }
  } else if (targetAction === 'implement') {
    nextStage = 'implemented';
    nextScore = 100;
    xpEarned = prevStage === 'implemented' ? 15 : 50;
    bondDelta = prevStage === 'implemented' ? 1 : 4;
  }

  const record: GithubToolMasteryRecord = {
    repoId: repo.id,
    fullName: repo.fullName,
    stage: nextStage,
    masteryScore: nextScore,
    leadGotchi: companionId,
    implementedCommand: customCommand?.trim() || existing?.implementedCommand || repo.runTemplate,
    notes: existing?.notes || repo.whyBetterForJob,
    updatedAt: new Date().toISOString(),
  };

  return {
    nextState: {
      ...state,
      masteryByRepoId: {
        ...state.masteryByRepoId,
        [repo.id]: record,
      },
      pinnedRepoIds: Array.from(new Set([...state.pinnedRepoIds, repo.id])),
    },
    record,
    xpEarned,
    bondDelta,
  };
}

export function buildAgentRepoImplementationScript(
  repo: GithubSecurityToolRepo,
  companionId: CompanionId
): string {
  return [
    `#!/usr/bin/env bash`,
    `# PlatyPi OS — Agent GitHub Tool Playbook (${repo.fullName})`,
    `# Lead Gotchi Agent: ${companionId}`,
    `# Why Selected: ${repo.whyBetterForJob}`,
    `set -euo pipefail`,
    ``,
    `echo "[PlatyPi] Verifying / installing ${repo.name} (${repo.url})..."`,
    repo.installCommand,
    ``,
    `echo "[PlatyPi] Running authorized check..."`,
    repo.runTemplate,
  ].join('\n');
}
