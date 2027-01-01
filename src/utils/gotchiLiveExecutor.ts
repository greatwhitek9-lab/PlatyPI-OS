export type GotchiLiveToolKind =
  | 'http-posture'
  | 'dns-rdap'
  | 'cidr-topology'
  | 'host-wireless'
  | 'host-packet'
  | 'binary-check';

export interface CidrTopologyResult {
  valid: boolean;
  cidr: string;
  ip: string;
  prefix: number;
  netmask: string;
  networkAddress: string;
  broadcastAddress: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: number;
  usableHosts: number;
  recommendedSubnets: number;
  isPrivate: boolean;
  error?: string;
}

export interface ExtractedLiveTargets {
  urls: string[];
  domains: string[];
  cidrs: string[];
}

export interface GotchiLiveToolExecutionResult {
  ok: boolean;
  mode: 'live' | 'unavailable' | 'error';
  kind: GotchiLiveToolKind;
  toolName: string;
  mcpCommand: string;
  target: string;
  exitCode: number | null;
  latencyMs: number;
  executedAt: string;
  stdout: string;
  summary: string;
  binaryStatus?: {
    binary: string;
    installed: boolean;
    path: string | null;
  };
  data?: Record<string, unknown>;
  unavailableReason?: string;
}

/**
 * Exact static allowlist of CLI binaries whose presence on PATH may be checked read-only.
 */
export const SAFE_PROBE_BINARY_MAP: Record<string, string> = {
  nmap: 'nmap',
  tshark: 'tshark',
  tcpdump: 'tcpdump',
  wireshark: 'wireshark',
  openssl: 'openssl',
  curl: 'curl',
  dig: 'dig',
  whois: 'whois',
  nikto: 'nikto',
  ffuf: 'ffuf',
  httpx: 'httpx',
  subfinder: 'subfinder',
  amass: 'amass',
  theharvester: 'theHarvester',
  sqlmap: 'sqlmap',
  john: 'john',
  hashcat: 'hashcat',
  binwalk: 'binwalk',
  ghidra: 'ghidra',
  radare2: 'radare2',
  r2: 'r2',
  yara: 'yara',
  volatility: 'vol',
  aircrack: 'aircrack-ng',
  'aircrack-ng': 'aircrack-ng',
  kismet: 'kismet',
  rtl_433: 'rtl_433',
  ubertooth: 'ubertooth-rx',
  suricata: 'suricata',
  zeek: 'zeek',
  python3: 'python3',
  git: 'git',
  semgrep: 'semgrep',
  trivy: 'trivy',
  grype: 'grype',
  syft: 'syft',
  nuclei: 'nuclei',
  gobuster: 'gobuster',
  feroxbuster: 'feroxbuster',
  dirsearch: 'dirsearch',
  whatweb: 'whatweb',
  wpscan: 'wpscan',
  masscan: 'masscan',
  bettercap: 'bettercap',
  ettercap: 'ettercap',
  bluetoothctl: 'bluetoothctl',
  btmon: 'btmon',
};

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    result = ((result << 8) | n) >>> 0;
  }
  return result >>> 0;
}

function uint32ToIpv4(value: number): string {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join('.');
}

