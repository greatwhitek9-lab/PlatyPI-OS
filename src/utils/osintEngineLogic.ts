export type TargetOsDistro = 'kali' | 'parrot' | 'linux' | 'windows' | 'macos';

export interface OsBootProfile {
  id: TargetOsDistro;
  name: string;
  shortLabel: string;
  usbLauncher: string;
  shellLabel: 'Bash (~ $)' | 'PowerShell (Win)' | 'Zsh / Bash (~ %)';
  bootStrategy: string;
  coreTools: string[];
  setupCommand: string;
}

export const OS_BOOT_PROFILES: OsBootProfile[] = [
  {
    id: 'kali',
    name: 'PlatyPi OS for Kali',
    shortLabel: 'Kali',
    usbLauncher: 'PlatyPi-Kali.run · Launch-PlatyPi.sh',
    shellLabel: 'Bash (~ $)',
    bootStrategy:
      'Plug the Ventoy flash drive into Kali Linux and run ./PlatyPi-Kali.run (or ./Launch-PlatyPi.sh) to run portably over Kali OR install permanently with ./PlatyPi-Kali.run --install. Auto-links tshark, nmap, whois, dig, iw, and exiftool.',
    coreTools: ['tshark', 'nmap', 'whois', 'dig', 'exiftool', 'airmon-ng', 'hackrf_info'],
    setupCommand: 'chmod +x PlatyPi-Kali.run && ./PlatyPi-Kali.run',
  },
  {
    id: 'parrot',
    name: 'PlatyPi OS for Parrot',
    shortLabel: 'Parrot',
    usbLauncher: 'PlatyPi-Parrot.run · Launch-PlatyPi.sh',
    shellLabel: 'Bash (~ $)',
    bootStrategy:
      'Plug the Ventoy drive into Parrot OS (Home or Security) and run ./PlatyPi-Parrot.run to launch straight off USB over Parrot OR install permanently with --install. Keeps captures, Gotchis, AI vault, and passive OSINT alongside Anonsurf & SDR.',
    coreTools: ['tshark', 'nmap', 'whois', 'dig', 'exiftool', 'iw', 'rtl_test'],
    setupCommand: 'chmod +x PlatyPi-Parrot.run && ./PlatyPi-Parrot.run',
  },
  {
    id: 'linux',
    name: 'PlatyPi OS for Raspberry Pi & Linux',
    shortLabel: 'Linux / Pi 5',
    usbLauncher: 'PlatyPi-PiOS.run · Launch-PlatyPi.sh',
    shellLabel: 'Bash (~ $)',
    bootStrategy:
      'Run ./PlatyPi-PiOS.run or ./Launch-PlatyPi.sh directly from your Ventoy USB /PlatyPi folder over Ubuntu, Debian, or Raspberry Pi OS, or install permanently onto your Pi SD card with 5" & 7" Pi Touch 2 support.',
    coreTools: ['tshark', 'whois', 'dig', 'nmcli', 'ss', 'hackrf_info'],
    setupCommand: 'chmod +x PlatyPi-PiOS.run && ./PlatyPi-PiOS.run',
  },
  {
    id: 'windows',
    name: 'PlatyPi OS for Windows',
    shortLabel: 'Windows',
    usbLauncher: 'PlatyPi.exe · Launch-PlatyPi.bat',
    shellLabel: 'PowerShell (Win)',
    bootStrategy:
      'Run PlatyPi.exe or Launch-PlatyPi.bat straight off your Ventoy flash drive over Windows 10/11 (zero host changes), or choose Permanent Install to pin PlatyPi OS, Wireshark/Npcap helpers, and local AI vault onto the machine.',
    coreTools: ['Wireshark / tshark', 'Npcap', 'netsh wlan', 'Resolve-DnsName', 'llama-server.exe'],
    setupCommand: 'Launch-PlatyPi.bat',
  },
  {
    id: 'macos',
    name: 'PlatyPi OS for Mac',
    shortLabel: 'Apple macOS',
    usbLauncher: 'PlatyPi-macOS.command',
    shellLabel: 'Zsh / Bash (~ %)',
    bootStrategy:
      'Plug the Ventoy drive into Intel or Apple Silicon Mac (exFAT mounts under /Volumes) and run ./PlatyPi-macOS.command to run portably over macOS OR install permanently into Applications with local Metal llama.cpp AI.',
    coreTools: ['tshark', 'whois', 'dig', 'wdutil', 'lsof', 'exiftool', 'hackrf_info'],
    setupCommand: 'chmod +x PlatyPi-macOS.command && ./PlatyPi-macOS.command',
  },
];

export const VENTOY_LIVE_FIND_COMMAND =
  'bash -c \'F=$(find /media /mnt /run/media /Volumes -maxdepth 4 \\( -name "Launch-PlatyPi.sh" -o -name "PlatyPi-Kali.run" \\) 2>/dev/null | head -n1); echo "Found: $F"; [ -n "$F" ] && bash "$F"\'';

