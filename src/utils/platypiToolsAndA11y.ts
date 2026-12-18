/**
 * PlatyPiOS — Unified All-Tools Registry, Complete Kali Linux Arsenal (PlatyPi-Themed),
 * Live Host Binary Readiness & Keyboard Accessibility Directory
 *
 * Pure TypeScript logic shared by the Tool Hub modal, System Control Center,
 * Express host probe (/api/tools/catalog), and Raspberry Pi 5 standalone runtime.
 */

import {
  FULL_TOOL_ACCESS_POLICY,
  PERMISSION_SPECS,
  type PermissionKey,
  type PermissionPolicy,
} from './securityPermissionsLogic';

export type PlatyPiWorkspaceTabId =
  | 'studio'
  | 'tools'
  | 'radar'
  | 'captures'
  | 'ble-audio'
  | 'defense'
  | 'akademia'
  | 'bounty'
  | 'arena'
  | 'terminal'
  | 'openwrt'
  | 'tor'
  | 'drivers'
  | 'hardware'
  | 'assistant'
  | 'api-keys'
  | 'flash-drive'
  | 'control-center'
  | 'guide';

export type PlatyPiToolCategory =
  | 'RF & Wireless'
  | 'Packet & Crypto'
  | 'Web & Recon'
  | 'Forensics & Reverse'
  | 'Defense & Privacy'
  | 'CLI & Automation'
  | 'Pi 5 OS & Hardware'
  | 'AI & Companion';

export type PlatyPiToolOsRepo = 'platypios' | 'kali-parrot' | 'kali' | 'parrot';

export type PlatyPiOsRepoFilter =
  | 'all'
  | 'kali-or-parrot'
  | 'kali'
  | 'parrot'
  | 'platypios';

export interface PlatyPiToolSpec {
  id: string;
  name: string;
  osRepo?: PlatyPiToolOsRepo;
  kaliEquivalent?: string;
  kaliDomain?: string;
  parrotEquivalent?: string;
  parrotDomain?: string;
  tabId: PlatyPiWorkspaceTabId;
  category: PlatyPiToolCategory;
  summary: string;
  requiredPermissions: PermissionKey[];
  probeBinaries: string[];
  pi5AptPackages: string[];
  parrotAptPackages?: string[];
  cliStarterCommand?: string;
  shortcut?: string;
  keywords: string[];
}

export interface PlatyPiKeyboardShortcut {
  keys: string;
  action: string;
  scope: string;
}

export interface ProbedBinaryResult {
  binary: string;
  installed: boolean;
  resolvedPath: string | null;
  versionHint: string | null;
}

export interface PlatyPiToolHostProbeStatus {
  toolId: string;
  hostStatus: 'host-ready' | 'web-ready' | 'install-on-pi5';
  installedBinaries: string[];
  missingBinaries: string[];
}

export interface PlatyPiToolsCatalogResponse {
  checkedAt: string;
  platform: string;
  arch: string;
  summary: {
    totalTools: number;
    hostReadyCount: number;
    webReadyCount: number;
    installOnPi5Count: number;
    binariesChecked: number;
    binariesDetected: number;
  };
  binaries: Record<string, ProbedBinaryResult>;
  toolStatus: Record<string, PlatyPiToolHostProbeStatus>;
}

export const PLATYPI_TOOL_CATEGORIES: PlatyPiToolCategory[] = [
  'RF & Wireless',
  'Packet & Crypto',
  'Web & Recon',
  'Forensics & Reverse',
  'Defense & Privacy',
  'CLI & Automation',
  'Pi 5 OS & Hardware',
  'AI & Companion',
];

