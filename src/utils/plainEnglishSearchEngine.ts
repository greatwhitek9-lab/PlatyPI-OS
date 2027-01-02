/**
 * Plain-English global search and relevance ranking engine for PlatyPi OS.
 * Matches natural-language queries ("how do I flash pi 5 sd card", "download android apk",
 * "capture wifi handshakes", "open kali terminal") to the most likely clickable tabs,
 * tools, hardware modules, downloads, protocols, and activities.
 */

import type { NavTabId } from './workspaceNavigation';

export type SearchCategory =
  | 'all'
  | 'tabs'
  | 'tools'
  | 'hardware'
  | 'tasks'
  | 'downloads'
  | 'protocols';

export type DevicePlatformTarget = 'windows' | 'linux' | 'pi5' | 'android';

export type SearchActionId =
  | 'open-packet-viewer'
  | 'open-pi5-link'
  | 'open-capture-settings'
  | 'open-watch-mode'
  | 'open-hub-switcher'
  | 'open-token-store'
  | 'open-hardware-store'
  | 'open-cashout-desk'
  | 'open-big-brain-bills';

export type SearchIconKey =
  | 'search'
  | 'wrench'
  | 'cpu'
  | 'check-square'
  | 'download'
  | 'radio'
  | 'shield'
  | 'terminal'
  | 'activity'
  | 'book-open'
  | 'wifi'
  | 'bluetooth'
  | 'globe'
  | 'zap'
  | 'file-text'
  | 'sliders'
  | 'compass'
  | 'smartphone'
  | 'watch'
  | 'monitor'
  | 'hard-drive'
  | 'sparkles'
  | 'settings';

export interface SearchCatalogEntry {
  id: string;
  title: string;
  category: Exclude<SearchCategory, 'all'>;
  categoryLabel: string;
  destinationLabel: string;
  description: string;
  icon: SearchIconKey;
  targetTab?: NavTabId;
  devicePlatform?: DevicePlatformTarget;
  actionId?: SearchActionId;
  keywords: string[];
  /** Natural-language intent phrases users commonly type */
  phrases?: string[];
}

export interface RankedSearchResult {
  entry: SearchCatalogEntry;
  score: number;
  confidence: 'Best Match' | 'High Match' | 'Related';
  matchedTerms: string[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'for',
  'of',
  'in',
  'on',
  'at',
  'by',
  'with',
  'from',
  'into',
  'my',
  'our',
  'your',
  'how',
  'do',
  'does',
  'can',
  'i',
  'me',
  'we',
  'is',
  'are',
  'was',
  'be',
  'want',
  'need',
  'please',
  'show',
  'find',
  'open',
  'go',
  'goto',
  'launch',
  'start',
  'run',
  'use',
  'get',
  'where',
  'what',
  'which',
  'about',
  'this',
  'that',
  'and',
  'or',
  'all',
]);