function isPrivateIpv4Uint(u: number): boolean {
  const a = (u >>> 24) & 0xff;
  const b = (u >>> 16) & 0xff;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/**
 * Computes real IPv4 CIDR network math without hardcoded stubs.
 */
export function calculateCidrTopology(rawInput: string): CidrTopologyResult {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?$/);
  if (!match) {
    return {
      valid: false,
      cidr: trimmed,
      ip: '',
      prefix: 0,
      netmask: '',
      networkAddress: '',
      broadcastAddress: '',
      firstUsable: '',
      lastUsable: '',
      totalAddresses: 0,
      usableHosts: 0,
      recommendedSubnets: 0,
      isPrivate: false,
      error: 'Enter a valid IPv4 CIDR (for example, 192.168.10.0/24 or 10.0.0.0/16).',
    };
  }

  const ipStr = match[1];
  const prefix = match[2] !== undefined ? Number(match[2]) : 24;
  const ipUint = ipv4ToUint32(ipStr);
  if (ipUint === null || prefix < 0 || prefix > 32) {
    return {
      valid: false,
      cidr: trimmed,
      ip: ipStr,
      prefix,
      netmask: '',
      networkAddress: '',
      broadcastAddress: '',
      firstUsable: '',
      lastUsable: '',
      totalAddresses: 0,
      usableHosts: 0,
      recommendedSubnets: 0,
      isPrivate: false,
      error: 'Invalid IPv4 address or CIDR prefix (must be /0 through /32).',
    };
  }

  const maskUint = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const networkUint = (ipUint & maskUint) >>> 0;
  const wildcardUint = (~maskUint) >>> 0;
  const broadcastUint = (networkUint | wildcardUint) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts: number;
  let firstUsable: string;
  let lastUsable: string;
  if (prefix === 32) {
    usableHosts = 1;
    firstUsable = uint32ToIpv4(networkUint);
    lastUsable = uint32ToIpv4(networkUint);
  } else if (prefix === 31) {
    usableHosts = 2;
    firstUsable = uint32ToIpv4(networkUint);
    lastUsable = uint32ToIpv4(broadcastUint);
  } else {
    usableHosts = Math.max(0, totalAddresses - 2);
    firstUsable = uint32ToIpv4((networkUint + 1) >>> 0);
    lastUsable = uint32ToIpv4((broadcastUint - 1) >>> 0);
  }

  // How many standard /24 subnets (or /30 point-to-point segments if smaller than /24) fit cleanly
  const recommendedSubnets =
    prefix <= 24 ? Math.pow(2, 24 - prefix) : prefix <= 28 ? Math.pow(2, 30 - prefix) : 1;

  return {
    valid: true,
    cidr: `${uint32ToIpv4(networkUint)}/${prefix}`,
    ip: ipStr,
    prefix,
    netmask: uint32ToIpv4(maskUint),
    networkAddress: uint32ToIpv4(networkUint),
    broadcastAddress: uint32ToIpv4(broadcastUint),
    firstUsable,
    lastUsable,
    totalAddresses,
    usableHosts,
    recommendedSubnets,
    isPrivate: isPrivateIpv4Uint(networkUint),
  };
}

/**
 * Extracts real HTTP(S) URLs, public-style domain names, and IPv4 CIDRs from user text.
 */
export function extractLiveTargetsFromText(text: string): ExtractedLiveTargets {
  const urlMatches = text.match(/https?:\/\/[^\s"'<>),;]+/gi) ?? [];
  const urls = Array.from(new Set(urlMatches.map((u) => u.replace(/[.,;:!?]+$/, ''))));

  const cidrMatches = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\/\d{1,2}\b/g) ?? [];
  const cidrs = Array.from(new Set(cidrMatches)).filter((c) => calculateCidrTopology(c).valid);

  const domainCandidates =
    text.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|app|gov|edu|co|ai|uk|au|de|fr|nl|ca|eu|me|info|biz|security|cloud|xyz)\b/gi) ??
    [];
  const domains = Array.from(new Set(domainCandidates.map((d) => d.toLowerCase()))).filter(
    (d) => !d.endsWith('.local') && !d.includes('example-lab')
  );

  return { urls, domains, cidrs };
}

/**
 * Infers which real live defensive capability corresponds to a given tool or MCP command.
 */
export function classifyGotchiToolKind(
  toolName: string,
  mcpCommand: string,
  category?: string
): GotchiLiveToolKind {
  const combined = `${toolName} ${mcpCommand} ${category ?? ''}`.toLowerCase();

  if (
    /http|header|csp|hsts|cors|curl|burp|zap|nikto|httpx|whatweb|nuclei|wpscan|security\.txt|web|bounty|owasp|api/.test(
      combined
    )
  ) {
    return 'http-posture';
  }
  if (
    /dns|rdap|whois|dmarc|spf|dkim|amass|subfinder|harvester|shodan|censys|osint|recon|crt\.sh|asn|subdomain/.test(
      combined
    )
  ) {
    return 'dns-rdap';
  }
  if (/subnet|cidr|vlan|topology|ipcalc|routing|netcalc/.test(combined)) {
    return 'cidr-topology';
  }
  if (
    /wifi|wi-fi|wlan|ble|bluetooth|bluez|btmon|ubertooth|sdr|hackrf|rtl_433|kismet|aircrack|wireless|rf|sub-ghz|lora|biscuit|meshtastic/.test(
      combined
    )
  ) {
    return 'host-wireless';
  }
  if (/wireshark|tshark|tcpdump|pcap|suricata|zeek|packet/.test(combined)) {
    return 'host-packet';
  }
  return 'binary-check';
}