export const PLATYPI_TOOL_CATALOG: PlatyPiToolSpec[] = [
  // --- Core PlatyPiOS Workspaces & RF / Packet / Hardware Suites ---
  {
    id: 'gotchi-cockpit',
    name: 'Gotchi Cockpit & Pi 5 Dashboard',
    tabId: 'studio',
    category: 'AI & Companion',
    summary: 'Dynamic 7-Gotchi avatar stage, Pi 5 frame pacing, live telemetry strip, and Field Operations.',
    requiredPermissions: [],
    probeBinaries: ['node', 'vcgencmd'],
    pi5AptPackages: ['nodejs'],
    shortcut: 'Alt+1',
    keywords: ['cockpit', 'gotchi', 'avatar', 'dashboard', 'pi5', 'telemetry', 'tamagotchi'],
  },
  {
    id: 'rf-radar-skymap',
    name: 'Platypus Horizon-Radar',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Aircrack-ng, RTL-SDR & OpenSky ADS-B',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Wireless Aircrack-ng & RTL-SDR',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Real-time Wi-Fi, BLE, SDR spectrum sweeps, Heltec T114 mesh GPS, and OpenSky airspace tracking.',
    requiredPermissions: ['deviceAccess', 'locationAccess', 'networkAccess'],
    probeBinaries: ['iw', 'nmcli', 'airmon-ng', 'rtl_sdr', 'hackrf_info'],
    pi5AptPackages: ['iw', 'network-manager', 'aircrack-ng', 'rtl-sdr', 'hackrf'],
    cliStarterCommand: 'aircrack-ng --help',
    shortcut: 'Alt+2',
    keywords: ['radar', 'wifi', 'skymap', 'ads-b', 'opensky', 'sdr', 'hackrf', 'rtlsdr', 'gps', 'wardrive', 'aircrack', 'parrot'],
  },
  {
    id: 'discoveries-sniffer-vault',
    name: 'Platygotchi Sniffer & Discoveries Vault',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'HCXDumpTool & TCPDump',
    kaliDomain: 'Sniffing & Spoofing',
    parrotEquivalent: 'HCXDumpTool, Hcxtools & TCPDump',
    tabId: 'captures',
    category: 'Packet & Crypto',
    summary: 'Auto-saves Wi-Fi handshakes, BLE frames, and sub-GHz captures into Discoveries with multi-format exports.',
    requiredPermissions: ['deviceAccess', 'filesystemWrites'],
    probeBinaries: ['tcpdump', 'tshark', 'hcxdumptool', 'hcxpcapngtool'],
    pi5AptPackages: ['tcpdump', 'tshark', 'hcxdumptool', 'hcxtools'],
    cliStarterCommand: 'tshark -D',
    shortcut: 'Alt+3',
    keywords: ['captures', 'discoveries', 'handshake', 'pcap', 'pcapng', 'sniffer', 'subghz', 'ble', 'wifi', 'hcxdumptool'],
  },
  {
    id: 'wireshark-tshark-bridge',
    name: 'Platypus Wire-Dive',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Wireshark & TShark',
    kaliDomain: 'Sniffing & Spoofing',
    parrotEquivalent: 'Parrot Wireshark & TShark Dissector',
    tabId: 'captures',
    category: 'Packet & Crypto',
    summary: 'Inspect packet captures, verify Npcap/libpcap interfaces, and export clean Wireshark .pcapng files.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['tshark', 'wireshark', 'capinfos', 'tcpdump'],
    pi5AptPackages: ['wireshark', 'tshark', 'tcpdump'],
    cliStarterCommand: 'tshark -D',
    keywords: ['wireshark', 'tshark', 'pcap', 'packet', 'dissector', 'npcap', 'libpcap', 'parrot'],
  },
  {
    id: 'hashcat-john-exporter',
    name: 'Platypus Hash-Crusher',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Hashcat 22000 & John the Ripper',
    kaliDomain: 'Password Attacks',
    parrotEquivalent: 'Parrot Hashcat & John the Ripper',
    tabId: 'captures',
    category: 'Packet & Crypto',
    summary: 'Converts saved handshakes and PMKIDs into ready-to-audit Hashcat (.hc22000) and John (.john) formats.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['hashcat', 'john', 'hcxpcapngtool', 'aircrack-ng'],
    pi5AptPackages: ['hashcat', 'john', 'hcxtools', 'aircrack-ng'],
    cliStarterCommand: 'hashcat --version',
    keywords: ['hashcat', 'john', 'jtr', '22000', 'pmkid', 'wpa2', 'wpa3', 'audit', 'export', 'password'],
  },
  {
    id: 'ble-audio-monitor',
    name: 'Koala Echo-Beacon Lab',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'BlueZ, Btmon & Ubertooth',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'BlueZ GATT & Ubertooth BLE Monitor',
    tabId: 'ble-audio',
    category: 'RF & Wireless',
    summary: 'Live Bluetooth LE device monitoring, GATT inspection, Ubertooth sniffing, and real-time acoustic FFT telemetry.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['bluetoothctl', 'hcitool', 'btmon', 'arecord', 'ubertooth-rx'],
    pi5AptPackages: ['bluez', 'alsa-utils', 'ubertooth'],
    cliStarterCommand: 'bluetoothctl --version',
    shortcut: 'Alt+4',
    keywords: ['ble', 'bluetooth', 'audio', 'acoustic', 'fft', 'bluez', 'koalagotchi', 'ubertooth'],
  },
  {
    id: 'heltec-t114-uf2-flasher',
    name: 'Platypus T114 UF2 WebFlasher',
    kaliEquivalent: 'Adafruit UF2 Bootloader, BlueZ btattach & nRF52840',
    kaliDomain: 'Hardware Hacking',
    tabId: 'drivers',
    category: 'RF & Wireless',
    summary:
      'Flashes Heltec Mesh Node T114 v2 boards with Platypus or Naughty Platypus UF2 firmware and binds them as an isolated external BLE 5.0 adapter for PlatyPi OS.',
    requiredPermissions: ['deviceAccess', 'filesystemWrites'],
    probeBinaries: ['bluetoothctl', 'btmon', 'hciconfig', 'btattach'],
    pi5AptPackages: ['bluez', 'usbutils'],
    cliStarterCommand: 'platypi-t114-flash status',
    keywords: [
      'heltec',
      't114',
      'uf2',
      'bootloader',
      'webflasher',
      'platypus',
      'naughty platypus',
      'nrf52840',
      'ble',
      'external adapter',
      'hci1',
    ],
  },
  {
    id: 'ubertooth-one-ble-lab',
    name: 'Koala Ubertooth-One Lab',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Ubertooth-BTLE, Ubertooth-RX & Ubertooth-SpecAn',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Ubertooth 2.4 GHz BT/BLE Sniffer',
    tabId: 'ble-audio',
    category: 'RF & Wireless',
    summary:
      'Accepted Great Scott Gadgets Ubertooth One (1D50:6002) suite for passive BLE Ch 37/38/39 connection-following, 2.4 GHz CC2400 spectrum sweeps, Classic BT LAP/UAP surveys, and DLT 256 PCAP export.',
    requiredPermissions: ['deviceAccess', 'filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['ubertooth-util', 'ubertooth-btle', 'ubertooth-rx', 'ubertooth-specan'],
    pi5AptPackages: ['ubertooth', 'libbtbb1'],
    cliStarterCommand: 'ubertooth-util -v',
    keywords: [
      'ubertooth',
      'ubertooth-one',
      'ubertooth-btle',
      'ubertooth-specan',
      'ubertooth-rx',
      'ubertooth-util',
      '1d50:6002',
      'cc2400',
      'ble',
      'sniffer',
      'lap',
      'uap',
    ],
  },
  {
    id: 'biscuit-wardriver-suite',
    name: 'Platypus Biscuit-Drive',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Biscuit / Biscuit Pro ESP32-S3 + gpsd + Kismet',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Kismet & GPSD Wardriving Board',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary:
      'Native USB-C & UART drivers plus live WiGLE CSV / NMEA GNSS / JSON wardriving stream ingestion for Biscuit and Biscuit Pro hardware boards.',
    requiredPermissions: ['deviceAccess', 'locationAccess', 'filesystemWrites'],
    probeBinaries: ['kismet', 'gpspipe', 'tshark'],
    pi5AptPackages: ['gpsd', 'gpsd-clients', 'kismet'],
    cliStarterCommand: 'gpspipe -w -n 3',
    keywords: [
      'biscuit',
      'biscuit pro',
      'wardriver',
      'wardriving',
      'esp32-s3',
      '303a:1001',
      'wigle',
      'nmea',
      'gpsd',
    ],
  },
  {
    id: 'defense-osint-suite',
    name: 'Echidna Bastion-Shield',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Dig, Whois, OpenSSL & UFW',
    kaliDomain: 'Information Gathering',
    parrotEquivalent: 'Parrot OSINT Dig, Whois & GUFW Hardening',
    tabId: 'defense',
    category: 'Defense & Privacy',
    summary: 'Read-only DNS/SPF/DMARC checks, RDAP lookups, OUI vendor decoding, and Pi 5 hardening checklists.',
    requiredPermissions: ['networkAccess'],
    probeBinaries: ['dig', 'whois', 'openssl', 'ss', 'ufw'],
    pi5AptPackages: ['dnsutils', 'whois', 'openssl', 'iproute2', 'ufw'],
    cliStarterCommand: 'ss -tuln',
    shortcut: 'Alt+5',
    keywords: ['defense', 'osint', 'dns', 'rdap', 'spf', 'dmarc', 'hardening', 'firewall', 'ufw', 'echidnagotchi'],
  },
  {
    id: 'tassie-bug-bounty-hub',
    name: 'Tassie Bounty-Hunter & Disclosure Workbench',
    osRepo: 'platypios',
    tabId: 'bounty',
    category: 'Web & Recon',
    summary:
      'Autonomous prompt-to-publish bug bounty triage, 6-phase Guided Co-Pilot, Manual CVSS v3.1 & Scope Validator, and Bug Bounty Resource Hub.',
    requiredPermissions: ['filesystemWrites'],
    probeBinaries: ['curl', 'openssl', 'dig'],
    pi5AptPackages: ['curl', 'openssl', 'dnsutils'],
    keywords: [
      'bounty',
      'bug bounty',
      'tassiegotchi',
      'cvss',
      'disclosure',
      'triage',
      'scope',
      'hackerone',
      'bugcrowd',
      'intigriti',
      'owasp',
      'cwe',
    ],
  },
  {
    id: 'pvp-cyber-arena',
    name: 'Outback PvP Cyber Arena',
    osRepo: 'platypios',
    tabId: 'arena',
    category: 'AI & Companion',
    summary: 'Head-to-head defensive cyber drills, squad maneuvers, and XP progression challenges.',
    requiredPermissions: [],
    probeBinaries: [],
    pi5AptPackages: [],
    shortcut: 'Alt+6',
    keywords: ['arena', 'pvp', 'battle', 'spar', 'ctf', 'training', 'xp'],
  },
  {
    id: 'kali-cli-terminal',
    name: 'Platypus Outback-Shell',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Kali Linux Zsh/Bash CLI & Code Runner',
    kaliDomain: 'CLI & Scripting',
    parrotEquivalent: 'Parrot Security Bash/Python Workbench',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary: 'Direct Bash, Python 3, and Node.js Kali & Parrot command console with safe command validation and host tool bridge.',
    requiredPermissions: ['scriptExecution', 'externalToolLaunches'],
    probeBinaries: ['bash', 'python3', 'nmap', 'curl', 'git'],
    pi5AptPackages: ['bash', 'python3', 'nmap', 'curl', 'git'],
    cliStarterCommand: 'tools kali',
    shortcut: 'Alt+7',
    keywords: ['kali', 'parrot', 'cli', 'terminal', 'bash', 'shell', 'nmap', 'console', 'commands'],
  },
  {
    id: 'tor-privacy-router',
    name: 'Gator Onion-Shield',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Tor & Torsocks Proxy',
    kaliDomain: 'Privacy & Anonymity',
    parrotEquivalent: 'Parrot AnonSurf & Tor Transproxy',
    parrotDomain: 'Privacy & Anonymity',
    tabId: 'tor',
    category: 'Defense & Privacy',
    summary: 'Parrot AnonSurf & Tor onion routing status, SOCKS5/transproxy checks, and privacy posture verification for Pi 5 field rigs.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['tor', 'torsocks', 'anonsurf', 'curl'],
    pi5AptPackages: ['tor', 'torsocks', 'curl'],
    parrotAptPackages: ['anonsurf', 'tor', 'torsocks', 'curl'],
    cliStarterCommand: 'anonsurf status',
    shortcut: 'Alt+8',
    keywords: ['tor', 'onion', 'privacy', 'socks5', 'anonymity', 'gatorgotchi', 'anonsurf', 'parrot'],
  },
  {
    id: 'hardware-driver-manager',
    name: 'Wombat Adapter-Bay',
    kaliEquivalent: 'USB Wi-Fi, RTL-SDR & DSI Drivers',
    kaliDomain: 'Hardware & Drivers',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary: 'Detects USB Wi-Fi chipsets (MT7612U/RTL8812AU), RTL-SDR, HackRF, GPS dongles, and DSI touchscreens.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['lsusb', 'lspci', 'lsblk', 'dmesg', 'iw'],
    pi5AptPackages: ['usbutils', 'pciutils', 'util-linux', 'iw'],
    cliStarterCommand: 'ip a',
    keywords: ['drivers', 'usb', 'wifi', 'mt7612u', 'rtl8812au', 'touchscreen', 'dsi', 'hardware', 'wombatgotchi'],
  },
  {
    id: 'script-assistant-studio',
    name: 'Platypus Script-Alchemist',
    tabId: 'assistant',
    category: 'CLI & Automation',
    summary: 'Generates PowerShell, Bash, Python, and tshark recipes offline or via local llama.cpp / cloud router.',
    requiredPermissions: ['scriptExecution'],
    probeBinaries: ['python3', 'bash', 'node', 'llama-server'],
    pi5AptPackages: ['python3', 'bash', 'nodejs'],
    cliStarterCommand: 'python3 --version',
    keywords: ['scripts', 'assistant', 'ai', 'llama', 'powershell', 'bash', 'python', 'automation'],
  },
  {
    id: 'wardrive-api-keys',
    name: 'Outback Telemetry Key-Vault',
    tabId: 'api-keys',
    category: 'RF & Wireless',
    summary: 'Configure WiGLE, OpenSky, and optional field telemetry keys cleanly for Pi 5 and offline sync.',
    requiredPermissions: ['networkAccess', 'filesystemWrites'],
    probeBinaries: ['curl', 'openssl'],
    pi5AptPackages: ['curl', 'openssl'],
    keywords: ['api', 'keys', 'wigle', 'wardrive', 'opensky', 'credentials', 'vault'],
  },
  {
    id: 'pi5-os-flasher-studio',
    name: 'PlatyPi OS Pi 5 Image, Hotspot & APK Studio',
    tabId: 'flash-drive',
    category: 'Pi 5 OS & Hardware',
    summary: 'Build Raspberry Pi 5 OS images (microSD/SSD/NVMe), Wi-Fi Hotspot, USB-C gadget mode, and Android APK.',
    requiredPermissions: ['filesystemWrites', 'scriptExecution'],
    probeBinaries: ['lsblk', 'sha256sum', 'tar', 'gzip', 'dd'],
    pi5AptPackages: ['util-linux', 'coreutils', 'tar', 'gzip', 'hostapd', 'dnsmasq'],
    cliStarterCommand: 'uname -a',
    shortcut: 'Alt+9',
    keywords: ['pi5', 'os', 'flash', 'microsd', 'nvme', 'ssd', 'hotspot', 'usbc', 'gadget', 'apk', 'android', 'executable'],
  },
  {
    id: 'pi5-standalone-executable-kit',
    name: 'Pi 5 Standalone Executable & SEA Builder',
    tabId: 'flash-drive',
    category: 'Pi 5 OS & Hardware',
    summary: 'Download the single-file platypi-pi5 executable or ARM64 Node 22 SEA framework kit with systemd service.',
    requiredPermissions: ['filesystemWrites', 'scriptExecution'],
    probeBinaries: ['node', 'systemctl', 'chromium'],
    pi5AptPackages: ['nodejs', 'systemd', 'chromium'],
    cliStarterCommand: 'node --version',
    keywords: ['standalone', 'executable', 'sea', 'systemd', 'kiosk', 'arm64', 'binary'],
  },
  {
    id: 'system-control-center',
    name: 'PlatyPi System Control Center',
    tabId: 'control-center',
    category: 'Pi 5 OS & Hardware',
    summary: 'Host telemetry, signed release verification, atomic updates, rollback, and local diagnostics bundle.',
    requiredPermissions: ['filesystemWrites'],
    probeBinaries: ['sha256sum', 'uname', 'df', 'free'],
    pi5AptPackages: ['coreutils', 'procps'],
    cliStarterCommand: 'uname -a',
    keywords: ['control', 'health', 'diagnostics', 'telemetry', 'integrity', 'rollback', 'updates'],
  },
  {
    id: 'model-vault-planner',
    name: 'Outback Offline AI Model Vault',
    tabId: 'control-center',
    category: 'AI & Companion',
    summary: 'Manage local GGUF models (Llama 3.2, Gemma 4, Qwen Coder, Whisper), SHA-256 checks, and drive budgets.',
    requiredPermissions: ['filesystemWrites', 'scriptExecution'],
    probeBinaries: ['llama-server', 'sha256sum'],
    pi5AptPackages: ['coreutils'],
    keywords: ['model', 'vault', 'gguf', 'llama', 'gemma', 'whisper', 'offline', 'ai', 'storage'],
  },
  {
    id: 'permission-safe-mode-center',
    name: 'PlatyPi Permission & Safe Mode Guard',
    tabId: 'control-center',
    category: 'Defense & Privacy',
    summary: 'Granular toggles for Network, Device/Radio, GPS, Filesystem, Script, and External Tool access.',
    requiredPermissions: [],
    probeBinaries: ['id'],
    pi5AptPackages: ['coreutils'],
    keywords: ['permissions', 'safe mode', 'security', 'access', 'unlock', 'policy'],
  },
  {
    id: 'subghz-sdr-inspector',
    name: 'Koala Sub-GHz Spectrum-Dip',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'RTL_433, HackRF & SoapySDR',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot RTL-SDR & SoapySDR Analyzer',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Inspect 315/433/868/915 MHz ISM signals and manage RTL-SDR / HackRF One receiver readiness on Pi 5.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['rtl_433', 'rtl_sdr', 'hackrf_info', 'soapy_power'],
    pi5AptPackages: ['rtl-433', 'rtl-sdr', 'hackrf', 'soapysdr-tools'],
    cliStarterCommand: 'rtl_433 -V',
    keywords: ['subghz', '433mhz', '915mhz', 'rtl433', 'sdr', 'hackrf', 'ism', 'radio'],
  },
  {
    id: 'network-scanner-audit',
    name: 'Platypus Bill-Probe',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Nmap & Masscan',
    kaliDomain: 'Information Gathering',
    parrotEquivalent: 'Parrot Nmap, Zenmap & Masscan',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'Authorized local network host discovery, rapid port sweeps, and service banner auditing.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['nmap', 'masscan', 'arp-scan', 'ss', 'ip'],
    pi5AptPackages: ['nmap', 'masscan', 'arp-scan', 'iproute2'],
    cliStarterCommand: 'nmap -sV 127.0.0.1',
    keywords: ['nmap', 'masscan', 'arp', 'lan', 'ports', 'scanner', 'network', 'inventory', 'recon', 'parrot'],
  },
  {
    id: 'user-guide-handbook',
    name: 'PlatyPiOS Field Handbook & A11y Guide',
    tabId: 'guide',
    category: 'AI & Companion',
    summary: 'Complete setup guides for Raspberry Pi 5, DSI Touchscreens, Android APK pairing, and keyboard workflows.',
    requiredPermissions: [],
    probeBinaries: ['man'],
    pi5AptPackages: ['man-db'],
    keywords: ['guide', 'docs', 'manual', 'help', 'handbook', 'accessibility', 'tutorial'],
  },
  {
    id: 'akademia-unified-campus',
    name: 'Akademia Cyber Academy & Warfare Campus',
    osRepo: 'platypios',
    tabId: 'akademia',
    category: 'AI & Companion',
    summary: 'Unified training tab: OSINT Academy, cert courses & quizzes, Monthly CTF Arena, hardware field exercises, 2-player sandbox, and 6v6 Blue vs Red Cyber Range.',
    requiredPermissions: [],
    probeBinaries: ['dig', 'whois'],
    pi5AptPackages: ['dnsutils', 'whois'],
    keywords: ['akademia', 'academy', 'osint', 'ctf', 'courses', 'certifications', 'quiz', 'sandbox', 'warfare', '6v6', 'drills'],
  },
  {
    id: 'github-repo-agent-discovery',
    name: 'Gotchi GitHub Repository Tool Discovery & Mastery',
    osRepo: 'platypios',
    tabId: 'tools',
    category: 'CLI & Automation',
    summary: 'Allows Gotchi agents to search GitHub.com repositories, inspect READMEs, master modern open-source tools, and implement better tools for the active job.',
    requiredPermissions: ['networkAccess', 'scriptExecution'],
    probeBinaries: ['git', 'curl', 'python3'],
    pi5AptPackages: ['git', 'curl', 'python3'],
    cliStarterCommand: 'git --version',
    keywords: ['github', 'repo', 'repositories', 'agent', 'mastery', 'nuclei', 'subfinder', 'bettercap', 'binwalk', 'tools'],
  },

  // --- Complete Kali Linux & Parrot OS Arsenal (PlatyPiOS-Wrapped Titles) ---
  {
    id: 'kali-osint-scent-trail',
    name: 'Dingo Scent-Trail',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'theHarvester, Amass, Recon-ng & SpiderFoot',
    kaliDomain: 'Information Gathering',
    parrotEquivalent: 'Parrot Recon-ng, Amass & Maltego OSINT',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'Passive OSINT subdomain mapping, ASN/DNS discovery, email intelligence, and Maltego-style recon graphs.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['theHarvester', 'amass', 'recon-ng', 'spiderfoot', 'maltego'],
    pi5AptPackages: ['theharvester', 'amass', 'recon-ng', 'spiderfoot', 'maltego'],
    cliStarterCommand: 'theHarvester --help',
    keywords: ['osint', 'theharvester', 'amass', 'recon-ng', 'spiderfoot', 'maltego', 'subdomains', 'shodan', 'dingo', 'parrot'],
  },
  {
    id: 'kali-arp-billabong-sweep',
    name: 'Billabong Net-Sweep',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Netdiscover & ARP-Scan',
    kaliDomain: 'Information Gathering',
    parrotEquivalent: 'Parrot Netdiscover & ARP-Scan',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'Passive and active ARP host discovery for spotting rogue devices on Raspberry Pi 5 field LAN segments.',
    requiredPermissions: ['networkAccess', 'deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['netdiscover', 'arp-scan', 'nbtscan'],
    pi5AptPackages: ['netdiscover', 'arp-scan', 'nbtscan'],
    cliStarterCommand: 'netdiscover -h',
    keywords: ['netdiscover', 'arp-scan', 'nbtscan', 'lan', 'arp', 'rogue', 'billabong', 'parrot'],
  },
  {
    id: 'kali-vuln-echidna-quill',
    name: 'Echidna Quill-Scanner',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Nikto, Nuclei & WPScan',
    kaliDomain: 'Vulnerability Analysis',
    parrotEquivalent: 'Parrot Nikto & Nuclei Scanner',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'Template-driven CVE & misconfiguration checks, HTTP security header audits, and WordPress plugin hygiene.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['nikto', 'nuclei', 'wpscan'],
    pi5AptPackages: ['nikto', 'nuclei', 'wpscan'],
    cliStarterCommand: 'nikto -Version',
    keywords: ['nikto', 'nuclei', 'wpscan', 'vulnerability', 'cve', 'web', 'scanner', 'echidna', 'parrot'],
  },
  {
    id: 'kali-vuln-outback-auditor',
    name: 'Outback Vault-Auditor',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'OpenVAS (GVM) & Lynis',
    kaliDomain: 'Vulnerability Analysis',
    parrotEquivalent: 'Parrot Lynis & System Hardening Audit',
    tabId: 'terminal',
    category: 'Defense & Privacy',
    summary: 'Full-stack Linux & Pi 5 hardening compliance auditing (Lynis) paired with OpenVAS/GVM vulnerability feeds.',
    requiredPermissions: ['networkAccess', 'scriptExecution', 'externalToolLaunches'],
    probeBinaries: ['lynis', 'gvm-check-setup', 'openvas'],
    pi5AptPackages: ['lynis', 'gvm'],
    parrotAptPackages: ['lynis'],
    cliStarterCommand: 'lynis --version',
    keywords: ['lynis', 'openvas', 'gvm', 'compliance', 'hardening', 'audit', 'vulnerability', 'parrot'],
  },
  {
    id: 'kali-web-gator-proxy',
    name: 'Gator Glass-Proxy',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Burp Suite & OWASP ZAP',
    kaliDomain: 'Web Application Analysis',
    parrotEquivalent: 'Parrot OWASP ZAP, Burp & Mitmproxy',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'HTTP/S & API intercepting proxy, request repeater, and authorized web application security workbench.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['zaproxy', 'burpsuite', 'mitmproxy'],
    pi5AptPackages: ['zaproxy', 'burpsuite', 'mitmproxy'],
    cliStarterCommand: 'zaproxy -version',
    keywords: ['burp', 'burpsuite', 'zap', 'zaproxy', 'owasp', 'proxy', 'http', 'api', 'mitmproxy', 'gator', 'parrot'],
  },
  {
    id: 'kali-web-burrow-fuzzer',
    name: 'Platypus Burrow-Fuzzer',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Gobuster, Feroxbuster & ffuf',
    kaliDomain: 'Web Application Analysis',
    parrotEquivalent: 'Parrot Gobuster, Feroxbuster & Dirsearch',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'High-speed web directory, virtual host, DNS, and API route discovery fuzzer for authorized lab targets.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['gobuster', 'feroxbuster', 'ffuf', 'dirb'],
    pi5AptPackages: ['gobuster', 'feroxbuster', 'ffuf', 'dirb'],
    cliStarterCommand: 'gobuster version',
    keywords: ['gobuster', 'feroxbuster', 'ffuf', 'dirb', 'dirbuster', 'fuzz', 'web', 'directories', 'burrow', 'parrot'],
  },
  {
    id: 'kali-web-query-probe',
    name: 'Billabong Query-Probe',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'SQLMap, WhatWeb & WafW00f',
    kaliDomain: 'Web Application Analysis',
    parrotEquivalent: 'Parrot SQLMap, WhatWeb & WafW00f',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary: 'Authorized SQL injection verification, web framework fingerprinting, and WAF detection diagnostics.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['sqlmap', 'whatweb', 'wafw00f'],
    pi5AptPackages: ['sqlmap', 'whatweb', 'wafw00f'],
    cliStarterCommand: 'sqlmap --version',
    keywords: ['sqlmap', 'whatweb', 'wafw00f', 'sqli', 'database', 'waf', 'web', 'fingerprint', 'billabong', 'parrot'],
  },
  {
    id: 'kali-pass-dingo-lockbreaker',
    name: 'Dingo Lock-Breaker',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'THC-Hydra & Medusa',
    kaliDomain: 'Password Attacks',
    parrotEquivalent: 'Parrot THC-Hydra & Medusa',
    tabId: 'terminal',
    category: 'Packet & Crypto',
    summary: 'Authorized multi-protocol SSH/HTTP/SMB lockout and password-policy resilience testing in isolated labs.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['hydra', 'medusa', 'ncrack'],
    pi5AptPackages: ['hydra', 'medusa', 'ncrack'],
    cliStarterCommand: 'hydra -h',
    keywords: ['hydra', 'thc-hydra', 'medusa', 'ncrack', 'password', 'login', 'brute', 'audit', 'dingo', 'parrot'],
  },
  {
    id: 'kali-pass-lexicon-forge',
    name: 'Outback Lexicon-Forge',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'SecLists, Crunch & CeWL',
    kaliDomain: 'Password Attacks',
    parrotEquivalent: 'Parrot SecLists, Crunch & CeWL',
    tabId: 'terminal',
    category: 'Packet & Crypto',
    summary: 'Generates tailored password audit dictionaries, site-specific wordlists, and manages Kali SecLists/RockYou.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['crunch', 'cewl', 'hashid'],
    pi5AptPackages: ['seclists', 'crunch', 'cewl', 'hashid', 'wordlists'],
    cliStarterCommand: 'crunch -v',
    keywords: ['seclists', 'crunch', 'cewl', 'rockyou', 'wordlists', 'hashid', 'dictionary', 'password', 'parrot'],
  },
  {
    id: 'kali-exploit-venom-console',
    name: 'Platypus Venom-Console',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Metasploit Framework & SearchSploit',
    kaliDomain: 'Exploitation Tools',
    parrotEquivalent: 'Parrot Metasploit & ExploitDB',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary: 'Offline ExploitDB advisory lookup (searchsploit) and Metasploit Framework authorized lab verification console.',
    requiredPermissions: ['networkAccess', 'scriptExecution', 'externalToolLaunches'],
    probeBinaries: ['msfconsole', 'searchsploit', 'msfvenom'],
    pi5AptPackages: ['metasploit-framework', 'exploitdb'],
    cliStarterCommand: 'msfconsole -v',
    keywords: ['metasploit', 'msfconsole', 'msfvenom', 'searchsploit', 'exploitdb', 'exploit', 'lab', 'venom', 'parrot'],
  },
  {
    id: 'kali-ad-wombat-mapper',
    name: 'Wombat Domain-Mapper',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Impacket, NetExec, BloodHound & Responder',
    kaliDomain: 'Post-Exploitation',
    parrotEquivalent: 'Parrot NetExec, Impacket & BloodHound',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary: 'Authorized Active Directory attack-path graphing, SMB/Kerberos protocol diagnostics, and Evil-WinRM lab tools.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['nxc', 'bloodhound', 'responder', 'evil-winrm', 'smbclient'],
    pi5AptPackages: ['python3-impacket', 'netexec', 'bloodhound', 'responder', 'evil-winrm', 'smbclient'],
    cliStarterCommand: 'nxc --version',
    keywords: ['impacket', 'netexec', 'crackmapexec', 'nxc', 'bloodhound', 'responder', 'evil-winrm', 'smb', 'active directory', 'wombat', 'parrot'],
  },
  {
    id: 'kali-pivot-tunnel-burrow',
    name: 'Platypus Tunnel-Burrow',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Chisel, Socat, Ncat & Proxychains4',
    kaliDomain: 'Post-Exploitation',
    parrotEquivalent: 'Parrot Socat, Ncat & Proxychains4',
    tabId: 'terminal',
    category: 'Defense & Privacy',
    summary: 'Encrypted TCP/UDP port relays, SOCKS5 lab tunnels, and multi-hop proxychains routing for field rigs.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['socat', 'ncat', 'proxychains4', 'chisel'],
    pi5AptPackages: ['socat', 'ncat', 'proxychains4', 'chisel'],
    cliStarterCommand: 'socat -V',
    keywords: ['chisel', 'socat', 'ncat', 'netcat', 'proxychains', 'proxychains4', 'tunnel', 'pivot', 'socks', 'parrot'],
  },
  {
    id: 'kali-wifi-air-prowler',
    name: 'Platypus Air-Prowler',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Kismet, Wifite2, Reaver & Bully',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Kismet, Wifite2 & Reaver',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Headless continuous Wi-Fi/BT/SDR wardriving daemon (Kismet), automated lab WPA/WPS auditing, and Fern Wi-Fi.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['kismet', 'wifite', 'reaver', 'bully', 'fern-wifi-cracker'],
    pi5AptPackages: ['kismet', 'wifite', 'reaver', 'bully', 'fern-wifi-cracker'],
    cliStarterCommand: 'kismet --version',
    keywords: ['kismet', 'wifite', 'wifite2', 'reaver', 'bully', 'fern', 'wireless', 'wifi', 'wps', 'wardrive', 'parrot'],
  },
  {
    id: 'kali-sniff-koala-stealth',
    name: 'Koala Stealth-Mask',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Bettercap, Ettercap & Macchanger',
    kaliDomain: 'Sniffing & Spoofing',
    parrotEquivalent: 'Parrot Bettercap, Ettercap & Macchanger',
    tabId: 'terminal',
    category: 'RF & Wireless',
    summary: 'Modular Wi-Fi/BLE/Ethernet telemetry sniffing (Bettercap), authorized ARP/MITM checks, and MAC privacy spoofing.',
    requiredPermissions: ['deviceAccess', 'networkAccess', 'externalToolLaunches'],
    probeBinaries: ['bettercap', 'ettercap', 'macchanger'],
    pi5AptPackages: ['bettercap', 'ettercap-text-only', 'macchanger'],
    cliStarterCommand: 'bettercap -version',
    keywords: ['bettercap', 'ettercap', 'macchanger', 'mitm', 'spoof', 'sniffing', 'ble', 'wifi', 'koala', 'parrot'],
  },
  {
    id: 'kali-rev-wombat-decompiler',
    name: 'Wombat Relic-Decompiler',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Ghidra, GDB & Pwntools',
    kaliDomain: 'Reverse Engineering',
    parrotEquivalent: 'Parrot Ghidra, GDB & Binary Tools',
    tabId: 'terminal',
    category: 'Forensics & Reverse',
    summary: 'NSA reverse-engineering decompiler (Ghidra), ARM64/x86 binary debugging (GDB), and binary analysis scripting.',
    requiredPermissions: ['filesystemWrites', 'scriptExecution', 'externalToolLaunches'],
    probeBinaries: ['ghidra', 'gdb', 'objdump', 'readelf', 'strings'],
    pi5AptPackages: ['ghidra', 'gdb', 'binutils', 'python3-pwntools'],
    cliStarterCommand: 'ghidra --help',
    keywords: ['ghidra', 'gdb', 'pwntools', 'reverse', 'decompiler', 'elf', 'arm64', 'assembly', 'wombat', 'parrot'],
  },
  {
    id: 'kali-rev-wombat-firmware',
    name: 'Wombat Firmware-Cracker',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Binwalk, Radare2 & Rizin',
    kaliDomain: 'Reverse Engineering',
    parrotEquivalent: 'Parrot Binwalk, Radare2 & Rizin',
    tabId: 'terminal',
    category: 'Forensics & Reverse',
    summary: 'Embedded router and IoT firmware unpacking, SquashFS extraction, entropy graphing, and low-level disassembly.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['binwalk', 'r2', 'radare2', 'rizin'],
    pi5AptPackages: ['binwalk', 'radare2', 'rizin'],
    cliStarterCommand: 'binwalk --help',
    keywords: ['binwalk', 'radare2', 'r2', 'rizin', 'firmware', 'iot', 'squashfs', 'disassembler', 'reverse', 'parrot'],
  },
  {
    id: 'kali-rev-apk-dissector',
    name: 'Platypus APK-Dissector',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'APKTool & JADX',
    kaliDomain: 'Reverse Engineering',
    parrotEquivalent: 'Parrot APKTool, JADX & ADB',
    tabId: 'terminal',
    category: 'Forensics & Reverse',
    summary: 'Decompiles Android APK manifests, DEX bytecode, and resources for mobile app auditing and PlatyPi APK checks.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['apktool', 'jadx', 'adb'],
    pi5AptPackages: ['apktool', 'jadx', 'adb'],
    cliStarterCommand: 'apktool --version',
    keywords: ['apktool', 'jadx', 'adb', 'android', 'apk', 'smali', 'dex', 'mobile', 'reverse', 'parrot'],
  },
  {
    id: 'kali-hw-silicon-probe',
    name: 'Wombat Silicon-Probe',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Flashrom, OpenOCD & Minicom',
    kaliDomain: 'Hardware Hacking',
    parrotEquivalent: 'Parrot Flashrom, OpenOCD & Minicom',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary: 'SPI/BIOS/EEPROM flash dumping, JTAG/SWD chip debugging, and UART serial console over Raspberry Pi 5 GPIO.',
    requiredPermissions: ['deviceAccess', 'filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['flashrom', 'openocd', 'minicom', 'screen'],
    pi5AptPackages: ['flashrom', 'openocd', 'minicom', 'screen'],
    cliStarterCommand: 'flashrom --version',
    keywords: ['flashrom', 'openocd', 'minicom', 'jtag', 'swd', 'spi', 'uart', 'gpio', 'hardware', 'eeprom', 'parrot'],
  },
  {
    id: 'kali-forensics-dingo-relic',
    name: 'Dingo Relic-Forensics',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Autopsy, Sleuth Kit & Volatility 3',
    kaliDomain: 'Forensics',
    parrotEquivalent: 'Parrot Forensics Autopsy, Sleuth Kit & Foremost',
    tabId: 'terminal',
    category: 'Forensics & Reverse',
    summary: 'Digital forensics disk timeline inspection (Sleuth Kit), RAM dump analysis (Volatility 3), and file carving (Foremost).',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['autopsy', 'fls', 'mmls', 'vol', 'foremost'],
    pi5AptPackages: ['autopsy', 'sleuthkit', 'volatility3', 'foremost'],
    cliStarterCommand: 'fls -V',
    keywords: ['autopsy', 'sleuthkit', 'fls', 'mmls', 'volatility', 'volatility3', 'foremost', 'scalpel', 'forensics', 'memory', 'disk', 'parrot'],
  },
  {
    id: 'kali-forensics-echidna-sifter',
    name: 'Echidna Artifact-Sifter',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'ExifTool, YARA & TestDisk',
    kaliDomain: 'Forensics',
    parrotEquivalent: 'Parrot ExifTool, YARA & TestDisk',
    tabId: 'terminal',
    category: 'Forensics & Reverse',
    summary: 'Inspects and strips image/document metadata (ExifTool), runs YARA malware signatures, and recovers lost partitions.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['exiftool', 'yara', 'testdisk', 'photorec'],
    pi5AptPackages: ['libimage-exiftool-perl', 'yara', 'testdisk'],
    cliStarterCommand: 'exiftool -ver',
    keywords: ['exiftool', 'yara', 'testdisk', 'photorec', 'metadata', 'malware', 'forensics', 'recovery', 'echidna', 'parrot'],
  },
  {
    id: 'kali-defense-sentinel-ids',
    name: 'Gator Sentinel-IDS',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Suricata IDS & Zeek',
    kaliDomain: 'Defense & Forensics',
    parrotEquivalent: 'Parrot Suricata IDS & Packet Monitor',
    tabId: 'defense',
    category: 'Defense & Privacy',
    summary: 'Real-time intrusion detection rules, deep protocol logging, and live threat-signature alerting on Pi 5.',
    requiredPermissions: ['networkAccess', 'deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['suricata', 'zeek'],
    pi5AptPackages: ['suricata', 'zeek'],
    parrotAptPackages: ['suricata'],
    cliStarterCommand: 'suricata -V',
    keywords: ['suricata', 'zeek', 'ids', 'ips', 'soc', 'alerts', 'signatures', 'defense', 'gator', 'parrot'],
  },
  {
    id: 'kali-report-field-dossier',
    name: 'Outback Field-Dossier',
    osRepo: 'kali',
    kaliEquivalent: 'CherryTree, Faraday, SET & GoPhish',
    kaliDomain: 'Reporting & Awareness',
    parrotEquivalent: 'Parrot CherryTree Engagement Notes',
    tabId: 'guide',
    category: 'AI & Companion',
    summary: 'Structured engagement notes (CherryTree), collaborative vulnerability reports (Faraday), and awareness simulations.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['cherrytree', 'faraday-manage', 'setoolkit', 'gophish'],
    pi5AptPackages: ['cherrytree', 'python3-faraday', 'set', 'gophish'],
    parrotAptPackages: ['cherrytree'],
    cliStarterCommand: 'cherrytree --version',
    keywords: ['cherrytree', 'faraday', 'dradis', 'reporting', 'notes', 'set', 'setoolkit', 'gophish', 'phishing', 'awareness', 'parrot'],
  },
  // --- Dedicated Parrot OS & Dual Kali/Parrot PlatyPiOS-Wrapped Additions ---
  {
    id: 'parrot-sandbox-koala-vault',
    name: 'Koala Sand-Vault',
    osRepo: 'parrot',
    parrotEquivalent: 'Parrot Firejail, AppArmor & GUFW Sandbox',
    parrotDomain: 'Sandboxing & System Isolation',
    tabId: 'defense',
    category: 'Defense & Privacy',
    summary: 'Parrot Security OS application sandboxing (Firejail), AppArmor MAC confinement, and GUFW host isolation for Pi 5.',
    requiredPermissions: ['scriptExecution', 'externalToolLaunches'],
    probeBinaries: ['firejail', 'aa-status', 'ufw'],
    pi5AptPackages: ['firejail', 'apparmor-utils', 'ufw'],
    parrotAptPackages: ['firejail', 'apparmor-utils', 'gufw'],
    cliStarterCommand: 'firejail --version',
    keywords: ['parrot', 'firejail', 'apparmor', 'gufw', 'sandbox', 'isolation', 'privacy', 'koala'],
  },
  {
    id: 'parrot-anon-drop-vault',
    name: 'Gator Drop-Vault',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'OnionShare & MAT2 Metadata Cleaner',
    kaliDomain: 'Privacy & Forensics',
    parrotEquivalent: 'Parrot OnionShare & MAT2 Anonymizer',
    parrotDomain: 'Anonymity & Anti-Forensics',
    tabId: 'tor',
    category: 'Defense & Privacy',
    summary: 'Anonymous Tor onion file sharing (OnionShare) paired with EXIF/PDF/document metadata sanitization (MAT2).',
    requiredPermissions: ['networkAccess', 'filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['onionshare-cli', 'mat2', 'tor'],
    pi5AptPackages: ['onionshare', 'mat2', 'tor'],
    parrotAptPackages: ['onionshare', 'mat2', 'tor'],
    cliStarterCommand: 'mat2 --version',
    keywords: ['parrot', 'kali', 'onionshare', 'mat2', 'metadata', 'anonymizer', 'tor', 'privacy', 'gator'],
  },
  {
    id: 'parrot-airgeddon-prowler',
    name: 'Dingo Air-Matrix',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Airgeddon & Wifite2',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Airgeddon, Wifite2 & Pixiewps',
    parrotDomain: 'Wireless Auditing',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Unified wireless audit orchestrator wrapping Airgeddon, Wifite2, and Pixiewps multi-mode checks for authorized labs.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['airgeddon', 'wifite', 'pixiewps', 'iw'],
    pi5AptPackages: ['wifite', 'pixiewps', 'iw', 'aircrack-ng'],
    parrotAptPackages: ['airgeddon', 'wifite', 'pixiewps', 'iw'],
    cliStarterCommand: 'wifite --help',
    keywords: ['parrot', 'kali', 'airgeddon', 'wifite', 'pixiewps', 'wifi', 'wireless', 'dingo'],
  },
];

export const PLATYPI_KEYBOARD_SHORTCUTS: PlatyPiKeyboardShortcut[] = [
  { keys: 'Ctrl + K / Cmd + K', action: 'Open All Tools Launcher & Live Binary Probe', scope: 'Global' },
  { keys: 'Alt + A', action: 'Open Accessibility & Keyboard Settings Center', scope: 'Global' },
  { keys: 'Tab (from top)', action: 'Reveal & activate "Skip to main content" link', scope: 'Global' },
  { keys: 'Alt + 1 … Alt + 9', action: 'Jump directly to Cockpit, Radar, Captures, Audio, Defense, Arena, Kali CLI, Tor, or Pi 5 OS', scope: 'Global' },
  { keys: 'Left / Right / Home / End', action: 'Switch between all 7 Gotchi companions or modal tabs', scope: 'Tablists' },
  { keys: 'Up / Down + Enter', action: 'Select and launch any tool from the All Tools search box', scope: 'Tool Hub' },
  { keys: 'Escape', action: 'Close open dialogs or mobile menus and restore focus', scope: 'Dialogs' },
];

export function countEnabledPermissions(policy: PermissionPolicy): {
  enabled: number;
  total: number;
} {
  const keys = PERMISSION_SPECS.map((spec) => spec.key);
  const enabled = keys.filter((k) => Boolean(policy[k])).length;
  return { enabled, total: keys.length };
}

export function isFullToolAccessEnabled(
  policy: PermissionPolicy,
  safeMode: boolean
): boolean {
  if (safeMode) return false;
  return PERMISSION_SPECS.every((spec) => Boolean(policy[spec.key]));
}

export function createFullToolAccessPolicy(
  requireConfirmForMutations = true
): PermissionPolicy {
  return {
    ...FULL_TOOL_ACCESS_POLICY,
    requireConfirmForMutations,
  };
}

export interface ToolPermissionReadiness {
  ready: boolean;
  blockedBySafeMode: boolean;
  missingPermissions: PermissionKey[];
}

export function evaluateToolPermissionReadiness(
  tool: PlatyPiToolSpec,
  policy: PermissionPolicy,
  safeMode: boolean
): ToolPermissionReadiness {
  if (tool.requiredPermissions.length === 0) {
    return { ready: true, blockedBySafeMode: false, missingPermissions: [] };
  }

  const missingPermissions = tool.requiredPermissions.filter((key) => !policy[key]);
  const blockedBySafeMode =
    safeMode &&
    tool.requiredPermissions.some((key) => {
      const spec = PERMISSION_SPECS.find((p) => p.key === key);
      return !spec?.safeModeAllowed;
    });

  return {
    ready: !blockedBySafeMode && missingPermissions.length === 0,
    blockedBySafeMode,
    missingPermissions,
  };
}

export function getToolOsRepo(tool: PlatyPiToolSpec): PlatyPiToolOsRepo {
  if (tool.osRepo) return tool.osRepo;
  if (tool.kaliEquivalent && tool.parrotEquivalent) return 'kali-parrot';
  if (tool.parrotEquivalent) return 'parrot';
  if (tool.kaliEquivalent) return 'kali';
  return 'platypios';
}

export function formatToolOsRepoLabel(repo: PlatyPiToolOsRepo): string {
  switch (repo) {
    case 'kali-parrot':
      return 'Kali + Parrot';
    case 'kali':
      return 'Kali Linux';
    case 'parrot':
      return 'Parrot OS';
    default:
      return 'PlatyPiOS Core';
  }
}

export function filterPlatyPiTools(
  tools: PlatyPiToolSpec[],
  query: string,
  category: 'All' | PlatyPiToolCategory,
  osRepoFilter: PlatyPiOsRepoFilter = 'all'
): PlatyPiToolSpec[] {
  const normalizedQuery = query.trim().toLowerCase();
  return tools.filter((tool) => {
    if (category !== 'All' && tool.category !== category) {
      return false;
    }
    const repo = getToolOsRepo(tool);
    if (osRepoFilter === 'kali-or-parrot' && repo === 'platypios') {
      return false;
    }
    if (osRepoFilter === 'kali' && repo !== 'kali' && repo !== 'kali-parrot') {
      return false;
    }
    if (osRepoFilter === 'parrot' && repo !== 'parrot' && repo !== 'kali-parrot') {
      return false;
    }
    if (osRepoFilter === 'platypios' && repo !== 'platypios') {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      tool.name,
      tool.kaliEquivalent ?? '',
      tool.kaliDomain ?? '',
      tool.parrotEquivalent ?? '',
      tool.parrotDomain ?? '',
      formatToolOsRepoLabel(repo),
      tool.summary,
      tool.category,
      tool.tabId,
      ...tool.keywords,
      ...tool.probeBinaries,
      ...tool.pi5AptPackages,
      ...(tool.parrotAptPackages ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function collectUniqueProbeBinaries(
  tools: PlatyPiToolSpec[] = PLATYPI_TOOL_CATALOG
): string[] {
  const set = new Set<string>();
  for (const tool of tools) {
    for (const bin of tool.probeBinaries) {
      if (/^[a-zA-Z0-9._-]+$/.test(bin)) {
        set.add(bin);
      }
    }
  }
  return Array.from(set).sort();
}

export function buildOfflineToolsCatalogFallback(
  platform = 'offline',
  arch = 'browser',
  tools: PlatyPiToolSpec[] = PLATYPI_TOOL_CATALOG
): PlatyPiToolsCatalogResponse {
  const uniqueBinaries = collectUniqueProbeBinaries(tools);
  const binaries: Record<string, ProbedBinaryResult> = {};
  for (const bin of uniqueBinaries) {
    binaries[bin] = {
      binary: bin,
      installed: false,
      resolvedPath: null,
      versionHint: null,
    };
  }

  const toolStatus: Record<string, PlatyPiToolHostProbeStatus> = {};
  let webReadyCount = 0;
  let installOnPi5Count = 0;

  for (const tool of tools) {
    if (tool.probeBinaries.length === 0) {
      toolStatus[tool.id] = {
        toolId: tool.id,
        hostStatus: 'web-ready',
        installedBinaries: [],
        missingBinaries: [],
      };
      webReadyCount += 1;
    } else {
      toolStatus[tool.id] = {
        toolId: tool.id,
        hostStatus: 'install-on-pi5',
        installedBinaries: [],
        missingBinaries: [...tool.probeBinaries],
      };
      installOnPi5Count += 1;
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    platform,
    arch,
    summary: {
      totalTools: tools.length,
      hostReadyCount: 0,
      webReadyCount,
      installOnPi5Count,
      binariesChecked: uniqueBinaries.length,
      binariesDetected: 0,
    },
    binaries,
    toolStatus,
  };
}

export function normalizePlatyPiToolsCatalogResponse(
  payload: unknown
): PlatyPiToolsCatalogResponse | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const raw = payload as Record<string, unknown>;
  if (raw.ok === false) {
    return null;
  }
  const rawSummary = raw.summary;
  if (!rawSummary || typeof rawSummary !== 'object' || Array.isArray(rawSummary)) {
    return null;
  }
  const summaryObj = rawSummary as Record<string, unknown>;
  const binariesDetected = Number(summaryObj.binariesDetected);
  const binariesChecked = Number(summaryObj.binariesChecked);
  if (!Number.isFinite(binariesDetected) || !Number.isFinite(binariesChecked)) {
    return null;
  }

  const binaries =
    raw.binaries && typeof raw.binaries === 'object' && !Array.isArray(raw.binaries)
      ? (raw.binaries as Record<string, ProbedBinaryResult>)
      : {};
  const toolStatus =
    raw.toolStatus && typeof raw.toolStatus === 'object' && !Array.isArray(raw.toolStatus)
      ? (raw.toolStatus as Record<string, PlatyPiToolHostProbeStatus>)
      : {};

  return {
    checkedAt:
      typeof raw.checkedAt === 'string' && raw.checkedAt.length > 0
        ? raw.checkedAt
        : new Date().toISOString(),
    platform: typeof raw.platform === 'string' && raw.platform.length > 0 ? raw.platform : 'unknown',
    arch: typeof raw.arch === 'string' && raw.arch.length > 0 ? raw.arch : 'unknown',
    summary: {
      totalTools: Number.isFinite(Number(summaryObj.totalTools))
        ? Number(summaryObj.totalTools)
        : PLATYPI_TOOL_CATALOG.length,
      hostReadyCount: Number.isFinite(Number(summaryObj.hostReadyCount))
        ? Number(summaryObj.hostReadyCount)
        : 0,
      webReadyCount: Number.isFinite(Number(summaryObj.webReadyCount))
        ? Number(summaryObj.webReadyCount)
        : 0,
      installOnPi5Count: Number.isFinite(Number(summaryObj.installOnPi5Count))
        ? Number(summaryObj.installOnPi5Count)
        : 0,
      binariesChecked,
      binariesDetected,
    },
    binaries,
    toolStatus,
  };
}