/** Bidirectional/expanded plain-English synonym map for natural queries */
const SYNONYM_MAP: Record<string, string[]> = {
  pi: ['pi5', 'raspberry', 'raspberrypi'],
  pi5: ['raspberry', 'raspberrypi', 'sd', 'nvme', 'ssd', 'standalone'],
  raspberry: ['pi5', 'raspberrypi', 'standalone'],
  sd: ['microsd', 'sdcard', 'flash', 'image', 'pi5'],
  sdcard: ['microsd', 'sd', 'flash', 'pi5'],
  microsd: ['sd', 'sdcard', 'flash', 'pi5'],
  nvme: ['ssd', 'pi5', 'flash', 'storage'],
  ssd: ['nvme', 'pi5', 'flash', 'storage'],
  flash: ['image', 'img', 'usb', 'sd', 'burn', 'write', 'download'],
  burn: ['flash', 'image', 'usb', 'sd'],
  phone: ['android', 'apk', 'mobile', 'pairing'],
  mobile: ['android', 'apk', 'phone'],
  android: ['apk', 'phone', 'mobile', 'install'],
  apk: ['android', 'watch', 'download', 'install', 'phone'],
  watch: ['galaxy', 'wearos', 'samsung', 'wrist', 'apk'],
  samsung: ['galaxy', 'watch', 'wearos'],
  galaxy: ['watch', 'wearos', 'samsung'],
  windows: ['win', 'win10', 'win11', 'pc', 'bat', 'usb', 'exe'],
  win11: ['windows', 'pc', 'usb'],
  win10: ['windows', 'pc', 'usb'],
  pc: ['windows', 'desktop', 'usb', 'host'],
  kali: ['linux', 'parrot', 'terminal', 'cli', 'usb', 'pentest'],
  parrot: ['linux', 'kali', 'usb', 'pentest'],
  linux: ['kali', 'parrot', 'usb', 'bash', 'shell'],
  wifi: ['wireless', '802.11', 'wpa2', 'wpa3', 'handshake', 'deauth', 'monitor', 'pcap', 'packet'],
  wireless: ['wifi', 'rf', 'ble', 'bluetooth', 'radar'],
  packet: ['packets', 'pcap', 'wireshark', 'tshark', 'sniffer', 'capture', 'monitor'],
  packets: ['packet', 'pcap', 'wireshark', 'tshark', 'sniffer', 'capture', 'monitor'],
  wireshark: ['tshark', 'pcap', 'packet', 'capture', 'sniffer', 'libpcap'],
  tshark: ['wireshark', 'pcap', 'packet', 'capture', 'cli'],
  nmap: ['scan', 'scanner', 'ports', 'recon', 'tools', 'cli', 'pi5'],
  token: ['tokens', 'upc', 'coin', 'coins', 'poacher', 'billing', 'cashout', 'store'],
  tokens: ['token', 'upc', 'coin', 'coins', 'poacher', 'billing', 'cashout', 'store'],
  upc: ['token', 'tokens', 'coin', 'poacher', 'cashout', 'billing'],
  cashout: ['cash', 'redeem', 'withdraw', 'payout', 'usd', 'bank', 'paypal', 'venmo'],
  redeem: ['cashout', 'cash', 'withdraw', 'payout', 'voucher', 'usd'],
  bill: ['bills', 'billing', 'invoice', 'autopay', 'bigbrain', 'overdraft', 'pause'],
  bills: ['bill', 'billing', 'invoice', 'autopay', 'bigbrain', 'overdraft', 'pause'],
  heltec: ['t114', 'naughty', 'platypus', 'lora', 'mesh', 'preflashed', 'hardware'],
  t114: ['heltec', 'naughty', 'platypus', 'lora', 'preflashed', 'hardware'],
  zerotrace: ['usb', 'ssd', 'preflashed', 'windows', 'kali', 'parrot', 'store'],
  preflashed: ['usb', 'ssd', 'store', 'hardware', 'buy', 'order', 'heltec', 'zerotrace'],
  scan: ['nmap', 'recon', 'radar', 'bounty', 'scanner'],
  sniff: ['sniffer', 'packet', 'pcap', 'monitor', 'ble', 'wifi'],
  sniffer: ['sniff', 'packet', 'pcap', 'monitor', 'ble', 'wifi'],
  handshake: ['wpa2', 'wifi', 'pcap', 'capture', 'deauth'],
  bluetooth: ['ble', 'audio', 'gatt', 'ubertooth'],
  ble: ['bluetooth', 'audio', 'gatt', 'sniffer'],
  radio: ['rf', 'sdr', 'subghz', 'lora', 'heltec', 'radar'],
  rf: ['radio', 'sdr', 'radar', 'subghz', 'skymap'],
  driver: ['drivers', 'adapter', 'dongle', 'usb', 'alfa', 'rtl', 'hackrf'],
  drivers: ['driver', 'adapter', 'dongle', 'usb', 'hardware'],
  dongle: ['adapter', 'driver', 'usb', 'hardware'],
  adapter: ['dongle', 'driver', 'wifi', 'usb', 'hardware'],
  gotchi: ['platygotchi', 'companion', 'pet', 'studio', 'cockpit', 'evolution'],
  pet: ['gotchi', 'platygotchi', 'companion', 'studio'],
  companion: ['gotchi', 'platygotchi', 'studio', 'cockpit'],
  evolve: ['evolution', 'gotchi', 'xp', 'studio', 'cockpit'],
  learn: ['akademia', 'training', 'tutorials', 'guide', 'courses', 'lessons'],
  study: ['akademia', 'training', 'tutorials', 'courses'],
  quiz: ['akademia', 'training', 'drills'],
  game: ['arena', 'ctf', 'versus', 'gotchi'],
  ctf: ['arena', 'versus', 'challenges', 'competition'],
  battle: ['arena', 'versus', 'ctf'],
  manual: ['guide', 'pdf', 'docs', 'help', 'tutorials'],
  help: ['guide', 'tutorials', 'manual', 'docs'],
  docs: ['guide', 'tutorials', 'manual'],
  settings: ['control', 'system', 'preferences', 'config', 'api', 'keys'],
  config: ['settings', 'control', 'system', 'api'],
  key: ['keys', 'api', 'vault', 'token', 'gemini'],
  keys: ['key', 'api', 'vault', 'token', 'gemini'],
  ai: ['assistant', 'script', 'gemini', 'agent', 'ollama'],
  code: ['script', 'assistant', 'terminal', 'cli', 'github'],
  router: ['openwrt', 'ap', 'hotspot', 'captive', 'travel'],
  darkweb: ['tor', 'onion', 'anonymous', 'proxy'],
  onion: ['tor', 'darkweb', 'anonymous'],
  firewall: ['defense', 'ids', 'security', 'gatorgotchi'],
  ssh: ['link', 'remote', 'pi5', 'terminal', 'connect'],
  pair: ['pairing', 'link', 'ssh', 'watch', 'phone'],
  download: ['downloads', 'save', 'installer', 'image', 'apk', 'zip', 'usb'],
  install: ['installer', 'download', 'setup', 'flash', 'apk', 'usb'],
  backup: ['export', 'usb', 'snapshot', 'captures', 'save'],
  export: ['download', 'pcap', 'captures', 'backup'],
};