export const VENTOY_DRIVE_FOLDERS: Array<{ folder: string; purpose: string; osScope: string }> = [
  {
    folder: '/PlatyPi/',
    purpose:
      'Tailored PlatyPi OS variants (PlatyPi.exe, PlatyPi-macOS.command, PlatyPi-Kali.run, PlatyPi-Parrot.run, PlatyPi-PiOS.run, PlatyPi.apk) — run off USB or install permanently',
    osScope: 'Windows · Mac · Kali · Parrot · Pi 5 · Android',
  },
  {
    folder: '/PlatyPi/platypi_system/models/',
    purpose:
      'Local LLM & Big Brain AI Vault (gemma4-e4b, qwen2.5-7b, deepseek-r1-8b, llama3.2-3b, whisper.cpp) + Download-AI-Models.sh / .bat & platypi_router.py',
    osScope: 'Offline & Tethered Hybrid AI Engine',
  },
  {
    folder: '/ventoy/',
    purpose: 'ventoy.json display config + platypi_system/.ventoyignore (keeps Ventoy menu clean so engine files do not appear as host ISOs)',
    osScope: 'Shared Ventoy USB Config & Exclusions',
  },
];

export type OsintTargetKind = 'domain' | 'public-ip' | 'mac-oui';

export interface ParsedOsintTarget {
  valid: boolean;
  kind?: OsintTargetKind;
  normalized?: string;
  error?: string;
}

const KNOWN_OUI_VENDORS: Record<string, { vendor: string; note: string }> = {
  '00:25:DF': { vendor: 'Axon Enterprise', note: 'Body-worn camera / fleet telemetry OUI' },
  'D4:25:CC': { vendor: 'Axon Enterprise', note: 'Body-worn camera / fleet telemetry OUI' },
  '00:0E:C6': { vendor: 'Motorola Solutions', note: 'Public safety / enterprise radio equipment' },
  '58:96:1D': { vendor: 'Flock Safety', note: 'Automated license plate reader (ALPR) hardware OUI' },
  '70:C9:4E': { vendor: 'Flock Safety', note: 'Automated license plate reader (ALPR) node OUI' },
  'B4:1E:52': { vendor: 'Flock Safety', note: 'External battery / solar ALPR telemetry unit' },
  '90:03:B7': { vendor: 'Parrot Drones', note: 'Parrot UAS / consumer or commercial drone Wi-Fi' },
  'A0:14:3D': { vendor: 'Parrot Drones', note: 'Parrot UAS / telemetry link OUI' },
  '60:60:1F': { vendor: 'DJI Technology', note: 'DJI UAS / aerial platform OUI' },
  '34:D2:62': { vendor: 'DJI Technology', note: 'DJI UAS / controller OUI' },
  '18:D7:93': { vendor: 'Autel Robotics', note: 'Autel UAS / drone radio OUI' },
  '38:1D:14': { vendor: 'Skydio', note: 'Skydio autonomous drone OUI' },
  '00:40:8C': { vendor: 'Axis Communications', note: 'IP surveillance camera hardware OUI' },
  'AC:CC:8E': { vendor: 'Axis Communications', note: 'IP surveillance camera hardware OUI' },
  'B4:A3:82': { vendor: 'Hikvision', note: 'Network camera / NVR hardware OUI' },
  '44:19:B6': { vendor: 'Hikvision', note: 'Network camera / NVR hardware OUI' },
  'E4:5F:01': { vendor: 'Raspberry Pi Foundation', note: 'Raspberry Pi embedded Linux board' },
  'DC:A6:32': { vendor: 'Raspberry Pi Foundation', note: 'Raspberry Pi 4 / Pi 400 interface' },
  '2C:CF:67': { vendor: 'Raspberry Pi Foundation', note: 'Raspberry Pi 5 interface' },
  '00:C0:CA': { vendor: 'Alfa Network', note: 'External USB high-gain Wi-Fi adapter (monitor-capable)' },
  'E8:94:F6': { vendor: 'TP-Link Technologies', note: 'Consumer / field Wi-Fi adapter OUI' },
};

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return true;
  const octets = m.slice(1).map(Number);
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrReservedIpv6(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean.includes(':')) return true;
  if (
    clean === '::' ||
    clean === '::1' ||
    clean.startsWith('::ffff:') ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    clean.startsWith('ff')
  ) {
    return true;
  }
  return false;
}