export function resolveSafeProbeBinary(mcpCommand: string, toolName: string): string | null {
  const tokens = `${mcpCommand} ${toolName}`
    .toLowerCase()
    .split(/[^a-z0-9_-]+/)
    .filter(Boolean);
  for (const tok of tokens) {
    if (Object.prototype.hasOwnProperty.call(SAFE_PROBE_BINARY_MAP, tok)) {
      return SAFE_PROBE_BINARY_MAP[tok];
    }
  }
  return null;
}

const DEFAULT_HEXSTRIKE_PATH = '/api/gotchi/execute-tool';

function normalizeHttpOriginOnly(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/**
 * Resolves the effective HexStrike execution endpoint URL, honoring:
 * 1) Full http(s):// URL entered in the HexStrike endpoint field (auto-appends
 *    `/api/gotchi/execute-tool` when only a bare origin like `http://192.168.1.42:3000` is given).
 * 2) Relative path combined with the active hybrid online/linked-Pi5 base URL.
 * Rejects non-http(s) schemes and embedded credentials.
 */
export function resolveHexStrikeEndpointUrl(
  rawEndpoint: string,
  apiBaseUrl?: string | null
): { url: string; origin: string; isCrossOrigin: boolean; valid: boolean; error?: string } {
  const trimmed = String(rawEndpoint ?? '').trim() || DEFAULT_HEXSTRIKE_PATH;

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      return {
        url: '',
        origin: '',
        isCrossOrigin: false,
        valid: false,
        error: 'Endpoint URL must start with http:// or https:// (or be a relative /api/ path).',
      };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) {
        return {
          url: '',
          origin: '',
          isCrossOrigin: false,
          valid: false,
          error: 'Do not embed credentials inside the endpoint URL.',
        };
      }
      const pathname = !parsed.pathname || parsed.pathname === '/' ? DEFAULT_HEXSTRIKE_PATH : parsed.pathname;
      const finalUrl = `${parsed.origin}${pathname}${parsed.search}`;
      const isCross =
        typeof window !== 'undefined' &&
        Boolean(window.location?.origin) &&
        parsed.origin !== window.location.origin;
      return { url: finalUrl, origin: parsed.origin, isCrossOrigin: isCross, valid: true };
    } catch {
      return {
        url: '',
        origin: '',
        isCrossOrigin: false,
        valid: false,
        error: 'Invalid HexStrike endpoint URL.',
      };
    }
  }

  const safePath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const normalizedBase = normalizeHttpOriginOnly(apiBaseUrl);
  if (normalizedBase) {
    const isCross =
      typeof window !== 'undefined' &&
      Boolean(window.location?.origin) &&
      normalizedBase !== window.location.origin;
    return {
      url: `${normalizedBase}${safePath}`,
      origin: normalizedBase,
      isCrossOrigin: isCross,
      valid: true,
    };
  }

  return {
    url: safePath,
    origin: '',
    isCrossOrigin: false,
    valid: true,
  };
}

/**
 * Derives the `/api/health` URL matching the configured HexStrike endpoint or hybrid base URL.
 */
export function resolveHexStrikeHealthUrl(
  rawEndpoint: string,
  apiBaseUrl?: string | null
): { url: string; isCrossOrigin: boolean; valid: boolean } {
  const resolved = resolveHexStrikeEndpointUrl(rawEndpoint, apiBaseUrl);
  if (!resolved.valid) {
    return { url: '/api/health', isCrossOrigin: false, valid: false };
  }
  if (resolved.origin) {
    return {
      url: `${resolved.origin}/api/health`,
      isCrossOrigin: resolved.isCrossOrigin,
      valid: true,
    };
  }
  return { url: '/api/health', isCrossOrigin: false, valid: true };
}