export const PLATYPI_SEARCH_CATALOG: SearchCatalogEntry[] = [
  // Core Pages / Cockpit
  {
    id: 'tab-studio',
    title: 'Cockpit & 3D Gotchi Studio',
    category: 'tabs',
    categoryLabel: 'Page',
    destinationLabel: 'Cockpit → Overview',
    description: 'Main PlatyPi OS home with 3D cyber companions, XP evolutions, vitals, and quick launch cards.',
    icon: 'sparkles',
    targetTab: 'studio',
    keywords: ['home', 'cockpit', 'studio', 'overview', 'gotchi', 'platygotchi', 'companion', '3d', 'evolution', 'pet', 'dashboard'],
    phrases: ['home page', 'main screen', 'feed my gotchi', 'companion evolution', '3d pet'],
  },
  {
    id: 'tab-control-center',
    title: 'System Control Center & Settings',
    category: 'tabs',
    categoryLabel: 'Page',
    destinationLabel: 'Device & OS → Control Center',
    description: 'Configure theme, audio, bootsplash lock screen, accessibility, storage, and host system settings.',
    icon: 'settings',
    targetTab: 'control-center',
    keywords: ['control', 'center', 'settings', 'system', 'preferences', 'theme', 'bootsplash', 'lock', 'sound', 'accessibility'],
    phrases: ['change settings', 'system preferences', 'boot splash settings', 'dark theme'],
  },
  {
    id: 'tab-guide',
    title: 'User Guide & Printable PDF Manual',
    category: 'tabs',
    categoryLabel: 'Page',
    destinationLabel: 'Device & OS → User Guide',
    description: 'Complete PlatyPi OS documentation, quickstart walkthroughs, printable PDF manual, and FAQ.',
    icon: 'book-open',
    targetTab: 'guide',
    keywords: ['guide', 'manual', 'pdf', 'help', 'documentation', 'docs', 'faq', 'reference', 'quickstart'],
    phrases: ['read the manual', 'download pdf manual', 'how to use platypi', 'help guide'],
  },

  // Platform Downloads (Direct Deep-Links into Device & OS Platform Tabs)
  {
    id: 'dl-pi5-os',
    title: 'Raspberry Pi 5 Standalone OS (.img.gz)',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Device & OS → Pi 5 Standalone OS',
    description: 'Flashable Pi 5 standalone OS for microSD, USB 3.0 SSD & NVMe with boot emblem, Wayland kiosk, tools & drivers.',
    icon: 'hard-drive',
    targetTab: 'flash-drive',
    devicePlatform: 'pi5',
    keywords: ['pi5', 'raspberry', 'standalone', 'os', 'image', 'img', 'gz', 'microsd', 'sd', 'nvme', 'ssd', 'flash', 'download', 'baker', 'wayland'],
    phrases: ['flash pi 5 sd card', 'download raspberry pi 5 image', 'pi 5 nvme os', 'standalone pi 5 operating system'],
  },
  {
    id: 'dl-windows-usb',
    title: 'Windows 10/11 Writable USB Image & Kit',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Device & OS → Windows USB',
    description: 'Download Windows writable USB .img.gz, portable ZIP kit, RUN-PLATYPI-LIVE.bat, and PowerShell USB writer.',
    icon: 'monitor',
    targetTab: 'flash-drive',
    devicePlatform: 'windows',
    keywords: ['windows', 'win11', 'win10', 'usb', 'image', 'kit', 'zip', 'bat', 'ps1', 'powershell', 'rufus', 'download', 'desktop', 'exe'],
    phrases: ['download windows version', 'make windows usb stick', 'run platypi on windows 11', 'windows launcher bat'],
  },
  {
    id: 'dl-linux-usb',
    title: 'Kali Linux & Parrot OS Writable USB Image',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Device & OS → Kali & Parrot USB',
    description: 'Download non-destructive writable USB .img.gz, ZIP kit, and live/install scripts for Kali Linux & Parrot OS.',
    icon: 'terminal',
    targetTab: 'flash-drive',
    devicePlatform: 'linux',
    keywords: ['linux', 'kali', 'parrot', 'usb', 'drive', 'image', 'kit', 'zip', 'sh', 'dd', 'overlay', 'download', 'live', 'distro'],
    phrases: ['download linux version', 'kali linux usb image', 'parrot os usb', 'write linux usb'],
  },
  {
    id: 'dl-android-apk',
    title: 'Android Phone App (PlatyPi.apk)',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Device & OS → Android & Watch APK',
    description: 'Download signed offline PlatyPi.apk, PlatyPi-Online.apk, .zip wrapper, or Android Studio source kit.',
    icon: 'smartphone',
    targetTab: 'flash-drive',
    devicePlatform: 'android',
    keywords: ['android', 'apk', 'phone', 'mobile', 'tablet', 'install', 'sideload', 'download', 'offline', 'nethunter'],
    phrases: ['download android apk', 'install on android phone', 'mobile app download', 'offline apk'],
  },
  {
    id: 'dl-watch-apk',
    title: 'Samsung Galaxy Watch Wear OS APK',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Device & OS → Android & Watch APK',
    description: 'Download signed Galaxy Watch Wear OS APK (port 3000 host + Gotchi face) and Watch Source Kit.',
    icon: 'watch',
    targetTab: 'flash-drive',
    devicePlatform: 'android',
    keywords: ['watch', 'galaxy', 'samsung', 'wearos', 'apk', 'wrist', 'download', 'adb', 'wear'],
    phrases: ['download galaxy watch apk', 'install on samsung watch', 'wear os app'],
  },
  {
    id: 'action-watch-mode',
    title: 'Galaxy Watch Live Screen Mode (?watch=1)',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Live Watch Companion View',
    description: 'Launch the live circular Galaxy Watch Gotchi face, port 3000 pairing QR, and voice Q&A mode.',
    icon: 'watch',
    actionId: 'open-watch-mode',
    keywords: ['watch', 'screen', 'mode', 'face', 'galaxy', 'wearos', 'companion', 'wrist'],
    phrases: ['open watch screen', 'preview galaxy watch face'],
  },

  // Tools & CLI
  {
    id: 'tool-github',
    title: 'GitHub Security Tools Arsenal',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Tools & CLI → GitHub Tools',
    description: 'Browse, filter, and deploy curated Kali, Parrot, Nmap, Wireshark, and GitHub security tools.',
    icon: 'wrench',
    targetTab: 'tools',
    keywords: ['github', 'arsenal', 'tools', 'scripts', 'git', 'security', 'nmap', 'wireshark', 'tshark', 'aircrack', 'hydra', 'sqlmap', 'metasploit', 'catalog'],
    phrases: ['browse security tools', 'install github tools', 'find kali tools', 'nmap and wireshark'],
  },
  {
    id: 'tool-cli',
    title: 'Kali Linux Terminal CLI',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Tools & CLI → Kali CLI',
    description: 'Interactive shell for running nmap, tshark, bash commands, network diagnostics, and recon workflows.',
    icon: 'terminal',
    targetTab: 'terminal',
    keywords: ['cli', 'terminal', 'kali', 'shell', 'command', 'bash', 'console', 'nmap', 'tshark', 'ssh', 'prompt'],
    phrases: ['open terminal', 'run command line', 'kali shell', 'run nmap scan'],
  },
  {
    id: 'tool-drivers',
    title: 'Hardware Drivers & USB Flasher Manager',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Tools & CLI → Drivers',
    description: 'Install and inspect drivers for Alfa Wi-Fi adapters, RTL-SDR, HackRF, Ubertooth, BLE & Heltec T114 UF2 flasher.',
    icon: 'sliders',
    targetTab: 'drivers',
    keywords: ['drivers', 'usb', 'dongle', 'adapter', 'kernel', 'alfa', 'rtl8812au', 'rtl8814au', 'mt7921u', 'hackrf', 'rtlsdr', 'uf2', 'firmware', 'npcap'],
    phrases: ['install wifi adapter drivers', 'fix usb dongle driver', 'flash heltec firmware', 'adapter setup script'],
  },
  {
    id: 'tool-bounty',
    title: 'Bug Bounty Live Recon & Target Check',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Tools & CLI → Bug Bounty',
    description: 'Run scoped target reconnaissance, DNS/HTTP checks, and structured vulnerability reporting.',
    icon: 'shield',
    targetTab: 'bounty',
    keywords: ['bounty', 'bug', 'recon', 'vuln', 'vulnerability', 'scanner', 'target', 'scope', 'web', 'audit'],
    phrases: ['bug bounty hunting', 'check website vulnerability', 'target recon'],
  },
  {
    id: 'tool-tor',
    title: 'Tor Browser & Onion Routing Lab',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Defense & Net → Tor',
    description: 'Inspect anonymous onion circuits, Tor proxy status, and privacy-hardened network routing.',
    icon: 'globe',
    targetTab: 'tor',
    keywords: ['tor', 'onion', 'darkweb', 'anonymous', 'proxy', 'routing', 'privacy', 'circuit', 'socks5'],
    phrases: ['anonymous browsing', 'tor onion proxy', 'privacy routing'],
  },
  {
    id: 'tool-openwrt',
    title: 'OpenWrt Travel Router & Hybrid AP',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Defense & Net → OpenWrt AP',
    description: 'Configure travel router access point, VLANs, captive portal lab, and Pi 5/Windows router scripts.',
    icon: 'wifi',
    targetTab: 'openwrt',
    keywords: ['openwrt', 'router', 'ap', 'hotspot', 'wifi', 'captive', 'portal', 'travel', 'vlan', 'bridge'],
    phrases: ['setup travel router', 'openwrt access point', 'configure wifi hotspot'],
  },
  {
    id: 'tool-wifi-monitor',
    title: 'Unified Wi-Fi Packet Monitor & Handshakes',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Floating Live Packet Monitor',
    description: 'Live 802.11 packet capture, channel hopper, WPA2/WPA3 handshakes, and deauth detector window.',
    icon: 'activity',
    actionId: 'open-packet-viewer',
    keywords: ['wifi', 'packets', 'monitor', 'handshake', 'deauth', 'sniffer', 'pcap', 'wireshark', 'channel', 'hopper', '802.11'],
    phrases: ['capture wifi packets', 'watch live packets', 'check deauth attacks', 'monitor wifi channels'],
  },
  {
    id: 'tool-ble-audio',
    title: 'BLE Audio & Bluetooth Sniffer Lab',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Recon & RF → Audio & BLE',
    description: 'Bluetooth Low Energy device discovery, GATT service inspection, advertising frames, and audio telemetry.',
    icon: 'bluetooth',
    targetTab: 'ble-audio',
    keywords: ['ble', 'bluetooth', 'audio', 'gatt', 'packets', 'sniffer', 'koalagotchi', 'beacon', 'advertising', 'speaker'],
    phrases: ['scan bluetooth devices', 'sniff ble packets', 'bluetooth audio lab'],
  },
  {
    id: 'tool-radar',
    title: 'Radar Skymap & RF Spectrum Lab',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Recon & RF → Radar Skymap',
    description: 'Tactical RF radar map of nearby Wi-Fi/BLE/SDR/satellite signals and live signal strength bearings.',
    icon: 'compass',
    targetTab: 'radar',
    keywords: ['radar', 'skymap', 'rf', 'nodes', 'signals', 'tactical', 'spectrum', 'satellite', 'map', 'gps'],
    phrases: ['see nearby signals', 'rf radar map', 'track wireless nodes'],
  },
  {
    id: 'tool-assistant',
    title: 'AI Script Assistant & Payload Builder',
    category: 'tools',
    categoryLabel: 'Tool',
    destinationLabel: 'Cockpit → Scripts',
    description: 'Generate defensive automation scripts, Python/Bash utilities, and audit workflows with AI.',
    icon: 'zap',
    targetTab: 'assistant',
    keywords: ['script', 'scripts', 'assistant', 'ai', 'payload', 'generator', 'python', 'bash', 'automation', 'code'],
    phrases: ['write a script', 'ai script generator', 'automate bash script'],
  },

  // Hardware
  {
    id: 'hw-gear',
    title: 'Hardware Gear, Antennas & Modules',
    category: 'hardware',
    categoryLabel: 'Hardware',
    destinationLabel: 'Cockpit → Hardware Gear',
    description: 'Inspect equipped cyber companion gear, SDR dongles, Wi-Fi antennas, and hardware readiness checklist.',
    icon: 'cpu',
    targetTab: 'hardware',
    keywords: ['gear', 'inventory', 'antennas', 'sdr', 'modules', 'equipment', 'hardware', 'checklist', 'usb'],
    phrases: ['my hardware gear', 'check connected adapters', 'sdr and antennas'],
  },
  {
    id: 'hw-heltec',
    title: 'Heltec T114 LoRa Mesh Radio',
    category: 'hardware',
    categoryLabel: 'Hardware',
    destinationLabel: 'Cockpit → Hardware Gear',
    description: 'Meshtastic LoRa node setup, nRF52840 UF2 flashing, and long-range sub-GHz mesh messaging.',
    icon: 'radio',
    targetTab: 'hardware',
    keywords: ['heltec', 't114', 'meshtastic', 'lora', 'mesh', 'radio', 'nrf52840', 'uf2', 'subghz'],
    phrases: ['heltec mesh radio', 'meshtastic lora setup'],
  },
  {
    id: 'hw-nrf',
    title: 'nRF Sub-GHz Signal Inspector',
    category: 'hardware',
    categoryLabel: 'Hardware',
    destinationLabel: 'Cockpit → Hardware Gear',
    description: 'Inspect 433 MHz, 868 MHz, and 915 MHz ISM band wireless telemetry and sub-GHz signals.',
    icon: 'radio',
    targetTab: 'hardware',
    keywords: ['nrf', 'subghz', '433', '868', '915', 'mhz', 'inspector', 'signals', 'rf', 'ism'],
    phrases: ['433 mhz signal inspector', 'sub ghz radio'],
  },
  {
    id: 'hw-ubertooth',
    title: 'Ubertooth One 2.4 GHz BLE Sniffer',
    category: 'hardware',
    categoryLabel: 'Hardware',
    destinationLabel: 'Cockpit → Hardware Gear',
    description: 'Open-source 2.4 GHz Bluetooth & BLE packet capture hardware configuration and driver checks.',
    icon: 'bluetooth',
    targetTab: 'hardware',
    keywords: ['ubertooth', '2.4ghz', 'sniffer', 'bluetooth', 'ble', 'hardware', 'dongle'],
    phrases: ['ubertooth bluetooth sniffer', '2.4 ghz adapter'],
  },
  {
    id: 'action-pi5-link',
    title: 'Pi 5, Windows & Linux Host Pairing / SSH Link',
    category: 'hardware',
    categoryLabel: 'Hardware',
    destinationLabel: 'Host Pairing & SSH Modal',
    description: 'Pair your Android phone or browser to a Raspberry Pi 5, Windows PC, or Linux host over Wi-Fi/SSH.',
    icon: 'wifi',
    actionId: 'open-pi5-link',
    keywords: ['link', 'pair', 'pairing', 'ssh', 'host', 'connect', 'remote', 'pi5', 'phone', 'dual', 'display'],
    phrases: ['connect to raspberry pi', 'pair phone with pc', 'ssh link setup'],
  },

  // Activities & Tasks
  {
    id: 'task-akademia',
    title: 'Akademia Training Drills & Courses',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Akademia → Training Hub',
    description: 'Interactive cybersecurity courses, OSINT lessons, quizzes, and defensive skill mastery drills.',
    icon: 'book-open',
    targetTab: 'akademia',
    keywords: ['training', 'akademia', 'drills', 'lessons', 'courses', 'skills', 'osint', 'quiz', 'learn', 'study'],
    phrases: ['learn cybersecurity', 'take a training drill', 'osint courses'],
  },
  {
    id: 'task-arena',
    title: 'Versus CTF Arena & Challenges',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Akademia → Versus Arena',
    description: 'Hands-on capture-the-flag challenges, cyber range battles, and companion XP competitions.',
    icon: 'check-square',
    targetTab: 'arena',
    keywords: ['arena', 'ctf', 'competition', 'challenges', 'versus', 'hacking', 'battle', 'range', 'xp'],
    phrases: ['play ctf challenge', 'versus battle arena', 'cyber range game'],
  },
  {
    id: 'task-defense',
    title: 'Defense Lab & Gatorgotchi Firewall Monitor',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Defense & Net → Defense Lab',
    description: 'Live intrusion detection alerts, defensive checklists, network hardening, and Gatorgotchi guardian.',
    icon: 'shield',
    targetTab: 'defense',
    keywords: ['defense', 'gatorgotchi', 'firewall', 'intrusion', 'ids', 'security', 'hardening', 'monitor', 'blue', 'team'],
    phrases: ['defend my network', 'intrusion detection lab', 'firewall checklist'],
  },
  {
    id: 'task-tutorials',
    title: 'Step-by-Step Setup Tutorials',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Akademia → Tutorials',
    description: 'Guided walkthroughs for setting up PlatyPi OS, flashing SD cards, adapters, and packet labs.',
    icon: 'book-open',
    targetTab: 'tutorials',
    keywords: ['tutorials', 'guides', 'walkthrough', 'setup', 'learning', 'howto', 'beginner', 'steps'],
    phrases: ['step by step guide', 'setup walkthrough', 'beginner tutorial'],
  },

  // Exports, Captures & Keys
  {
    id: 'dl-captures',
    title: 'Captures Lab & PCAP / Wireshark Exports',
    category: 'downloads',
    categoryLabel: 'Download',
    destinationLabel: 'Recon & RF → Captures',
    description: 'View, filter, and export saved packet captures, handshakes, and telemetry in PCAP, JSON, or CSV.',
    icon: 'download',
    targetTab: 'captures',
    keywords: ['download', 'captures', 'pcap', 'export', 'logs', 'wireshark', 'tshark', 'handshakes', 'csv', 'json', 'save'],
    phrases: ['export pcap files', 'view saved captures', 'download wireshark logs'],
  },
  {
    id: 'action-capture-settings',
    title: 'Capture Export Formats & Storage Settings',
    category: 'tasks',
    categoryLabel: 'Activity',
    destinationLabel: 'Capture Settings Modal',
    description: 'Configure automatic PCAP/JSON export formats, retention limits, and backup directories.',
    icon: 'sliders',
    actionId: 'open-capture-settings',
    keywords: ['capture', 'export', 'settings', 'format', 'pcap', 'storage', 'retention'],
    phrases: ['configure capture exports', 'change pcap export settings'],
  },
  {
    id: 'dl-keys',
    title: 'API Keys, AI Providers & Vault Settings',
    category: 'tabs',
    categoryLabel: 'Page',
    destinationLabel: 'Recon & RF → API Keys',
    description: 'Manage AI model providers, OSINT API keys, vault credentials, and encrypted workspace sync.',
    icon: 'file-text',
    targetTab: 'api-keys',
    keywords: ['api', 'keys', 'vault', 'credentials', 'settings', 'sync', 'gemini', 'openai', 'ollama', 'shodan', 'virustotal'],
    phrases: ['add api keys', 'configure ai provider', 'manage vault secrets'],
  },

  // Protocols
  {
    id: 'proto-wifi',
    title: 'Wi-Fi 802.11 / WPA2 / WPA3 / Deauth Protocol',
    category: 'protocols',
    categoryLabel: 'Protocol',
    destinationLabel: 'Floating Live Packet Monitor',
    description: '802.11 management frames, beacons, probe requests, deauthentication alerts, and 4-way handshakes.',
    icon: 'wifi',
    actionId: 'open-packet-viewer',
    keywords: ['wifi', '802.11', 'deauth', 'wpa2', 'wpa3', 'handshake', 'beacon', 'probe', 'ssid', 'bssid', 'protocol'],
    phrases: ['802.11 wifi frames', 'wpa2 handshake protocol', 'detect wifi deauth'],
  },
  {
    id: 'proto-ble',
    title: 'Bluetooth Low Energy (BLE / GATT) Protocol',
    category: 'protocols',
    categoryLabel: 'Protocol',
    destinationLabel: 'Recon & RF → Audio & BLE',
    description: 'BLE advertising packets, GATT characteristics, UUID services, and audio stream inspection.',
    icon: 'bluetooth',
    targetTab: 'ble-audio',
    keywords: ['ble', 'bluetooth', 'gatt', 'advertising', 'beacon', 'lowenergy', 'uuid', 'protocol'],
    phrases: ['ble gatt protocol', 'bluetooth low energy packets'],
  },
  {
    id: 'proto-subghz',
    title: 'Sub-GHz RF & LoRa (433 / 868 / 915 MHz)',
    category: 'protocols',
    categoryLabel: 'Protocol',
    destinationLabel: 'Cockpit → Hardware Gear',
    description: 'ISM band RF telemetry, LoRa Meshtastic packets, and SDR sub-GHz frequency analysis.',
    icon: 'radio',
    targetTab: 'hardware',
    keywords: ['subghz', 'lora', '433mhz', '868mhz', '915mhz', 'ism', 'rf', 'sdr', 'protocol'],
    phrases: ['lora mesh protocol', 'sub ghz frequency'],
  },
  {
    id: 'proto-tcp',
    title: 'TCP/IP, DNS, HTTP & Tor Onion Protocols',
    category: 'protocols',
    categoryLabel: 'Protocol',
    destinationLabel: 'Defense & Net → Tor',
    description: 'Network transport layers, DNS queries, Tor onion circuits, and packet-level inspection.',
    icon: 'globe',
    targetTab: 'tor',
    keywords: ['tcp', 'ip', 'udp', 'dns', 'http', 'https', 'tor', 'routing', 'network', 'packets', 'protocol'],
    phrases: ['tcp ip networking', 'dns and tor routing'],
  },

  // Urban Poacher Token Store, Pre-Flashed Hardware, Holder Cash-Out & AI Big Brain Bills
  {
    id: 'action-token-store',
    title: 'Urban Poacher Token Store & Live AI Big Brain Parity',
    category: 'tasks',
    categoryLabel: 'Store',
    destinationLabel: 'Urban Poacher Token Modal → Buy Tokens',
    description:
      'Buy Urban Poacher Tokens (UPC) at live 1:1 AI Big Brain Token dollar value via Card, Apple/Google Pay, ACH, or PayPal/Venmo, and check Free Monthly Big Brain allowance.',
    icon: 'zap',
    actionId: 'open-token-store',
    keywords: ['urban', 'poacher', 'token', 'tokens', 'upc', 'coin', 'buy', 'purchase', 'exchange', 'rate', 'parity', 'free', 'monthly'],
    phrases: ['buy urban poacher tokens', 'check token exchange rate', 'add more ai tokens', 'free monthly tokens'],
  },
  {
    id: 'action-hardware-store',
    title: 'Pre-Flashed Plug & Play Hardware Storefront ($20+ USB, SSD, Pi 5 & Heltec T114 v2)',
    category: 'hardware',
    categoryLabel: 'Storefront',
    destinationLabel: 'Urban Poacher Token Modal → Hardware ($20+)',
    description:
      'Order pre-flashed ZERO=TRACE USB/SSD drives (Windows, Kali, Parrot at $20+S&H), Raspberry Pi 5 FULL OPERATING SYSTEM media ($20+S&H), and Heltec T114 v2 pre-flashed with Naughty Platypus.',
    icon: 'hard-drive',
    actionId: 'open-hardware-store',
    keywords: ['preflashed', 'store', 'storefront', 'buy', 'order', 'zerotrace', 'usb', 'ssd', 'heltec', 't114', 'naughty', 'platypus', 'hardware', '20'],
    phrases: [
      'buy preflashed usb drive',
      'order heltec t114 v2 naughty platypus',
      'zero trace kali windows parrot usb',
      'buy pi 5 full operating system sd card',
    ],
  },
  {
    id: 'action-cashout-desk',
    title: 'Cash Out Urban Poacher Tokens to USD & Legal Compliance',
    category: 'tasks',
    categoryLabel: 'Cash Out',
    destinationLabel: 'Urban Poacher Token Modal → Cash Out & Legal',
    description:
      'Redeem purchased or received Urban Poacher Tokens back to USD at live AI Big Brain Token value (ACH, PayPal/Venmo, Instant Debit, Check) with full SEC/FinCEN/IRS/PCI-DSS disclosures.',
    icon: 'shield',
    actionId: 'open-cashout-desk',
    keywords: ['cashout', 'cash', 'redeem', 'withdraw', 'usd', 'dollar', 'payout', 'holder', 'legal', 'compliance', 'fincen', 'irs', 'pci'],
    phrases: ['cash out urban poacher tokens', 'redeem tokens for dollars', 'withdraw upc to usd', 'token legal compliance'],
  },
  {
    id: 'action-big-brain-bills',
    title: 'AI Big Brain Token Bills (Auto-Pay & Zero-Overdraft Pause)',
    category: 'tasks',
    categoryLabel: 'Billing',
    destinationLabel: 'Urban Poacher Token Modal → Big Brain Bills',
    description:
      'Pay AI Big Brain token bills seamlessly and automatically with Urban Poacher Tokens, protected by strict zero-overdraft pausing and 1-click top-up estimates.',
    icon: 'sparkles',
    actionId: 'open-big-brain-bills',
    keywords: ['big', 'brain', 'bigbrain', 'bill', 'bills', 'billing', 'autopay', 'pay', 'invoice', 'overdraft', 'pause', 'usage'],
    phrases: ['pay big brain token bill', 'ai big brain billing', 'check auto pay bills', 'zero overdraft pause'],
  },
];

