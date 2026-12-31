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
} from './securityPermissionsLogic.ts';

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
  | 'tutorials'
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

export type PlatyPiToolOsRepo =
  | 'platypios'
  | 'kali-parrot'
  | 'kali'
  | 'parrot'
  | 'windows'
  | 'stryker-oss'
  | 'android';

export type PlatyPiOsRepoFilter =
  | 'all'
  | 'kali-or-parrot'
  | 'kali'
  | 'parrot'
  | 'windows'
  | 'stryker-oss'
  | 'android'
  | 'platypios';

export type WindowsSupportTier = 'native' | 'windows-only' | 'wsl-or-pi5' | 'linux-only';

export type PlatyPiWindowsFilter = 'all' | WindowsSupportTier;

export interface ToolWindowsSupportInfo {
  tier: WindowsSupportTier;
  label: string;
  shortLabel: string;
  note: string;
}

export interface PlatyPiToolSpec {
  id: string;
  name: string;
  osRepo?: PlatyPiToolOsRepo;
  kaliEquivalent?: string;
  kaliDomain?: string;
  parrotEquivalent?: string;
  parrotDomain?: string;
  windowsSupport?: WindowsSupportTier;
  windowsNote?: string;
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
    summary: 'Dynamic 8-Gotchi avatar stage, Pi 5 frame pacing, live telemetry strip, and Field Operations.',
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
    id: 'tutorials-arenas-handbook',
    name: '6v6 PvP Arenas, Windows & Pi 5 Tutorials',
    osRepo: 'platypios',
    tabId: 'tutorials',
    category: 'AI & Companion',
    summary:
      'Interactive walkthroughs for 1v1–6v6 PvP Cyber Range setup, Host Beacons, Two-Player Wireless Sandbox, and Windows 11/10 & Raspberry Pi 5 installation.',
    requiredPermissions: [],
    probeBinaries: [],
    pi5AptPackages: [],
    keywords: [
      'tutorials',
      '6v6',
      'pvp',
      'arena',
      'host beacon',
      '2-player',
      'windows',
      'pi5',
      'setup',
      'walkthrough',
    ],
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
    kaliEquivalent: 'Kismet, Wifite 1/2/3, Reaver & Bully',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Kismet, Wifite 1/2/3 & Reaver',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Headless continuous Wi-Fi/BT/SDR wardriving daemon (Kismet), Wifite 1 (legacy)/2/3 lab posture auditing, and Fern Wi-Fi. For native Windows USB Wi-Fi auditing, use Wifit3 (derv82/wifit3) with Zadig WinUSB.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['kismet', 'wifite', 'wifite2', 'wifite3', 'wifit3', 'reaver', 'bully', 'fern-wifi-cracker'],
    pi5AptPackages: ['kismet', 'wifite', 'reaver', 'bully', 'fern-wifi-cracker'],
    cliStarterCommand: 'kismet --version',
    keywords: ['kismet', 'wifite', 'wifite1', 'wifite2', 'wifite3', 'wifit3', 'reaver', 'bully', 'fern', 'wireless', 'wifi', 'wps', 'wardrive', 'parrot', 'pi5', 'wsl2'],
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
    kaliEquivalent: 'Airgeddon & Wifite 1 / 2 / 3',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Parrot Airgeddon, Wifite 1/2/3 & Pixiewps',
    parrotDomain: 'Wireless Auditing',
    windowsNote: 'Wifite 1/2 & Airgeddon require a Linux wireless stack (run via Kali/Parrot WSL2 + usbipd-win or Raspberry Pi 5). For native Windows 10/11 USB support without WSL2, use Wifit3 (derv82/wifit3) with WinUSB/Zadig.',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Unified wireless audit catalog covering Airgeddon, Wifite v1 (legacy Python 2), Wifite2 (Python 3 apt package), Wifit3/Wifite3, and Pixiewps for authorized lab verification.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['airgeddon', 'wifite', 'wifite2', 'wifite3', 'wifit3', 'pixiewps', 'iw'],
    pi5AptPackages: ['wifite', 'pixiewps', 'iw', 'aircrack-ng'],
    parrotAptPackages: ['airgeddon', 'wifite', 'pixiewps', 'iw'],
    cliStarterCommand: 'wifite --help',
    keywords: ['parrot', 'kali', 'windows', 'wsl2', 'pi5', 'airgeddon', 'wifite', 'wifite1', 'wifite2', 'wifite3', 'wifit3', 'pixiewps', 'wifi', 'wireless', 'dingo'],
  },
  {
    id: 'wifit3-native-windows',
    name: 'Dingo Wifit3 (Native Windows USB)',
    osRepo: 'kali-parrot',
    kaliEquivalent: 'Wifit3 / Wifite 3 (derv82/wifit3)',
    kaliDomain: 'Wireless Attacks',
    parrotEquivalent: 'Wifit3 Cross-Platform USB Auditor',
    parrotDomain: 'Wireless Auditing',
    windowsSupport: 'native',
    windowsNote: 'Native Windows 10/11 support via prebuilt wifit3-windows-x64.exe or Python 3 (uv run wifit3) + PyUSB + Zadig WinUSB driver. Works directly with supported USB Wi-Fi adapters (AR9271, MT7921AU / Panda PAU0F AXE3000, RTL8812AU) — no WSL2 or NDIS monitor-mode driver needed.',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary: 'Cross-platform pure-Python 3 rewrite of Wifite (derv82/wifit3) that talks directly to supported USB Wi-Fi adapters in userland via PyUSB/WinUSB on Windows 10/11, Kali Linux, Parrot OS, macOS, and Raspberry Pi 5.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['wifit3', 'wifit3-windows-x64.exe', 'wifite3'],
    pi5AptPackages: ['python3', 'libusb-1.0-0'],
    parrotAptPackages: ['python3', 'libusb-1.0-0'],
    cliStarterCommand: 'wifit3 --help',
    keywords: ['windows', 'native', 'wifite', 'wifite3', 'wifit3', 'derv82', 'pyusb', 'winusb', 'zadig', 'mt7921au', 'pau0f', 'ar9271', 'rtl8812au', 'kali', 'parrot', 'pi5', 'usb', 'wifi', 'wireless'],
  },

  // --- Dedicated Windows OS-Only Tools & Hardware Drivers ---
  {
    id: 'win-sysinternals-suite',
    name: 'Platypus Sysinternals-Watch',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows-only Microsoft Sysinternals Suite (install via winget or Microsoft Docs).',
    tabId: 'defense',
    category: 'Forensics & Reverse',
    summary:
      'Microsoft Sysinternals Suite: Process Explorer, Autoruns, Process Monitor (Procmon), TCPView, and Sigcheck for live Windows triage and persistence hunting.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['procexp.exe', 'autoruns.exe', 'procmon.exe', 'sigcheck.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'winget install --id Microsoft.Sysinternals.Suite -e',
    keywords: ['windows', 'sysinternals', 'procexp', 'autoruns', 'procmon', 'tcpview', 'sigcheck', 'triage', 'microsoft', 'persistence'],
  },
  {
    id: 'win-defender-powershell-hardening',
    name: 'Gator Defender-Shield (Win11)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Built into Windows 10/11 via PowerShell & Microsoft Defender CLI.',
    tabId: 'defense',
    category: 'Defense & Privacy',
    summary:
      'Audits Microsoft Defender status, Controlled Folder Access, Windows Firewall rules, BitLocker encryption, and PowerShell Script Block Logging directly on Windows.',
    requiredPermissions: ['scriptExecution'],
    probeBinaries: ['powershell.exe', 'mpcmdrun.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,IoavProtectionEnabled',
    keywords: ['windows', 'defender', 'firewall', 'powershell', 'bitlocker', 'hardening', 'mpcmdrun', 'win11', 'win10', 'security'],
  },
  {
    id: 'win-eventlog-hayabusa-kape',
    name: 'Dingo Event-Hunter (EVTX)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows EVTX forensics (wevtutil built-in; Hayabusa, KAPE & Zimmerman Tools on Windows).',
    tabId: 'captures',
    category: 'Forensics & Reverse',
    summary:
      'Inspects Windows Event Logs (EVTX), Sysmon telemetry, KAPE artifact collections, and Eric Zimmerman / Hayabusa Sigma threat-hunting timelines.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['wevtutil.exe', 'evtxecmd.exe', 'hayabusa.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'wevtutil el | Select-Object -First 20',
    keywords: ['windows', 'evtx', 'sysmon', 'event log', 'kape', 'hayabusa', 'zimmerman', 'chainsaw', 'dfir', 'forensics', 'sigma'],
  },
  {
    id: 'win-ad-bloodhound-sharphound',
    name: 'Wombat SharpHound-Audit (AD)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows-native Active Directory assessment using RSAT, PingCastle & SharpHound.',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary:
      'Authorized Active Directory security posture checks with PingCastle, Windows RSAT tools, dsquery, nltest, and SharpHound graph collectors.',
    requiredPermissions: ['networkAccess', 'externalToolLaunches'],
    probeBinaries: ['pingcastle.exe', 'dsquery.exe', 'nltest.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'nltest /dsgetdc:',
    keywords: ['windows', 'active directory', 'rsat', 'pingcastle', 'sharphound', 'bloodhound', 'nltest', 'dsquery', 'domain', 'kerberos'],
  },
  {
    id: 'win-usbipd-wsl-bridge',
    name: 'Platypus USB-Bridge (usbipd-win)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows 10/11 service bridging physical USB adapters straight into WSL2 Kali Linux.',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Attaches USB Wi-Fi adapters (RTL8812AU/MT7612U), Ubertooth One, SDRs, and NFC readers from Windows 10/11 directly into WSL2 Kali/Ubuntu for raw kernel access.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['usbipd.exe', 'wsl.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'usbipd list',
    keywords: ['windows', 'usbipd', 'usbipd-win', 'wsl', 'wsl2', 'passthrough', 'usb', 'driver', 'bridge', 'kali'],
  },
  {
    id: 'win-native-desktop-launcher',
    name: 'PlatyPi Native Windows Desktop App',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Dedicated Windows PlatyPi.exe chromeless app window with online sync, shortcuts & tray kit.',
    tabId: 'flash-drive',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Packages PlatyPi as a native Windows desktop window (PlatyPi.exe + Electron tray/NSIS kit) with online server checks, shortcuts, and USB COM detection.',
    requiredPermissions: ['filesystemWrites', 'scriptExecution'],
    probeBinaries: ['msedge.exe', 'powershell.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'Start-Process PlatyPi.exe',
    keywords: ['windows', 'exe', 'desktop', 'native', 'launcher', 'electron', 'nsis', 'tray', 'shortcut', 'msedge', 'platypi.exe'],
  },
  {
    id: 'win-driver-npcap-capture',
    name: 'Wombat Npcap Packet-Driver (Win)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Required Windows kernel driver for Wireshark, TShark, Nmap & live packet capture.',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Signed Nmap Project Npcap Windows kernel capture driver enabling raw Ethernet, loopback, and Wi-Fi frame capture for Wireshark, TShark, and Nmap.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['npcap', 'wpcap.dll'],
    pi5AptPackages: [],
    cliStarterCommand: 'winget install --id Insecure.Npcap -e',
    keywords: ['windows', 'driver', 'npcap', 'winpcap', 'wpcap', 'packet capture', 'wireshark', 'tshark', 'nmap', 'kernel'],
  },
  {
    id: 'win-driver-zadig-winusb',
    name: 'Koala Zadig WinUSB-Binder (SDR)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows-only WinUSB/libusbK driver installer for Wifit3 (Wifite 3) USB Wi-Fi adapters, RTL-SDR, HackRF & Ubertooth.',
    tabId: 'drivers',
    category: 'RF & Wireless',
    summary:
      'Replaces generic Windows USB drivers with WinUSB or libusbK so Wifit3 (native Windows USB Wi-Fi adapters such as AR9271, MT7921AU / Panda PAU0F, RTL8812AU), RTL-SDR Blog V3/V4, HackRF One, Ubertooth One, and DFU bootloaders work natively.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['zadig.exe', 'pnputil.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'winget install --id akeo.ie.Zadig -e',
    keywords: ['windows', 'driver', 'zadig', 'winusb', 'libusb', 'wifit3', 'wifite3', 'rtlsdr', 'hackrf', 'ubertooth', 'sdr', 'dfu'],
  },
  {
    id: 'win-driver-usb-serial-pack',
    name: 'Wombat COM-Port Driver Pack (Win)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Windows VCP serial drivers: CP210x, CH340/CH341/CH9102, FTDI CDM & Prolific PL2303.',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Installs and verifies official signed Windows COM port drivers for Heltec T114, Biscuit/ESP32-S3, LilyGO T-Beam, Cisco console cables, and USB GPS dongles.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['pnputil.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'Get-PnpDevice -Class Ports | Format-Table Status,FriendlyName,InstanceId',
    keywords: ['windows', 'driver', 'com', 'serial', 'cp210x', 'ch340', 'ch341', 'ch9102', 'ftdi', 'pl2303', 'pnputil', 'heltec', 'esp32'],
  },
  {
    id: 'win-driver-wifi-ndis-pack',
    name: 'Platypus Alfa/MediaTek Wi-Fi Driver Pack',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Official signed Windows NDIS drivers for Alfa/Panda/MediaTek USB Wi-Fi & Intel AX210.',
    tabId: 'drivers',
    category: 'RF & Wireless',
    summary:
      'Guided Windows 10/11 NDIS driver setup for Realtek RTL8812AU/BU/14AU, MediaTek MT7612U/MT7921AU, Atheros AR9271, and Intel AX200/AX210/BE200 adapters.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['pnputil.exe', 'netsh.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'netsh wlan show drivers',
    keywords: ['windows', 'driver', 'wifi', 'ndis', 'alfa', 'rtl8812au', 'rtl8812bu', 'mt7612u', 'mt7921au', 'ar9271', 'ax210', 'netsh'],
  },
  {
    id: 'win-driver-rpimager-win',
    name: 'PlatyPi Raspberry Pi Imager (Win)',
    osRepo: 'windows',
    windowsSupport: 'windows-only',
    windowsNote: 'Official Windows microSD/NVMe/USB flasher for writing PlatyPi OS images to Pi 5.',
    tabId: 'flash-drive',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Writes Raspberry Pi 5 OS images (microSD, SSD, NVMe) cleanly from Windows 10/11 with pre-seeded Wi-Fi, SSH, and hostname customization.',
    requiredPermissions: ['filesystemWrites', 'externalToolLaunches'],
    probeBinaries: ['rpi-imager.exe'],
    pi5AptPackages: [],
    cliStarterCommand: 'winget install --id RaspberryPiFoundation.RaspberryPiImager -e',
    keywords: ['windows', 'imager', 'raspberry pi', 'microsd', 'nvme', 'flash', 'sd card', 'pi5', 'win32', 'winget'],
  },

  // --- StrykerOSS (Android Open-Source Mobile Security Suite — github.com/stryker-project/StrykerOSS, GPLv3) ---
  {
    id: 'stryker-core-engine',
    name: 'StrykerOSS Core Manager',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Debian arm64 Container / Docker / QEMU Engine',
    kaliDomain: 'System & Environment',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Android app engine (github.com/zalexdev/strykerapp — Debian/Docker/QEMU). On desktop, use WSL2 or linked Pi 5 SSH bridge.',
    tabId: 'control-center',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Controls StrykerOSS Android (github.com/zalexdev/strykerapp) background Linux engines (rooted Debian/Docker container stack or rootless mode), SSH bridge, and core diagnostic logs.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['adb', 'ssh', 'qemu-system-aarch64'],
    pi5AptPackages: ['adb', 'openssh-client', 'qemu-system-arm'],
    cliStarterCommand: 'adb devices -l',
    keywords: ['stryker', 'strykeross', 'strykerapp', 'android', 'docker', 'debian', 'chroot', 'qemu', 'uml', 'rootless', 'core', 'ssh', 'zalexdev', 'gplv3'],
  },
  {
    id: 'stryker-nmap-scanner',
    name: 'StrykerOSS Nmap & LAN Discovery',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Nmap & Local Subnet Host Mapper',
    kaliDomain: 'Information Gathering',
    windowsSupport: 'native',
    windowsNote: 'Nmap runs natively on Windows/Linux/Pi 5 and inside StrykerOSS on Android.',
    tabId: 'defense',
    category: 'Web & Recon',
    summary:
      'Maps active hosts, open TCP/UDP ports, and OS/service banners across your authorized local subnet from Android or Pi 5.',
    requiredPermissions: ['networkAccess'],
    probeBinaries: ['nmap'],
    pi5AptPackages: ['nmap'],
    cliStarterCommand: 'nmap --version && nmap -sn 127.0.0.1',
    keywords: ['stryker', 'strykeross', 'android', 'nmap', 'lan', 'discovery', 'ports', 'subnet', 'recon'],
  },
  {
    id: 'stryker-wifi-scanner',
    name: 'StrykerOSS Wi-Fi Networks Scanner',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'iwlist / airodump-ng Passive Survey',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'linux-only',
    windowsNote: 'Uses Android/Linux wireless interfaces or external monitor-mode USB Wi-Fi adapters.',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary:
      'Scans nearby 2.4/5/6 GHz SSIDs, BSSIDs, security encryption types, channels, and signal strength from StrykerOSS mobile wireless adapters.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['iw', 'nmcli', 'airodump-ng'],
    pi5AptPackages: ['iw', 'aircrack-ng', 'wireless-tools'],
    cliStarterCommand: 'iw dev',
    keywords: ['stryker', 'strykeross', 'android', 'wifi', 'scanner', 'ssid', 'bssid', 'channel', 'monitor'],
  },
  {
    id: 'stryker-handshake-mgr',
    name: 'StrykerOSS Handshake Manager',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'hcxdumptool / aircrack-ng Vault',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Exported .cap/.pcapng files can be inspected in Wireshark on Windows; live capture needs Linux/Android/Pi 5.',
    tabId: 'captures',
    category: 'RF & Wireless',
    summary:
      'Organizes, renames, validates, and exports authorized WPA/WPA2/PMKID capture files for offline audit verification in Wireshark or Hashcat.',
    requiredPermissions: ['filesystemWrites', 'deviceAccess'],
    probeBinaries: ['tshark', 'aircrack-ng'],
    pi5AptPackages: ['tshark', 'aircrack-ng'],
    cliStarterCommand: 'aircrack-ng --help | head -n 5',
    keywords: ['stryker', 'strykeross', 'android', 'handshake', 'wpa', 'wpa2', 'pmkid', 'pcap', 'cap', 'export'],
  },
  {
    id: 'stryker-wps-auditor',
    name: 'StrykerOSS WPS Posture Auditor',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Reaver / Bully / PixieWPS Lab Audit',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'linux-only',
    windowsNote: 'Requires Linux/Android monitor-mode Wi-Fi hardware; strictly for owned router WPS hardening checks.',
    tabId: 'defense',
    category: 'RF & Wireless',
    summary:
      'Audits whether owned lab routers still expose vulnerable Wi-Fi Protected Setup (WPS/Pixie Dust) modes so they can be disabled and hardened.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['reaver', 'wash', 'iw'],
    pi5AptPackages: ['reaver', 'pixiewps', 'iw'],
    cliStarterCommand: 'wash -h 2>&1 | head -n 5',
    keywords: ['stryker', 'strykeross', 'android', 'wps', 'pixie dust', 'pin', 'router', 'audit', 'hardening'],
  },
  {
    id: 'stryker-nuclei-web',
    name: 'StrykerOSS Nuclei & Web Scanner',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Nuclei Template Scanner',
    kaliDomain: 'Web Application Analysis',
    windowsSupport: 'native',
    windowsNote: 'Nuclei ships native Windows/Linux/ARM64 binaries and runs inside StrykerOSS on Android.',
    tabId: 'bounty',
    category: 'Web & Recon',
    summary:
      'Runs fast, template-based passive security header and misconfiguration checks against authorized web apps and lab APIs.',
    requiredPermissions: ['networkAccess'],
    probeBinaries: ['nuclei', 'curl'],
    pi5AptPackages: ['curl', 'nuclei'],
    cliStarterCommand: 'nuclei -version 2>&1 || curl --version | head -n 1',
    keywords: ['stryker', 'strykeross', 'android', 'nuclei', 'web', 'scanner', 'templates', 'headers', 'bounty'],
  },
  {
    id: 'stryker-hydra-audit',
    name: 'StrykerOSS Hydra Auth Auditor',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'THC-Hydra Credential Resilience Check',
    kaliDomain: 'Password Attacks',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Run via StrykerOSS on Android, WSL2, or linked Pi 5 against authorized lab services only.',
    tabId: 'terminal',
    category: 'Web & Recon',
    summary:
      'Checks default-password resilience across SSH, FTP, and HTTP lab endpoints you explicitly own and manage.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['hydra'],
    pi5AptPackages: ['hydra'],
    cliStarterCommand: 'hydra -h 2>&1 | head -n 5',
    keywords: ['stryker', 'strykeross', 'android', 'hydra', 'auth', 'ssh', 'ftp', 'http', 'password', 'audit'],
  },
  {
    id: 'stryker-msf-console',
    name: 'StrykerOSS Metasploit Framework',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Metasploit Framework (msfconsole)',
    kaliDomain: 'Exploitation Tools',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Runs inside StrykerOSS Debian/QEMU on Android, WSL2, or linked Pi 5.',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary:
      'Integrates Metasploit Framework validation modules for controlled vulnerability verification inside authorized home/lab environments.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['msfconsole'],
    pi5AptPackages: ['metasploit-framework'],
    cliStarterCommand: 'msfconsole --version',
    keywords: ['stryker', 'strykeross', 'android', 'metasploit', 'msfconsole', 'validation', 'lab', 'cve'],
  },
  {
    id: 'stryker-searchsploit',
    name: 'StrykerOSS SearchSploit DB',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Exploit-DB Offline Search (searchsploit)',
    kaliDomain: 'Vulnerability Analysis',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Runs offline in StrykerOSS on Android, Linux/Pi 5, or WSL2.',
    tabId: 'defense',
    category: 'Web & Recon',
    summary:
      'Searches offline Exploit-DB advisories and CVE remediation references with zero cloud dependency during field audits.',
    requiredPermissions: [],
    probeBinaries: ['searchsploit'],
    pi5AptPackages: ['exploitdb'],
    cliStarterCommand: 'searchsploit --help | head -n 5',
    keywords: ['stryker', 'strykeross', 'android', 'searchsploit', 'exploitdb', 'cve', 'offline', 'advisory'],
  },
  {
    id: 'stryker-ble-scanner',
    name: 'StrykerOSS Bluetooth LE Toolkit',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'BlueZ / Bleak BLE Scanner & GATT Audit',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Use Android BLE in StrykerOSS, or PlatyPi Complete BLE Tool Suite on Windows/Linux/Pi 5.',
    tabId: 'ble-audio',
    category: 'RF & Wireless',
    summary:
      'Scans nearby Bluetooth Low Energy advertisements and inspects authorized GATT services directly from StrykerOSS on Android.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['bluetoothctl', 'hcitool'],
    pi5AptPackages: ['bluez', 'bluez-tools'],
    cliStarterCommand: 'bluetoothctl --version',
    keywords: ['stryker', 'strykeross', 'android', 'ble', 'bluetooth', 'gatt', 'bluez', 'beacon', 'scanner'],
  },
  {
    id: 'stryker-whisperpair-audit',
    name: 'StrykerOSS WhisperPair Auditor',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'BLE Fast Pair Exposure Audit (CVE-2025-36911)',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Use StrykerOSS (github.com/zalexdev/strykerapp) on Android or PlatyPi Complete BLE Tool Suite to audit owned headphones.',
    tabId: 'ble-audio',
    category: 'RF & Wireless',
    summary:
      'Defensive security research check from StrykerOSS for identifying Google Fast Pair / Bluetooth LE pairing exposure (CVE-2025-36911) on audio devices you own so firmware can be updated.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['bluetoothctl', 'btmon'],
    pi5AptPackages: ['bluez', 'bluez-tools'],
    cliStarterCommand: 'bluetoothctl --version',
    keywords: ['stryker', 'strykeross', 'strykerapp', 'android', 'whisperpair', 'fast pair', 'cve-2025-36911', 'ble', 'bluetooth', 'audio', 'audit'],
  },
  {
    id: 'stryker-geomac-changer',
    name: 'StrykerOSS GeoMAC / MAC Changer',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'macchanger Privacy Randomizer',
    kaliDomain: 'Privacy & Anonymity',
    windowsSupport: 'linux-only',
    windowsNote: 'Linux/Android interface MAC randomization tool (rooted Android or Pi 5).',
    tabId: 'tor',
    category: 'Defense & Privacy',
    summary:
      'Randomizes or resets network interface MAC addresses to reduce passive probe-request tracking across public Wi-Fi.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['macchanger', 'ip'],
    pi5AptPackages: ['macchanger', 'iproute2'],
    cliStarterCommand: 'ip -brief link',
    keywords: ['stryker', 'strykeross', 'android', 'geomac', 'macchanger', 'spoof', 'randomize', 'privacy'],
  },
  {
    id: 'stryker-usb-hid-arsenal',
    name: 'StrykerOSS USB / HID Arsenal',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'USB Gadget / BadUSB Lab Diagnostics',
    kaliDomain: 'Hardware Hacking',
    windowsSupport: 'linux-only',
    windowsNote: 'Requires Android Linux USB gadget kernel support or Raspberry Pi 5 USB-C OTG gadget mode.',
    tabId: 'hardware',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Authorized USB gadget and HID keystroke-defense test harness for auditing workstation USB lockouts and endpoint policy.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['lsusb', 'adb'],
    pi5AptPackages: ['usbutils'],
    cliStarterCommand: 'lsusb',
    keywords: ['stryker', 'strykeross', 'android', 'hid', 'badusb', 'rubber ducky', 'usb', 'gadget', 'otg'],
  },
  {
    id: 'stryker-vnc-terminal',
    name: 'StrykerOSS Terminal & VNC Desktop',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'Termux/NeoTerm Bridge & XServer VNC',
    kaliDomain: 'System & Environment',
    windowsSupport: 'native',
    windowsNote: 'Connect from Windows/macOS via any VNC client or SSH terminal to your Android device or Pi 5.',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary:
      'Interactive shell bridge and optional graphical VNC/XServer desktop session into the StrykerOSS Debian environment.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['bash', 'ssh', 'vncserver'],
    pi5AptPackages: ['openssh-client', 'tigervnc-standalone-server'],
    cliStarterCommand: 'uname -a && whoami',
    keywords: ['stryker', 'strykeross', 'android', 'terminal', 'vnc', 'xserver', 'neoterm', 'shell', 'desktop'],
  },
  {
    id: 'stryker-wordlists-mgr',
    name: 'StrykerOSS Wordlists Manager',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'SecLists & Custom Dictionary Manager',
    kaliDomain: 'Password Attacks',
    windowsSupport: 'native',
    windowsNote: 'Text wordlists and custom dictionary generation run natively on Windows, Linux, Pi 5, and Android.',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary:
      'Downloads, generates, edits, and organizes custom audit dictionaries shared between StrykerOSS and PlatyPi CLI labs.',
    requiredPermissions: ['filesystemWrites'],
    probeBinaries: ['wc', 'grep'],
    pi5AptPackages: ['seclists', 'coreutils'],
    cliStarterCommand: 'ls -lh ~/wordlists 2>/dev/null || echo "No local ~/wordlists yet"',
    keywords: ['stryker', 'strykeross', 'android', 'wordlists', 'dictionary', 'seclists', 'rockyou', 'manager'],
  },
  {
    id: 'stryker-monitorer',
    name: 'Stryker Monitorer (4-in-1 Wi-Fi)',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'stryker-project/monitorer Chipset Tool',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'linux-only',
    windowsNote: 'Android/Linux helper for USB Wi-Fi chipset IDs, monitor mode toggling, and .ko kernel modules.',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Companion 4-in-1 utility checking Wi-Fi chipset compatibility, toggling monitor mode, managing kernel modules (.ko), and identifying USB adapters.',
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    probeBinaries: ['iw', 'lsusb', 'lsmod'],
    pi5AptPackages: ['iw', 'usbutils', 'kmod'],
    cliStarterCommand: 'iw list | grep -E "monitor|Band" | head -n 12',
    keywords: ['stryker', 'strykeross', 'monitorer', 'android', 'wifi', 'monitor mode', 'ko', 'kernel module', 'chipset'],
  },
  {
    id: 'stryker-simpleusb',
    name: 'Stryker SimpleUSB Inspector',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'stryker-project/simpleusb OTG Lister',
    kaliDomain: 'Hardware Hacking',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Android/Linux OTG USB architecture & chipset inspector; use Device Manager / usbipd on Windows.',
    tabId: 'hardware',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Lightweight helper utility exposing connected USB OTG device architectures, VID:PID descriptors, and chipset hints.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['lsusb', 'usb-devices'],
    pi5AptPackages: ['usbutils'],
    cliStarterCommand: 'lsusb -t',
    keywords: ['stryker', 'strykeross', 'simpleusb', 'android', 'usb', 'otg', 'vid', 'pid', 'chipset'],
  },
  {
    id: 'stryker-megacut',
    name: 'Stryker MegaCut LAN Guard',
    osRepo: 'stryker-oss',
    kaliEquivalent: 'stryker-project/megacut LAN Utility',
    kaliDomain: 'Defense & Privacy',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Python LAN inventory & connection management tool for authorized local test segments.',
    tabId: 'defense',
    category: 'Defense & Privacy',
    summary:
      'Python-based local network device discovery and connection-control study tool for auditing segmentation on owned Wi-Fi LANs.',
    requiredPermissions: ['networkAccess'],
    probeBinaries: ['python3', 'ip'],
    pi5AptPackages: ['python3', 'iproute2'],
    cliStarterCommand: 'ip neigh show',
    keywords: ['stryker', 'strykeross', 'megacut', 'android', 'python', 'lan', 'arp', 'devices', 'network'],
  },

  // --- Android OS Mobile & Companion Tool Suite (Rootless, Termux, OTG & ADB) ---
  {
    id: 'android-termux-shell',
    name: 'Termux Linux Environment',
    osRepo: 'android',
    kaliEquivalent: 'Android POSIX Terminal & pkg Manager',
    kaliDomain: 'System & Environment',
    windowsSupport: 'native',
    windowsNote: 'Connect from Windows/Linux via SSH (port 8022) or ADB shell into your Android Termux runtime.',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary:
      'Open-source Android terminal emulator providing a local Linux userland (Python, Node, OpenSSH, Git, Nmap) with zero root required.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['adb', 'ssh', 'python3'],
    pi5AptPackages: ['adb', 'openssh-client'],
    cliStarterCommand: 'adb shell pm list packages com.termux',
    keywords: ['android', 'termux', 'shell', 'linux', 'ssh', 'rootless', 'f-droid', 'cli'],
  },
  {
    id: 'android-termux-api',
    name: 'Termux:API Sensor Bridge',
    osRepo: 'android',
    kaliEquivalent: 'termux-location / termux-wifi-scaninfo',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Bridges live Android GPS, Wi-Fi scan info, battery, and notifications directly to PlatyPiOS.',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary:
      'Exposes phone hardware sensors (GPS/GNSS, Wi-Fi scan results, battery, vibrator, TTS) safely to Termux scripts and PlatyPiOS.',
    requiredPermissions: ['deviceAccess', 'networkAccess'],
    probeBinaries: ['termux-location', 'termux-wifi-scaninfo'],
    pi5AptPackages: ['adb'],
    cliStarterCommand: 'termux-wifi-scaninfo',
    keywords: ['android', 'termux-api', 'gps', 'wifi', 'sensors', 'battery', 'bridge'],
  },
  {
    id: 'android-termux-usb',
    name: 'Termux:USB OTG Passthrough',
    osRepo: 'android',
    kaliEquivalent: 'Rootless libusb OTG File Descriptor Bridge',
    kaliDomain: 'Hardware Hacking',
    windowsSupport: 'linux-only',
    windowsNote: 'Android-specific OTG USB permission bridge; use usbipd-win on Windows hosts instead.',
    tabId: 'drivers',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Passes external USB OTG adapters (Ubertooth One, RTL-SDR, HackRF, nRF52840, Heltec T114) into rootless Termux CLI tools.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['termux-usb', 'lsusb'],
    pi5AptPackages: ['usbutils', 'libusb-1.0-0'],
    cliStarterCommand: 'termux-usb -l',
    keywords: ['android', 'termux-usb', 'otg', 'libusb', 'sdr', 'ubertooth', 'usb', 'adapter'],
  },
  {
    id: 'android-adb-wireless',
    name: 'ADB Wireless Debugging Bridge',
    osRepo: 'android',
    kaliEquivalent: 'Android Debug Bridge (adb over TCP/TLS)',
    kaliDomain: 'System & Environment',
    windowsSupport: 'native',
    windowsNote: 'Works natively on Windows, Linux, macOS, and Pi 5 using platform-tools adb.',
    tabId: 'control-center',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Pairs and links Android 11+ phones over Wi-Fi or USB so PlatyPiOS can verify StrykerOSS status, pull logs, and push kits.',
    requiredPermissions: ['deviceAccess', 'networkAccess'],
    probeBinaries: ['adb'],
    pi5AptPackages: ['adb'],
    cliStarterCommand: 'adb devices -l',
    keywords: ['android', 'adb', 'wireless debugging', 'pair', 'bridge', 'usb', 'stryker'],
  },
  {
    id: 'android-shizuku-bridge',
    name: 'Shizuku Elevated API Bridge',
    osRepo: 'android',
    kaliEquivalent: 'Rootless ADB-Backed System API Daemon',
    kaliDomain: 'System & Environment',
    windowsSupport: 'native',
    windowsNote: 'Activate once via Wireless Debugging or desktop ADB; grants apps controlled system API access without root.',
    tabId: 'control-center',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Lets authorized Android security apps (like rootless managers and packet tools) invoke elevated Android APIs safely via ADB.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['adb'],
    pi5AptPackages: ['adb'],
    cliStarterCommand: 'adb shell sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh',
    keywords: ['android', 'shizuku', 'rootless', 'adb', 'api', 'daemon', 'permissions'],
  },
  {
    id: 'android-nethunter-rootless',
    name: 'Kali NetHunter Rootless / KeX',
    osRepo: 'android',
    kaliEquivalent: 'Kali NetHunter CHROOT + VNC KeX Desktop',
    kaliDomain: 'System & Environment',
    windowsSupport: 'wsl-or-pi5',
    windowsNote: 'Android companion ARM64 Kali userland; connect desktop view with any VNC/KeX client.',
    tabId: 'terminal',
    category: 'CLI & Automation',
    summary:
      'Runs full Kali Linux ARM64 packages inside proot on unrooted Android phones with optional KeX desktop graphics.',
    requiredPermissions: ['externalToolLaunches'],
    probeBinaries: ['nh', 'adb'],
    pi5AptPackages: ['tigervnc-viewer', 'adb'],
    cliStarterCommand: 'nh -r whoami',
    keywords: ['android', 'nethunter', 'kali', 'kex', 'proot', 'rootless', 'arm64', 'vnc'],
  },
  {
    id: 'android-nrf-connect',
    name: 'nRF Connect for Mobile (BLE)',
    osRepo: 'android',
    kaliEquivalent: 'BLE Advertisement & GATT Client Inspector',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'native',
    windowsNote: 'Pairs with Nordic nRF Connect Desktop on Windows/Linux/macOS or PlatyPi Complete BLE Tool Suite.',
    tabId: 'ble-audio',
    category: 'RF & Wireless',
    summary:
      'Gold-standard Android BLE scanner, advertisement parser, DFU updater, and GATT read/notify inspector for owned peripherals.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['adb'],
    pi5AptPackages: ['bluez'],
    cliStarterCommand: 'adb shell pm list packages no.nordicsemi.android.mcp',
    keywords: ['android', 'nrf', 'nrf connect', 'ble', 'gatt', 'dfu', 'bluetooth', 'nordic'],
  },
  {
    id: 'android-wigle-wardrive',
    name: 'WiGLE WiFi Wardriving Logger',
    osRepo: 'android',
    kaliEquivalent: 'Passive GPS + Wi-Fi/BLE/Cell Survey App',
    kaliDomain: 'Wireless Attacks',
    windowsSupport: 'native',
    windowsNote: 'Export CSV/KML logs from Android and import directly into PlatyPi Radar & Wardrive Vault.',
    tabId: 'radar',
    category: 'RF & Wireless',
    summary:
      'Maps nearby Wi-Fi APs (2.4/5/6 GHz), Bluetooth beacons, and cell towers tagged with live phone GPS coordinates.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['adb'],
    pi5AptPackages: ['adb'],
    cliStarterCommand: 'adb shell pm list packages net.wigle.wigleandroid',
    keywords: ['android', 'wigle', 'wardrive', 'gps', 'wifi', 'ble', 'csv', 'kml'],
  },
  {
    id: 'android-pcapdroid',
    name: 'PCAPdroid Traffic Monitor',
    osRepo: 'android',
    kaliEquivalent: 'No-Root VPN-API PCAP Capture & TLS Inspector',
    kaliDomain: 'Sniffing & Spoofing',
    windowsSupport: 'native',
    windowsNote: 'Streams live PCAP over HTTP/UDP straight into Wireshark on Windows, Linux, or Pi 5.',
    tabId: 'captures',
    category: 'Packet & Crypto',
    summary:
      'Captures per-app network packets on unrooted Android via local VPNService and exports standard .pcap files for Wireshark.',
    requiredPermissions: ['networkAccess', 'filesystemWrites'],
    probeBinaries: ['tshark', 'adb'],
    pi5AptPackages: ['tshark', 'wireshark'],
    cliStarterCommand: 'adb shell pm list packages com.emanuelef.remote_capture',
    keywords: ['android', 'pcapdroid', 'pcap', 'wireshark', 'no-root', 'capture', 'network', 'privacy'],
  },
  {
    id: 'android-usb-serial-otg',
    name: 'Android USB Serial / UART Terminal',
    osRepo: 'android',
    kaliEquivalent: 'CDC-ACM / CP210x / CH340 Field Console',
    kaliDomain: 'Hardware Hacking',
    windowsSupport: 'native',
    windowsNote: 'Complements PlatyPi Web Serial console for Heltec T114, ESP32, PandwaRF, and Flipper Zero.',
    tabId: 'hardware',
    category: 'Pi 5 OS & Hardware',
    summary:
      'Connects Android USB-C OTG directly to microcontrollers, Meshtastic nodes, routers, and UART debug headers in the field.',
    requiredPermissions: ['deviceAccess'],
    probeBinaries: ['adb', 'picocom'],
    pi5AptPackages: ['picocom', 'screen'],
    cliStarterCommand: 'adb shell ls -l /dev/ttyUSB* /dev/ttyACM* 2>/dev/null || echo "No OTG serial tty exposed"',
    keywords: ['android', 'serial', 'uart', 'otg', 'heltec', 'esp32', 'meshtastic', 'ch340', 'cp210x'],
  },
];

export const PLATYPI_KEYBOARD_SHORTCUTS: PlatyPiKeyboardShortcut[] = [
  { keys: 'Ctrl + K / Cmd + K', action: 'Open All Tools Launcher & Live Binary Probe', scope: 'Global' },
  { keys: 'Alt + A', action: 'Open Accessibility & Keyboard Settings Center', scope: 'Global' },
  { keys: 'Tab (from top)', action: 'Reveal & activate "Skip to main content" link', scope: 'Global' },
  { keys: 'Alt + 1 … Alt + 9', action: 'Jump directly to Cockpit, Radar, Captures, Audio, Defense, Arena, Kali CLI, Tor, or Pi 5 OS', scope: 'Global' },
  { keys: 'Left / Right / Home / End', action: 'Switch between all 8 Gotchi companions or modal tabs', scope: 'Tablists' },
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
    case 'windows':
      return 'Windows OS';
    case 'stryker-oss':
      return 'StrykerOSS (Android)';
    case 'android':
      return 'Android OS';
    default:
      return 'PlatyPiOS Core';
  }
}

export const WINDOWS_TOOL_SUPPORT_BY_ID: Record<
  string,
  { tier: WindowsSupportTier; note: string }
> = {
  'gotchi-cockpit': {
    tier: 'native',
    note: 'Built-in Windows desktop UI (vcgencmd GPU temp probe is Pi 5 only).',
  },
  'rf-radar-skymap': {
    tier: 'wsl-or-pi5',
    note: 'Web UI & RTL-SDR/HackRF work on Windows; iw/airmon-ng require WSL2 or Pi 5.',
  },
  'discoveries-sniffer-vault': {
    tier: 'wsl-or-pi5',
    note: 'Vault UI & TShark (Npcap) work on Windows; hcxdumptool requires Linux or Pi 5.',
  },
  'wireshark-tshark-bridge': {
    tier: 'native',
    note: 'Official native Wireshark & TShark on Windows (install Npcap for live capture).',
  },
  'hashcat-john-exporter': {
    tier: 'native',
    note: 'Native Windows Hashcat & John builds supported; .hc22000 exports run built-in.',
  },
  'ble-audio-monitor': {
    tier: 'linux-only',
    note: 'Depends on Linux BlueZ & ALSA stack (Web Audio FFT works in browser).',
  },
  'heltec-t114-uf2-flasher': {
    tier: 'wsl-or-pi5',
    note: 'UF2 mass-storage flashing works on Windows; BlueZ btattach needs Linux/Pi 5.',
  },
  'ubertooth-one-ble-lab': {
    tier: 'wsl-or-pi5',
    note: 'Run Ubertooth libusb capture via WSL2 (usbipd) or a linked Pi 5.',
  },
  'biscuit-wardriver-suite': {
    tier: 'wsl-or-pi5',
    note: 'COM serial & WiGLE CSV import work on Windows; Kismet/gpsd run in WSL2 or Pi 5.',
  },
  'defense-osint-suite': {
    tier: 'native',
    note: 'Built-in DNS/RDAP/OSINT checks & OpenSSL work on Windows (ufw is Linux only).',
  },
  'tassie-bug-bounty-hub': {
    tier: 'native',
    note: 'Full built-in CVSS v3.1 & Scope workbench runs natively in the Windows app.',
  },
  'pvp-cyber-arena': {
    tier: 'native',
    note: 'Runs natively inside the Windows desktop app.',
  },
  'kali-cli-terminal': {
    tier: 'native',
    note: 'Works with PowerShell, Git Bash, Python 3, Node.js & Nmap (Kali tools via WSL2).',
  },
  'tor-privacy-router': {
    tier: 'wsl-or-pi5',
    note: 'Tor SOCKS5 works natively on Windows; AnonSurf transproxy needs Linux/Pi 5.',
  },
  'hardware-driver-manager': {
    tier: 'linux-only',
    note: 'Uses Linux lsusb/lspci/dmesg/iw probes; use Windows Device Manager locally.',
  },
  'script-assistant-studio': {
    tier: 'native',
    note: 'PowerShell, Python 3, Node.js & llama.cpp all run natively on Windows.',
  },
  'wardrive-api-keys': {
    tier: 'native',
    note: 'Built-in local key vault works natively in the Windows desktop app.',
  },
  'pi5-os-flasher-studio': {
    tier: 'wsl-or-pi5',
    note: 'Image & kit downloads work on Windows; flash microSD with Raspberry Pi Imager or WSL2.',
  },
  'pi5-standalone-executable-kit': {
    tier: 'linux-only',
    note: 'Targets Linux ARM64 & systemd kiosk runtime on Raspberry Pi 5.',
  },
  'system-control-center': {
    tier: 'native',
    note: 'Built-in Windows desktop Control Center & online release checker.',
  },
  'model-vault-planner': {
    tier: 'native',
    note: 'Native Windows llama.cpp & SHA-256 verification supported.',
  },
  'permission-safe-mode-center': {
    tier: 'native',
    note: 'Built-in permission & Safe Mode policy guard inside the Windows app.',
  },
  'subghz-sdr-inspector': {
    tier: 'native',
    note: 'Native Windows RTL-SDR, rtl_433 & HackRF builds work (with Zadig WinUSB driver).',
  },
  'network-scanner-audit': {
    tier: 'native',
    note: 'Official Nmap for Windows (+ Npcap) supported (arp-scan/masscan best in WSL2).',
  },
  'user-guide-handbook': {
    tier: 'native',
    note: 'Built-in interactive handbook inside the Windows app.',
  },
  'tutorials-arenas-handbook': {
    tier: 'native',
    note: 'Built-in interactive tutorials inside the Windows & Pi 5 app.',
  },
  'akademia-unified-campus': {
    tier: 'native',
    note: 'Full Akademia campus, quizzes & 6v6 lab UI run natively on Windows.',
  },
  'github-repo-agent-discovery': {
    tier: 'native',
    note: 'Native Windows Git, curl & Python 3 + built-in GitHub discovery panel.',
  },
  'kali-osint-scent-trail': {
    tier: 'native',
    note: 'Native Windows builds for Amass, Maltego & Python theHarvester/SpiderFoot.',
  },
  'kali-arp-billabong-sweep': {
    tier: 'wsl-or-pi5',
    note: 'Use WSL2 (mirrored networking) or linked Pi 5 for raw ARP sweeps.',
  },
  'kali-vuln-echidna-quill': {
    tier: 'native',
    note: 'Official native Windows Nuclei binary; Nikto/WPScan via Perl/Ruby or WSL2.',
  },
  'kali-vuln-outback-auditor': {
    tier: 'linux-only',
    note: 'Lynis audits Linux kernels; OpenVAS GVM requires Linux or Docker.',
  },
  'kali-web-gator-proxy': {
    tier: 'native',
    note: 'Official native Windows installers for Burp Suite, OWASP ZAP & mitmproxy.',
  },
  'kali-web-burrow-fuzzer': {
    tier: 'native',
    note: 'Official native Windows executables for Gobuster, Feroxbuster & ffuf.',
  },
  'kali-web-query-probe': {
    tier: 'native',
    note: 'SQLMap & WafW00f run natively on Windows via Python 3.',
  },
  'kali-pass-dingo-lockbreaker': {
    tier: 'wsl-or-pi5',
    note: 'Run THC-Hydra, Medusa & Ncrack via WSL2 or linked Pi 5.',
  },
  'kali-pass-lexicon-forge': {
    tier: 'wsl-or-pi5',
    note: 'SecLists wordlists work natively on Windows; crunch/cewl run best in WSL2 or Pi 5.',
  },
  'kali-exploit-venom-console': {
    tier: 'wsl-or-pi5',
    note: 'Best run in WSL2 or linked Pi 5 to avoid Windows Defender conflicts.',
  },
  'kali-ad-wombat-mapper': {
    tier: 'wsl-or-pi5',
    note: 'BloodHound & Impacket work on Windows; Responder/NetExec/Evil-WinRM best in WSL2.',
  },
  'kali-pivot-tunnel-burrow': {
    tier: 'native',
    note: 'Chisel & Ncat ship native Windows binaries (proxychains4 needs WSL2/Linux).',
  },
  'kali-wifi-air-prowler': {
    tier: 'linux-only',
    note: 'Requires Linux monitor-mode Wi-Fi kernel drivers (Pi 5 or Linux host).',
  },
  'kali-sniff-koala-stealth': {
    tier: 'wsl-or-pi5',
    note: 'Run via WSL2 (wired) or linked Pi 5 (Wi-Fi/BLE monitor & macchanger).',
  },
  'kali-rev-wombat-decompiler': {
    tier: 'native',
    note: 'Official native Windows Ghidra release (+ JDK); GDB via MinGW or WSL2.',
  },
  'kali-rev-wombat-firmware': {
    tier: 'native',
    note: 'Native Windows Radare2 & Rizin builds available (Binwalk best in WSL2).',
  },
  'kali-rev-apk-dissector': {
    tier: 'native',
    note: 'Official native Windows builds for APKTool, JADX & Android ADB.',
  },
  'kali-hw-silicon-probe': {
    tier: 'wsl-or-pi5',
    note: 'OpenOCD runs on Windows; flashrom, minicom & GPIO require Linux or Pi 5.',
  },
  'kali-forensics-dingo-relic': {
    tier: 'native',
    note: 'Official native Windows Autopsy, Sleuth Kit & Volatility 3 (Python) supported.',
  },
  'kali-forensics-echidna-sifter': {
    tier: 'native',
    note: 'Official native Windows binaries for ExifTool, YARA, TestDisk & PhotoRec.',
  },
  'kali-defense-sentinel-ids': {
    tier: 'wsl-or-pi5',
    note: 'Suricata supports Windows + Npcap; Zeek & sensor mode best on Pi 5 or WSL2.',
  },
  'kali-report-field-dossier': {
    tier: 'native',
    note: 'Official native Windows builds for CherryTree & GoPhish (SET/Faraday via WSL2).',
  },
  'parrot-sandbox-koala-vault': {
    tier: 'linux-only',
    note: 'Linux-only kernel confinement (Firejail, AppArmor, UFW); use Windows Sandbox on PC.',
  },
  'parrot-anon-drop-vault': {
    tier: 'wsl-or-pi5',
    note: 'OnionShare runs natively on Windows; MAT2 cleaner best in WSL2 or Linux.',
  },
  'parrot-airgeddon-prowler': {
    tier: 'linux-only',
    note: 'Airgeddon & Wifite 1/2 require Linux monitor-mode drivers (Pi 5 / WSL2). Use Dingo Wifit3 for native Windows USB Wi-Fi support.',
  },
  'wifit3-native-windows': {
    tier: 'native',
    note: 'Native Windows 10/11 support via wifit3-windows-x64.exe or Python 3 (uv run wifit3) + PyUSB + Zadig WinUSB for supported USB Wi-Fi adapters (AR9271, MT7921AU, RTL8812AU).',
  },
  'win-sysinternals-suite': {
    tier: 'windows-only',
    note: 'Windows-only Microsoft Sysinternals Suite (install via winget or Microsoft Docs).',
  },
  'win-defender-powershell-hardening': {
    tier: 'windows-only',
    note: 'Built into Windows 10/11 via PowerShell & Microsoft Defender CLI.',
  },
  'win-eventlog-hayabusa-kape': {
    tier: 'windows-only',
    note: 'Windows EVTX forensics (wevtutil built-in; Hayabusa, KAPE & Zimmerman Tools on Windows).',
  },
  'win-ad-bloodhound-sharphound': {
    tier: 'windows-only',
    note: 'Windows-native Active Directory assessment using RSAT, PingCastle & SharpHound.',
  },
  'win-usbipd-wsl-bridge': {
    tier: 'windows-only',
    note: 'Windows 10/11 service bridging physical USB adapters straight into WSL2 Kali Linux.',
  },
  'win-native-desktop-launcher': {
    tier: 'windows-only',
    note: 'Dedicated Windows PlatyPi.exe chromeless app window with online sync, shortcuts & tray kit.',
  },
  'win-driver-npcap-capture': {
    tier: 'windows-only',
    note: 'Required Windows kernel driver for Wireshark, TShark, Nmap & live packet capture.',
  },
  'win-driver-zadig-winusb': {
    tier: 'windows-only',
    note: 'Windows-only WinUSB/libusbK driver installer for Wifit3 (Wifite 3) USB Wi-Fi adapters, RTL-SDR, HackRF & Ubertooth.',
  },
  'win-driver-usb-serial-pack': {
    tier: 'windows-only',
    note: 'Windows VCP serial drivers: CP210x, CH340/CH341/CH9102, FTDI CDM & Prolific PL2303.',
  },
  'win-driver-wifi-ndis-pack': {
    tier: 'windows-only',
    note: 'Official signed Windows NDIS drivers for Alfa/Panda/MediaTek USB Wi-Fi & Intel AX210.',
  },
  'win-driver-rpimager-win': {
    tier: 'windows-only',
    note: 'Official Windows microSD/NVMe/USB flasher for writing PlatyPi OS images to Pi 5.',
  },
  // StrykerOSS Android suite explicit Windows compatibility mappings
  'stryker-core-engine': {
    tier: 'wsl-or-pi5',
    note: 'Android app engine (Debian chroot / QEMU / UML). On desktop, use WSL2 or linked Pi 5 SSH bridge.',
  },
  'stryker-nmap-scanner': {
    tier: 'native',
    note: 'Nmap runs natively on Windows/Linux/Pi 5 and inside StrykerOSS on Android.',
  },
  'stryker-wifi-scanner': {
    tier: 'linux-only',
    note: 'Uses Android/Linux wireless interfaces or external monitor-mode USB Wi-Fi adapters.',
  },
  'stryker-handshake-mgr': {
    tier: 'wsl-or-pi5',
    note: 'Exported .cap/.pcapng files can be inspected in Wireshark on Windows; live capture needs Linux/Android/Pi 5.',
  },
  'stryker-wps-auditor': {
    tier: 'linux-only',
    note: 'Requires Linux/Android monitor-mode Wi-Fi hardware; strictly for owned router WPS hardening checks.',
  },
  'stryker-nuclei-web': {
    tier: 'native',
    note: 'Nuclei ships native Windows/Linux/ARM64 binaries and runs inside StrykerOSS on Android.',
  },
  'stryker-hydra-audit': {
    tier: 'wsl-or-pi5',
    note: 'Run via StrykerOSS on Android, WSL2, or linked Pi 5 against authorized lab services only.',
  },
  'stryker-msf-console': {
    tier: 'wsl-or-pi5',
    note: 'Runs inside StrykerOSS Debian/QEMU on Android, WSL2, or linked Pi 5.',
  },
  'stryker-searchsploit': {
    tier: 'wsl-or-pi5',
    note: 'Runs offline in StrykerOSS on Android, Linux/Pi 5, or WSL2.',
  },
  'stryker-ble-scanner': {
    tier: 'wsl-or-pi5',
    note: 'Use Android BLE in StrykerOSS, or PlatyPi Complete BLE Tool Suite on Windows/Linux/Pi 5.',
  },
  'stryker-whisperpair-audit': {
    tier: 'wsl-or-pi5',
    note: 'Use StrykerOSS (zalexdev/strykerapp) on Android or PlatyPi BLE Tool Suite to check owned Fast Pair devices.',
  },
  'stryker-geomac-changer': {
    tier: 'linux-only',
    note: 'Linux/Android interface MAC randomization tool (rooted Android or Pi 5).',
  },
  'stryker-usb-hid-arsenal': {
    tier: 'linux-only',
    note: 'Requires Android Linux USB gadget kernel support or Raspberry Pi 5 USB-C OTG gadget mode.',
  },
  'stryker-vnc-terminal': {
    tier: 'native',
    note: 'Connect from Windows/macOS via any VNC client or SSH terminal to your Android device or Pi 5.',
  },
  'stryker-wordlists-mgr': {
    tier: 'native',
    note: 'Text wordlists and custom dictionary generation run natively on Windows, Linux, Pi 5, and Android.',
  },
  'stryker-monitorer': {
    tier: 'linux-only',
    note: 'Android/Linux helper for USB Wi-Fi chipset IDs, monitor mode toggling, and .ko kernel modules.',
  },
  'stryker-simpleusb': {
    tier: 'wsl-or-pi5',
    note: 'Android/Linux OTG USB architecture & chipset inspector; use Device Manager / usbipd on Windows.',
  },
  'stryker-megacut': {
    tier: 'wsl-or-pi5',
    note: 'Python LAN inventory & connection management tool for authorized local test segments.',
  },
  'android-termux-shell': {
    tier: 'native',
    note: 'Connect from Windows/Linux via SSH (port 8022) or ADB shell into your Android Termux runtime.',
  },
  'android-termux-api': {
    tier: 'wsl-or-pi5',
    note: 'Bridges live Android GPS, Wi-Fi scan info, battery, and notifications directly to PlatyPiOS.',
  },
  'android-termux-usb': {
    tier: 'linux-only',
    note: 'Android-specific OTG USB permission bridge; use usbipd-win on Windows hosts instead.',
  },
  'android-adb-wireless': {
    tier: 'native',
    note: 'Works natively on Windows, Linux, macOS, and Pi 5 using platform-tools adb.',
  },
  'android-shizuku-bridge': {
    tier: 'native',
    note: 'Activate once via Wireless Debugging or desktop ADB; grants apps controlled system API access without root.',
  },
  'android-nethunter-rootless': {
    tier: 'wsl-or-pi5',
    note: 'Android companion ARM64 Kali userland; connect desktop view with any VNC/KeX client.',
  },
  'android-nrf-connect': {
    tier: 'native',
    note: 'Pairs with Nordic nRF Connect Desktop on Windows/Linux/macOS or PlatyPi Complete BLE Tool Suite.',
  },
  'android-wigle-wardrive': {
    tier: 'native',
    note: 'Export CSV/KML logs from Android and import directly into PlatyPi Radar & Wardrive Vault.',
  },
  'android-pcapdroid': {
    tier: 'native',
    note: 'Streams live PCAP over HTTP/UDP straight into Wireshark on Windows, Linux, or Pi 5.',
  },
  'android-usb-serial-otg': {
    tier: 'native',
    note: 'Complements PlatyPi Web Serial console for Heltec T114, ESP32, PandwaRF, and Flipper Zero.',
  },
};

export function getToolWindowsSupport(tool: PlatyPiToolSpec): ToolWindowsSupportInfo {
  const mapped = WINDOWS_TOOL_SUPPORT_BY_ID[tool.id];
  const tier: WindowsSupportTier = tool.windowsSupport ?? mapped?.tier ?? 'wsl-or-pi5';
  const note =
    tool.windowsNote ??
    mapped?.note ??
    'Run via WSL2 or linked Raspberry Pi 5 SSH from Windows.';

  switch (tier) {
    case 'windows-only':
      return {
        tier,
        label: 'Windows OS Only',
        shortLabel: 'Win Only',
        note,
      };
    case 'native':
      return {
        tier,
        label: 'Works on Windows',
        shortLabel: 'Windows',
        note,
      };
    case 'wsl-or-pi5':
      return {
        tier,
        label: 'WSL2 / Pi 5 SSH',
        shortLabel: 'WSL2 / Pi 5',
        note,
      };
    case 'linux-only':
      return {
        tier,
        label: 'Linux / Pi 5 Only',
        shortLabel: 'Linux Only',
        note,
      };
  }
}

export function countToolsByWindowsSupport(tools: PlatyPiToolSpec[]): {
  all: number;
  worksOnWindows: number;
  native: number;
  windowsOnly: number;
  wslOrPi5: number;
  linuxOnly: number;
} {
  let native = 0;
  let windowsOnly = 0;
  let wslOrPi5 = 0;
  let linuxOnly = 0;
  for (const tool of tools) {
    const tier = getToolWindowsSupport(tool).tier;
    if (tier === 'windows-only') windowsOnly += 1;
    else if (tier === 'native') native += 1;
    else if (tier === 'wsl-or-pi5') wslOrPi5 += 1;
    else linuxOnly += 1;
  }
  return {
    all: tools.length,
    worksOnWindows: native + windowsOnly,
    native,
    windowsOnly,
    wslOrPi5,
    linuxOnly,
  };
}

export function filterPlatyPiTools(
  tools: PlatyPiToolSpec[],
  query: string,
  category: 'All' | PlatyPiToolCategory,
  osRepoFilter: PlatyPiOsRepoFilter = 'all',
  windowsFilter: PlatyPiWindowsFilter = 'all'
): PlatyPiToolSpec[] {
  const normalizedQuery = query.trim().toLowerCase();
  return tools.filter((tool) => {
    if (category !== 'All' && tool.category !== category) {
      return false;
    }
    const repo = getToolOsRepo(tool);
    if (
      osRepoFilter === 'kali-or-parrot' &&
      (repo === 'platypios' || repo === 'windows' || repo === 'stryker-oss' || repo === 'android')
    ) {
      return false;
    }
    if (osRepoFilter === 'kali' && repo !== 'kali' && repo !== 'kali-parrot') {
      return false;
    }
    if (osRepoFilter === 'parrot' && repo !== 'parrot' && repo !== 'kali-parrot') {
      return false;
    }
    if (osRepoFilter === 'windows' && repo !== 'windows') {
      return false;
    }
    if (osRepoFilter === 'stryker-oss' && repo !== 'stryker-oss') {
      return false;
    }
    if (osRepoFilter === 'android' && repo !== 'android') {
      return false;
    }
    if (osRepoFilter === 'platypios' && repo !== 'platypios') {
      return false;
    }
    const winSupport = getToolWindowsSupport(tool);
    if (windowsFilter === 'native') {
      if (winSupport.tier !== 'native' && winSupport.tier !== 'windows-only') {
        return false;
      }
    } else if (windowsFilter !== 'all' && winSupport.tier !== windowsFilter) {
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
      winSupport.label,
      winSupport.note,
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