export function parseOsintTarget(rawInput: string): ParsedOsintTarget {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a public domain, public IP address, or MAC / OUI prefix.' };
  }
  if (trimmed.length > 253 || /[\s\r\n\0;|&$`<>'"\\]/.test(trimmed)) {
    return { valid: false, error: 'Target contains whitespace or disallowed characters.' };
  }

  // Strip accidental http(s):// wrapper for convenience
  const stripped = trimmed.replace(/^https?:\/\//i, '').split('/')[0].trim();

  // Check MAC or 3-byte OUI prefix (e.g. 90:03:B7 or 90-03-B7-11-22-33)
  const macNorm = stripped.toUpperCase().replace(/-/g, ':');
  if (/^([0-9A-F]{2}:){2}[0-9A-F]{2}(:[0-9A-F]{2}){0,3}$/.test(macNorm)) {
    return { valid: true, kind: 'mac-oui', normalized: macNorm };
  }

  // Check IPv4
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(stripped)) {
    if (isPrivateOrReservedIpv4(stripped)) {
      return {
        valid: false,
        error: 'Private, loopback, or reserved IPv4 addresses stay local—use Local Labs instead of external OSINT.',
      };
    }
    return { valid: true, kind: 'public-ip', normalized: stripped };
  }

  // Check IPv6
  if (stripped.includes(':') && /^[0-9a-fA-F:]+$/.test(stripped)) {
    if (isPrivateOrReservedIpv6(stripped)) {
      return {
        valid: false,
        error: 'Loopback, link-local, or ULA IPv6 addresses are blocked from external lookups.',
      };
    }
    return { valid: true, kind: 'public-ip', normalized: stripped.toLowerCase() };
  }

  // Check public domain name
  const domain = stripped.toLowerCase().replace(/\.$/, '');
  if (
    domain === 'localhost' ||
    domain.endsWith('.local') ||
    domain.endsWith('.internal') ||
    domain.endsWith('.lan') ||
    domain.endsWith('.home.arpa')
  ) {
    return {
      valid: false,
      error: 'Internal or .local hostnames are excluded from public OSINT resolution.',
    };
  }

  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) {
    return {
      valid: false,
      error: 'Enter a valid public domain (e.g. example.com), public IP, or MAC prefix (e.g. 90:03:B7).',
    };
  }

  return { valid: true, kind: 'domain', normalized: domain };
}

export function lookupMacVendorAndSignature(macOrOui: string): {
  oui: string;
  vendor: string;
  classificationNote: string;
  locallyAdministered: boolean;
} {
  const norm = macOrOui.trim().toUpperCase().replace(/-/g, ':');
  const parts = norm.split(':').filter(Boolean);
  const oui = parts.slice(0, 3).join(':');
  const firstOctet = Number.parseInt(parts[0] || '0', 16);
  const locallyAdministered = Boolean(Number.isFinite(firstOctet) && (firstOctet & 0x02) !== 0);
  const known = KNOWN_OUI_VENDORS[oui];
  if (known) {
    return {
      oui,
      vendor: known.vendor,
      classificationNote: known.note,
      locallyAdministered,
    };
  }
  return {
    oui,
    vendor: locallyAdministered
      ? 'Randomized / Locally Administered MAC (Privacy Bit Set)'
      : 'Unclassified IEEE OUI Prefix',
    classificationNote: locallyAdministered
      ? 'Modern smartphones/laptops randomize the second hex nibble (bit 1 = 1) during passive probing.'
      : 'Check IEEE MA-L / Wireshark manuf database locally inside Kali/Parrot (/usr/share/wireshark/manuf).',
    locallyAdministered,
  };
}

export function buildPassiveOsintPlaybook(
  goal: string,
  distro: TargetOsDistro
): {
  title: string;
  shell: 'Bash (~ $)' | 'PowerShell (Win)' | 'Zsh / Bash (~ %)';
  commands: string;
  notes: string[];
} {
  const lower = goal.toLowerCase();

  if (distro === 'windows') {
    if (/dns|domain|whois|spf|dmarc/i.test(lower)) {
      return {
        title: 'Windows Passive Domain & DNS Hygiene Audit',
        shell: 'PowerShell (Win)',
        commands: `# Read-Only Public DNS & Email Authentication Audit (Windows PowerShell)
$domain = "example.com"
Resolve-DnsName -Name $domain -Type A,AAAA,MX,NS,TXT | Format-Table -AutoSize
Resolve-DnsName -Name "_dmarc.$domain" -Type TXT -ErrorAction SilentlyContinue | Format-Table -AutoSize`,
        notes: [
          'Uses built-in Windows PowerShell DNS resolution without scanning ports.',
          'Run in Windows PowerShell (not ~ $ Bash).',
        ],
      };
    }
    return {
      title: 'Windows Passive Network & Adapter Recon Check',
      shell: 'PowerShell (Win)',
      commands: `# Passive Local Adapter, Wireless & Firewall Posture (Windows PowerShell)
netsh wlan show interfaces
Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction | Format-Table -AutoSize`,
      notes: [
        'Inspects your own Windows Wi-Fi security mode and firewall posture read-only.',
      ],
    };
  }

  if (distro === 'macos') {
    if (/dns|domain|whois|spf|dmarc|sub/i.test(lower)) {
      return {
        title: 'Apple macOS Passive Domain, RDAP & DNS Recon',
        shell: 'Zsh / Bash (~ %)',
        commands: `#!/usr/bin/env bash
# Passive OSINT Domain & Email Auth Inspection on macOS (~ %)
TARGET="example.com"
dig +short A AAAA MX NS TXT "$TARGET"
dig +short TXT "_dmarc.$TARGET"
whois "$TARGET" | grep -iE "Registrar|Creation Date|Expiry|Name Server"`,
        notes: [
          'Built-in dig and whois work natively on Intel & Apple Silicon Macs.',
          'Read-only public registry lookup with zero active host probing.',
        ],
      };
    }
    if (/exif|meta|photo|image|file/i.test(lower)) {
      return {
        title: 'Apple macOS EXIF & Metadata Hygiene Check',
        shell: 'Zsh / Bash (~ %)',
        commands: `#!/usr/bin/env bash
# Inspect file metadata on macOS (~ %) via exiftool or built-in mdls
if command -v exiftool >/dev/null 2>&1; then
  exiftool ./sample_file.jpg | grep -iE "GPS|Camera|Software|Create Date"
else
  mdls ./sample_file.jpg
fi`,
        notes: [
          'Uses exiftool (Homebrew) or macOS built-in Spotlight metadata inspector (mdls).',
        ],
      };
    }
    return {
      title: 'Apple macOS Passive Wi-Fi, Port & SDR Check',
      shell: 'Zsh / Bash (~ %)',
      commands: `#!/usr/bin/env bash
# Passive macOS Wi-Fi & Listening Socket Check (~ %)
networksetup -listallhardwareports
lsof -i -P -n | grep LISTEN
if command -v tshark >/dev/null 2>&1; then tshark -D; fi`,
      notes: [
        'Uses built-in macOS networksetup and lsof (no root required for basic listening inspection).',
      ],
    };
  }

  // Kali / Parrot / Linux (~ $ Bash)
  if (/dns|domain|whois|spf|dmarc|sub/i.test(lower)) {
    return {
      title: `${distro === 'kali' ? 'Kali' : distro === 'parrot' ? 'Parrot' : 'Linux'} Passive Domain, RDAP & DNS Recon`,
      shell: 'Bash (~ $)',
      commands: `#!/usr/bin/env bash
# Passive OSINT Domain & Email Auth Inspection (~ $ Bash — Zero Active Scanning)
TARGET="example.com"
dig +short A AAAA MX NS TXT "$TARGET"
dig +short TXT "_dmarc.$TARGET"
whois "$TARGET" | grep -iE "Registrar|Creation Date|Registry Expiry|Name Server"`,
      notes: [
        'Works natively on Kali Linux, Parrot OS, Ubuntu/Debian, and Raspberry Pi.',
        'Purely passive public DNS & WHOIS lookup — sends zero packets to target hosts.',
      ],
    };
  }

  if (/exif|meta|photo|image|file/i.test(lower)) {
    return {
      title: `${distro === 'kali' ? 'Kali' : distro === 'parrot' ? 'Parrot' : 'Linux'} EXIF & Document Metadata Audit`,
      shell: 'Bash (~ $)',
      commands: `#!/usr/bin/env bash
# Check and review public file metadata before sharing (~ $ Bash)
exiftool ./sample_file.jpg | grep -iE "GPS|Camera|Software|Create Date|Creator"`,
      notes: [
        'Preinstalled or one-package install (apt install libimage-exiftool-perl) on Kali & Parrot.',
        'Great for catching accidental GPS or author metadata leaks before publishing files.',
      ],
    };
  }

  return {
    title: `${distro === 'kali' ? 'Kali' : distro === 'parrot' ? 'Parrot' : 'Linux'} Passive Wi-Fi, Port & SDR Environment Check`,
    shell: 'Bash (~ $)',
    commands: `#!/usr/bin/env bash
# Passive RF, Listening Socket & Firewall Inventory (~ $ Bash)
if command -v nmcli >/dev/null 2>&1; then nmcli -f IN-USE,SSID,BSSID,CHAN,SIGNAL,SECURITY dev wifi; fi
if command -v ss >/dev/null 2>&1; then ss -tuln; fi
if command -v tshark >/dev/null 2>&1; then tshark -D; fi`,
    notes: [
      'Uses native Kali/Parrot/Linux read-only utilities (nmcli, ss, tshark -D).',
      'Paste directly into any ~ $ Linux, Kali, or Parrot terminal.',
    ],
  };
}