export function tokenizePlainEnglish(input: string): string[] {
  const rawTokens = input
    .toLowerCase()
    .replace(/[^a-z0-9.+_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (rawTokens.length === 0) return [];
  const meaningful = rawTokens.filter((t) => !STOP_WORDS.has(t));
  // If user typed only stop words, keep raw tokens so we still attempt a match
  return meaningful.length > 0 ? meaningful : rawTokens;
}

function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ing') && token.length > 5) return token.slice(0, -3);
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 3) return token.slice(0, -1);
  if (token.endsWith('ed') && token.length > 4) return token.slice(0, -2);
  return token;
}

function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) {
        i++;
      } else if (b.length > a.length) {
        j++;
      } else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

export function rankPlainEnglishSearch(
  rawQuery: string,
  options?: {
    category?: SearchCategory;
    catalog?: SearchCatalogEntry[];
    limit?: number;
  }
): RankedSearchResult[] {
  const category = options?.category ?? 'all';
  const catalog = options?.catalog ?? PLATYPI_SEARCH_CATALOG;
  const limit = options?.limit ?? 12;

  const categoryFiltered = catalog.filter(
    (entry) => category === 'all' || entry.category === category
  );

  const normalizedQuery = rawQuery.trim().toLowerCase();
  if (!normalizedQuery) {
    return categoryFiltered.slice(0, limit).map((entry, idx) => ({
      entry,
      score: Math.max(10, 100 - idx),
      confidence: idx === 0 ? 'Best Match' : 'Related',
      matchedTerms: [],
    }));
  }

  const tokens = tokenizePlainEnglish(normalizedQuery);
  const scored: RankedSearchResult[] = [];

  for (const entry of categoryFiltered) {
    const titleLower = entry.title.toLowerCase();
    const descLower = entry.description.toLowerCase();
    const destLower = entry.destinationLabel.toLowerCase();
    const phrasesLower = (entry.phrases ?? []).map((p) => p.toLowerCase());
    const keywordSet = entry.keywords.map((k) => k.toLowerCase());
    const titleWords = titleLower.split(/[^a-z0-9.+_-]+/).filter(Boolean);
    const descWords = descLower.split(/[^a-z0-9.+_-]+/).filter(Boolean);

    let score = 0;
    const matchedTerms = new Set<string>();

    // Whole-query boosts
    if (titleLower === normalizedQuery) {
      score += 140;
      matchedTerms.add(normalizedQuery);
    } else if (titleLower.startsWith(normalizedQuery)) {
      score += 95;
      matchedTerms.add(normalizedQuery);
    } else if (titleLower.includes(normalizedQuery)) {
      score += 75;
      matchedTerms.add(normalizedQuery);
    }

    for (const phrase of phrasesLower) {
      if (phrase === normalizedQuery) {
        score += 110;
        matchedTerms.add(normalizedQuery);
      } else if (phrase.includes(normalizedQuery) || normalizedQuery.includes(phrase)) {
        score += 55;
        matchedTerms.add(phrase);
      }
    }

    if (descLower.includes(normalizedQuery)) {
      score += 32;
      matchedTerms.add(normalizedQuery);
    }

    // Per-token plain-English + synonym + typo-tolerant scoring
    let matchedTokenCount = 0;
    for (const token of tokens) {
      const stemmed = stemToken(token);
      const synonyms = new Set<string>([
        ...(SYNONYM_MAP[token] ?? []),
        ...(SYNONYM_MAP[stemmed] ?? []),
      ]);

      let tokenBest = 0;

      if (titleWords.some((w) => w === token || stemToken(w) === stemmed)) {
        tokenBest = Math.max(tokenBest, 52);
      } else if (titleWords.some((w) => w.startsWith(token) || (stemmed.length >= 3 && w.startsWith(stemmed)))) {
        tokenBest = Math.max(tokenBest, 40);
      } else if (titleLower.includes(token)) {
        tokenBest = Math.max(tokenBest, 34);
      }

      if (keywordSet.some((kw) => kw === token || stemToken(kw) === stemmed)) {
        tokenBest = Math.max(tokenBest, 44);
      } else if (keywordSet.some((kw) => kw.includes(token) || (token.length >= 3 && token.includes(kw)))) {
        tokenBest = Math.max(tokenBest, 28);
      }

      if (destLower.includes(token)) {
        tokenBest = Math.max(tokenBest, 26);
      }

      if (phrasesLower.some((p) => p.includes(token) || (stemmed.length >= 3 && p.includes(stemmed)))) {
        tokenBest = Math.max(tokenBest, 30);
      }

      if (descWords.some((w) => w === token || stemToken(w) === stemmed || w.startsWith(token))) {
        tokenBest = Math.max(tokenBest, 18);
      }

      // Plain-English synonym expansion
      if (tokenBest < 28 && synonyms.size > 0) {
        for (const syn of synonyms) {
          if (
            titleWords.some((w) => w === syn || w.startsWith(syn)) ||
            keywordSet.includes(syn)
          ) {
            tokenBest = Math.max(tokenBest, 26);
            break;
          }
          if (descLower.includes(syn) || phrasesLower.some((p) => p.includes(syn))) {
            tokenBest = Math.max(tokenBest, 16);
          }
        }
      }

      // Typo tolerance (1-character edit distance for >= 4-char words)
      if (tokenBest === 0 && token.length >= 4) {
        const fuzzyHit =
          titleWords.some((w) => w.length >= 4 && isWithinEditDistanceOne(token, w)) ||
          keywordSet.some((kw) => kw.length >= 4 && isWithinEditDistanceOne(token, kw));
        if (fuzzyHit) {
          tokenBest = 14;
        }
      }

      if (tokenBest > 0) {
        matchedTokenCount += 1;
        matchedTerms.add(token);
        score += tokenBest;
      }
    }

    // Coverage bonus when user typed multi-word plain English and most words matched
    if (tokens.length > 1 && matchedTokenCount > 0) {
      const ratio = matchedTokenCount / tokens.length;
      score += Math.round(ratio * 42);
      if (matchedTokenCount === tokens.length) {
        score += 20;
      }
    }

    if (score > 0) {
      scored.push({
        entry,
        score,
        confidence: 'Related',
        matchedTerms: Array.from(matchedTerms),
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.title.localeCompare(b.entry.title);
  });

  const topScore = scored[0]?.score ?? 0;
  return scored.slice(0, limit).map((item, idx) => ({
    ...item,
    confidence:
      idx === 0 && item.score >= 30
        ? 'Best Match'
        : topScore > 0 && item.score >= topScore * 0.65
          ? 'High Match'
          : 'Related',
  }));
}
