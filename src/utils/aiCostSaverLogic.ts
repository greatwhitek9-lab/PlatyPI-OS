import {
  ALL_SIX_GOTCHI_IDS,
  GOTCHI_SUMMARY_CATALOG,
  type GotchiCompanionId,
  normalizeGotchiCompanionId,
} from './geminiInteractionsLogic.ts';

export const ZERO_COST_CLOUD_MODEL = 'gemini-3.5-flash-lite' as const;
export const UPGRADED_BIG_BRAIN_MODEL = 'gemini-4-hydrogen' as const;
export const UPGRADED_APEX_BRAIN_MODEL = 'gemini-4-neon' as const;
export const ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS = 800;
export const UPGRADED_ASSISTANT_MAX_OUTPUT_TOKENS = 1600;
export const ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS = 1100;
export const UPGRADED_CONVERT_MAX_OUTPUT_TOKENS = 2048;
export const DEFAULT_AI_CACHE_MAX_ENTRIES = 128;
export const DEFAULT_AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const AI_BRAIN_TIER_STORAGE_KEY = 'platypi_ai_brain_tier_v1';
export const HYBRID_ROUTING_MODE_STORAGE_KEY = 'platypi_hybrid_routing_mode_v1';

export type AiBrainTier = 'stock' | 'upgraded';

export function normalizeHybridRoutingMode(
  raw: unknown,
  fallback: 'auto' | 'local-only' | 'cloud-heavy' = 'auto'
): 'auto' | 'local-only' | 'cloud-heavy' {
  if (raw === 'local-only' || raw === 'auto' || raw === 'cloud-heavy') {
    return raw;
  }
  return fallback;
}

export function isDirectQuestionPrompt(prompt: string): boolean {
  const cleaned = String(prompt || '').trim();
  if (!cleaned) return false;
  if (/\?\s*$/.test(cleaned)) return true;
  if (
    /^(?:what|why|how|when|where|who|which|explain|describe|compare|summarize|clarify|tell\s+me|can\s+you|could\s+you|would\s+you|does|do|is|are|should)\b/i.test(
      cleaned
    )
  ) {
    return true;
  }
  return /\b(?:what\s+is|why\s+do|why\s+does|how\s+do|how\s+does|difference\s+between|explain\s+how)\b/i.test(
    cleaned
  );
}

export interface AiBrainTierSpec {
  id: AiBrainTier;
  name: string;
  badge: string;
  priceLabel: string;
  summary: string;
  engines: string;
  defaultRoutingMode: 'local-only' | 'auto';
  cloudModel: string;
  thinkingLevel: 'minimal' | 'medium';
  maxOutputTokens: number;
  coinMultiplier: number;
}

export const AI_BRAIN_TIER_SPECS: Record<AiBrainTier, AiBrainTierSpec> = {
  stock: {
    id: 'stock',
    name: 'Stock PlatyPiOS AI',
    badge: 'Included · $0 Local-First',
    priceLabel: '$0 / Built-In',
    summary:
      'Runs free on your device via llama.cpp (:8080), Ollama (:11434), instant Response Cache, and 7-Gotchi Playbooks—with ultra-low-cost Gemini 3.5 Flash-Lite fallback only when online.',
    engines: 'llama.cpp / Ollama / 7-Gotchi Playbooks · Flash-Lite fallback',
    defaultRoutingMode: 'local-only',
    cloudModel: ZERO_COST_CLOUD_MODEL,
    thinkingLevel: 'minimal',
    maxOutputTokens: ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
    coinMultiplier: 1,
  },
  upgraded: {
    id: 'upgraded',
    name: 'Upgraded Big Brain Agents',
    badge: 'Pay-to-Play · Urban Poacher Tokens',
    priceLabel: 'Token / Cloud Tier',
    summary:
      'Unlocks frontier multi-step reasoning (Gemini 4 Hydrogen & --big Neon agents), deep 1,600-token synthesis, and Deep Research Pro agents powered by your Urban Poacher AI Tokens.',
    engines: 'Gemini 4 Big Brain Agents · Deep Research Pro · Expanded Context',
    defaultRoutingMode: 'auto',
    cloudModel: UPGRADED_BIG_BRAIN_MODEL,
    thinkingLevel: 'medium',
    maxOutputTokens: UPGRADED_ASSISTANT_MAX_OUTPUT_TOKENS,
    coinMultiplier: 1,
  },
};

export function normalizeAiBrainTier(raw: unknown): AiBrainTier {
  return raw === 'upgraded' ? 'upgraded' : 'stock';
}

export function resolveAiBrainTierConfig(params: {
  tier?: unknown;
  bigFlagUsed?: boolean;
  isConvertRoute?: boolean;
}): {
  tier: AiBrainTier;
  cloudModel: string;
  thinkingMode: 'minimal' | 'low' | 'medium';
  maxOutputTokens: number;
  engineTag: string;
} {
  const tier = normalizeAiBrainTier(params.tier);
  if (tier === 'upgraded') {
    const useApex = Boolean(params.bigFlagUsed);
    return {
      tier: 'upgraded',
      cloudModel: useApex ? UPGRADED_APEX_BRAIN_MODEL : UPGRADED_BIG_BRAIN_MODEL,
      thinkingMode: useApex ? 'medium' : 'low',
      maxOutputTokens: params.isConvertRoute
        ? UPGRADED_CONVERT_MAX_OUTPUT_TOKENS
        : UPGRADED_ASSISTANT_MAX_OUTPUT_TOKENS,
      engineTag: useApex
        ? 'Upgraded Big Brain Pro (Gemini 4 Neon · Pay-to-Play)'
        : 'Upgraded Big Brain Agent (Gemini 4 Hydrogen · Pay-to-Play)',
    };
  }
  return {
    tier: 'stock',
    cloudModel: ZERO_COST_CLOUD_MODEL,
    thinkingMode: 'minimal',
    maxOutputTokens: params.isConvertRoute
      ? ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS
      : ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS,
    engineTag: 'Stock PlatyPiOS Cloud Fallback (Gemini 3.5 Flash-Lite)',
  };
}

export interface AiCacheEntry<T> {
  key: string;
  value: T;
  createdAt: number;
  hits: number;
}

export interface AiCostTelemetrySnapshot {
  cacheEntries: number;
  cacheMaxEntries: number;
  cacheHits: number;
  localFreeCalls: number;
  offlinePlaybookCalls: number;
  cloudCalls: number;
  estimatedCloudCallsAvoided: number;
  defaultCloudModel: string;
  cloudThinkingMode: 'minimal';
}

export function normalizeAiCacheKey(parts: Array<string | undefined | null>): string {
  return parts
    .map((p) => String(p ?? '').trim().toLowerCase().replace(/\s+/g, ' '))
    .join('||');
}

/**
 * Bounded LRU + TTL cache so repeated Gotchi questions, starter prompt chips,
 * and command conversions return in <1ms at $0.00 and 0 tokens.
 */
export class AiResponseCache<T> {
  private readonly store = new Map<string, AiCacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private hitCount = 0;

  constructor(
    maxEntries: number = DEFAULT_AI_CACHE_MAX_ENTRIES,
    ttlMs: number = DEFAULT_AI_CACHE_TTL_MS
  ) {
    this.maxEntries = Math.max(8, maxEntries);
    this.ttlMs = Math.max(1000, ttlMs);
  }

  get(key: string, now: number = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (now - entry.createdAt > this.ttlMs) {
      this.store.delete(key);
      return null;
    }
    // Refresh recency for LRU eviction
    entry.hits += 1;
    this.hitCount += 1;
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, now: number = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      key,
      value,
      createdAt: now,
      hits: 0,
    });
  }

  get size(): number {
    return this.store.size;
  }

  get hits(): number {
    return this.hitCount;
  }

  get maxSize(): number {
    return this.maxEntries;
  }

  clear(): void {
    this.store.clear();
  }
}

export function isPlaceholderExplanation(raw: unknown): boolean {
  const clean = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[:.\-–—!?\s]+/g, ' ')
    .trim();
  if (!clean) return true;
  if (
    clean === 'defensive answer' ||
    clean === 'platygotchi defensive answer' ||
    clean === 'koalagotchi defensive answer' ||
    clean === 'gatorgotchi defensive answer' ||
    clean === 'dingogotchi defensive answer' ||
    clean === 'echidnagotchi defensive answer' ||
    clean === 'wombatgotchi defensive answer' ||
    clean === 'tassiegotchi defensive answer' ||
    clean === 'cassogotchi defensive answer' ||
    clean === 'netgotchi defensive answer' ||
    clean === 'defensive diagnostic guidance' ||
    clean === 'local ai defensive output' ||
    clean === 'n/a'
  ) {
    return true;
  }
  return /^(?:[a-z]+gotchi\s+)?defensive answer$/i.test(clean);
}

export interface ZeroCostPlaybookReply {
  title: string;
  shell: string;
  explanation: string;
  code: string;
  safetyChecklist: string[];
  companionId: GotchiCompanionId;
}

interface OfflineTopicMatch {
  pattern: RegExp;
  companionId?: GotchiCompanionId;
  title: string;
  shell: string;
  explanation: string;
  code: string;
  checklist: string[];
}

type OfflineRecipeMatch = OfflineTopicMatch;

const OFFLINE_TOPIC_EXPLANATIONS: readonly OfflineTopicMatch[] = [
  {
    pattern: /\b(doh|dns-over-https|dns\s+over\s+https|dot|dns-over-tls|doq|encrypted\s+dns)\b/i,
    companionId: 'dingogotchi',
    title: 'How DNS over HTTPS (DoH) Works & Why Defenders Monitor It',
    shell: 'Guide',
    explanation:
      'DNS over HTTPS (DoH, RFC 8484) wraps traditional DNS queries inside HTTPS (TLS on TCP port 443) so ISP observers and on-path sniffers on a local Wi-Fi network cannot read or tamper with domain lookups in plaintext.\n\nDefenders monitor DoH because unauthorized apps or malware can bypass corporate/home recursive DNS resolvers (such as Pi-hole, Zeek DNS logging, or internal split-horizon DNS) by sending encrypted queries directly to external DoH providers like 1.1.1.1/dns-query or 8.8.8.8/dns-query over port 443. Blue Teams detect covert DoH using TLS SNI inspection, JA3/JA4 fingerprints, destination IP lists of public DoH resolvers, and browser enterprise policy enforcement (DDR/ADMX).',
    code: `# Verify DNS / DoH resolver configuration & look for port 443 connections to public DoH resolvers
# Linux / macOS / Kali / Termux Bash (~ $):
ss -tnp | grep -E '1\.1\.1\.1:443|8\.8\.8\.8:443|9\.9\.9\.9:443' || true
resolvectl status 2>/dev/null || cat /etc/resolv.conf

# Windows PowerShell (PS>):
Get-DnsClientDohServerAddress
Get-NetTCPConnection -RemotePort 443 -State Established | Where-Object { $_.RemoteAddress -in @('1.1.1.1','8.8.8.8','9.9.9.9') }`,
    checklist: [
      'Enforce enterprise/browser DoH policy so endpoints use your monitored internal resolver rather than bypassing DNS logging.',
      'Correlate outbound TLS :443 traffic to known public DoH IPs inside Zeek ssl.log or Suricata.',
      'Keep DNSSEC validation enabled upstream to prevent cache poisoning alongside transport privacy.',
    ],
  },
  {
    pattern: /\b(vlans?|802\.1q|vlan\s*hopping|native\s+vlan|switch\s+segmentation|micro-?segmentation)\b/i,
    companionId: 'cassogotchi',
    title: 'How 802.1Q VLANs & Network Segmentation Protect Infrastructure',
    shell: 'Guide',
    explanation:
      'A Virtual LAN (VLAN, IEEE 802.1Q) inserts a 4-byte tag into Ethernet frames so a physical switch can isolate broadcast domains logically—keeping management interfaces, IoT/guest devices, and user workstations separated even when sharing uplink hardware.\n\nWithout proper hardening, misconfigured switches allow VLAN hopping via switch spoofing (DTP auto-negotiation) or double-tagging when the Native VLAN carries user traffic. Defenders prevent this by disabling DTP (`switchport nonegotiate`), forcing unused ports onto a blackhole VLAN, changing the native VLAN away from VLAN 1, and enforcing firewall ACLs on the Layer-3 router/gateway between VLANs.',
    code: `# Verify local VLAN / 802.1Q interfaces and neighbor discovery (Linux / OpenWrt):
ip -d link show | grep -A2 802.1Q || ip -br addr
bridge vlan show 2>/dev/null || true

# Windows PowerShell interface & VLAN ID inspection:
Get-NetAdapterAdvancedProperty -DisplayName "*VLAN*" -ErrorAction SilentlyContinue | Format-Table Name, DisplayValue -AutoSize`,
    checklist: [
      'Set access ports explicitly with `switchport mode access` + `switchport nonegotiate` to block DTP trunk spoofing.',
      'Move native trunk VLAN away from default VLAN 1 and tag native traffic where supported.',
      'Pair VLAN segmentation with ACLs so compromised IoT devices cannot reach management subnets.',
    ],
  },
  {
    pattern: /\b(arp\s+spoof(?:ing|ed|s)?|arp\s+poison(?:ing|ed)?|dynamic\s+arp\s+inspection|\bdai\b|dhcp\s+snooping|gratuitous\s+arp|mitm)\b/i,
    companionId: 'gatorgotchi',
    title: 'How ARP Spoofing Works & How Defenders Stop It (DAI & Arpwatch)',
    shell: 'Guide',
    explanation:
      'ARP (Address Resolution Protocol) maps IPv4 addresses to Ethernet MAC addresses on a local LAN, and by design ARP is stateless—hosts normally accept unsolicited ("gratuitous") ARP replies without verifying the sender. In an ARP spoofing scenario, a rogue host sends forged ARP replies claiming its own MAC owns the default gateway IP, causing traffic to route through it (on-path / MITM interception).\n\nDefenders eliminate ARP spoofing at Layer 2 by enabling DHCP Snooping (building a trusted IP-to-MAC binding table on the switch) together with Dynamic ARP Inspection (DAI), which drops any ARP packet whose MAC/IP pair fails the binding database. On hosts and labs without managed switches, defenders run `arpwatch` or Wireshark (`arp.duplicate-address-detected`) and static ARP entries for critical gateways.',
    code: `# Inspect local ARP / neighbor cache for duplicate MACs pointing to multiple IPs (Linux / Termux / Windows):
# Linux / Bash:
ip neigh show

# Windows PowerShell:
Get-NetNeighbor -AddressFamily IPv4 | Sort-Object LinkLayerAddress | Format-Table IPAddress, LinkLayerAddress, State -AutoSize

# Wireshark GUI Filter Bar ONLY: arp.duplicate-address-detected || arp.opcode == 2`,
    checklist: [
      'Enable DHCP Snooping + Dynamic ARP Inspection (DAI) on managed switches for untrusted access ports.',
      'Watch for MAC-to-IP flips in Arpwatch, Zeek `weird.log`, or Suricata alerts.',
      'Enforce HTTPS/HSTS, SSH host keys, and WPA3-SAE PMF so Layer-2 interception cannot read encrypted payloads.',
    ],
  },
  {
    pattern: /\b(ubertooth|ubertooth\s*one|1d50:6002|ble\s+channel\s+hop|afh)\b/i,
    companionId: 'koalagotchi',
    title: 'How Ubertooth One Inspects Bluetooth & BLE Traffic',
    shell: 'Bash',
    explanation:
      'The Ubertooth One (USB VID/PID `1d50:6002`) is an open-source 2.4 GHz Bluetooth development and passive protocol analyzer built around an LPC175x ARM MCU and CC2400 RF transceiver. Unlike a standard Bluetooth host adapter that only sees traffic for its own connections, Ubertooth can tune directly to 2.4 GHz channels to follow BLE advertising channels (37, 38, 39), track Adaptive Frequency Hopping (AFH) maps, and export PCAPNG/PPI frames straight into Wireshark.\n\nIn PlatyPi, Ubertooth One specializes in passive BLE advertising telemetry, connection-parameter auditing (checking whether pairing uses Legacy Just Works vs. LE Secure Connections), and 2.4 GHz spectrum sweeps (`ubertooth-specan`) alongside Heltec T114 and nRF52840 sniffers.',
    code: `# Verify Ubertooth One firmware/USB presence & capture passive BLE frames to PCAPNG
lsusb | grep -i "1d50:6002" || ubertooth-util -v
ubertooth-btle -f -q ble_capture.pcapng

# Run 2.4 GHz RSSI spectrum sweep (non-transmitting, passive):
ubertooth-specan -d specan_24ghz.bin`,
    checklist: [
      'Connect Ubertooth One via USB and verify VID:PID 1d50:6002 in PlatyPi Audio & BLE -> Ubertooth panel.',
      'Inspect captured `.pcapng` in Wireshark (`btle` dissector) to verify LE Secure Connections (Numeric Comparison/Passkey).',
      'Keep testing strictly passive on your own lab hardware and Faraday bench.',
    ],
  },
  {
    pattern: /\b(biscuit|biscuit\s*pro|wardriv(?:ing|e|er|ers)?|wigle|esp32-?s3)\b/i,
    companionId: 'platygotchi',
    title: 'How Biscuit & Biscuit Pro Boards Integrate With PlatyPi Wardriving',
    shell: 'Guide',
    explanation:
      'Biscuit and Biscuit Pro are ESP32-S3 / dual-band USB-C wardriving boards (`303a:1001` / `10c4:ea60` serial telemetry) designed to passively log Wi-Fi beacons, RSSI signal curves, encryption capabilities (WPA3-SAE, WPA2-CCMP, WEP/Open legacy), and synchronized GPS/GNSS coordinates to SD card or live serial streams.\n\nPlatyPi OS auto-detects Biscuit and Biscuit Pro boards via WebSerial / `/api/live/biscuit/*`, normalizes their GPS + SSID/BSSID frames into WiGLE CSV and Capture Lab sessions, and plots coverage gaps and rogue/open APs on Radar & Sky without transmitting active probes.',
    code: `# Check USB serial enumeration for Biscuit / Biscuit Pro (115200 8N1)
# Linux / Pi 5 / Kali:
lsusb | grep -iE "303a:1001|10c4:ea60|1a86:7523"
ls -la /dev/ttyACM* /dev/ttyUSB* 2>/dev/null

# PlatyPi Live Biscuit API check:
curl -sS http://127.0.0.1:3000/api/live/biscuit/status | jq .`,
    checklist: [
      'Plug in your Biscuit or Biscuit Pro at 115200 baud (8N1) and connect inside PlatyPi Captures / Radar & Sky.',
      'Filter captured beacons for missing WPA3 PMF or open/WEP guest SSIDs on your own property.',
      'Export sanitized logs cleanly without publishing private home MAC/GPS coordinates publicly.',
    ],
  },
  {
    pattern: /\b(kerberoast(?:ing|ed)?|t1558|4769|golden\s+ticket|silver\s+ticket|service\s+principal\s+name|spn)\b/i,
    companionId: 'gatorgotchi',
    title: 'How Kerberoasting (MITRE T1558.003) Works & How Blue Teams Detect Event ID 4769',
    shell: 'PowerShell',
    explanation:
      'Kerberoasting (MITRE ATT&CK T1558.003) abuses a standard Active Directory feature: any authenticated domain user with a valid TGT can request a TGS service ticket for a service account that has a Service Principal Name (SPN). Because the TGS is encrypted with that service account\'s NTLM/RC4 or AES key, attackers try to request RC4-encrypted (`0x17`) tickets and crack weak passwords offline.\n\nBlue Teams detect Kerberoasting immediately on Domain Controllers by monitoring Windows Security Event ID 4769 (`A Kerberos service ticket was requested`) for bursts of requests from a single host or anomalous Ticket Encryption Type `0x17` (RC4-HMAC) targeting non-machine SPNs. Defenders remediate it permanently by migrating service accounts to Group Managed Service Accounts (gMSA) with 120-character auto-rotated keys, enforcing AES-128/AES-256 encryption, and disabling RC4 where possible.',
    code: `# Windows PowerShell (Domain Controller Security Log — detect anomalous RC4 0x17 TGS bursts)
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4769 } -MaxEvents 50 |
  Where-Object { $_.Message -match '0x17' } |
  Select-Object TimeCreated, Id, Message | Format-List`,
    checklist: [
      'Migrate human-managed SPN service accounts to Group Managed Service Accounts (gMSA).',
      'Alert in SIEM / Sysmon + Sigma when Event ID 4769 logs Ticket Encryption Type 0x17 (RC4) across multiple SPNs.',
      'Require 25+ character random passphrases on any legacy service accounts that cannot use gMSA yet.',
    ],
  },
  {
    pattern: /\b(wpa3|pmf|802\.11w|sae|4-way\s+handshake|deauth|krack)\b/i,
    companionId: 'platygotchi',
    title: 'How WPA3-SAE & Protected Management Frames (PMF / 802.11w) Defend Wi-Fi',
    shell: 'Guide',
    explanation:
      'Legacy WPA2-PSK uses a 4-way handshake whose captured EAPOL frames can be tested offline against a wordlist, and standard 802.11 management frames (deauthentication and disassociation) were unauthenticated, allowing trivial disruption floods.\n\nWPA3-Personal replaces static PSK with Simultaneous Authentication of Equals (SAE / Dragonfly handshake), providing forward secrecy and blocking offline dictionary guessing. It also mandates Protected Management Frames (PMF, IEEE 802.11w), cryptographically signing deauth/disassoc frames so spoofed disconnects are ignored by the AP and client. Defenders verify PMF status in router/AP configs and monitor `wlan.fc.type_subtype == 0x0c` (deauth) bursts in Wireshark or Kismet.',
    code: `# Check active Wi-Fi security / PMF suite locally (no active transmission):
# Linux / Kali (NetworkManager):
nmcli -f SSID,SECURITY,SIGNAL dev wifi list

# Analyze existing capture file in tshark (~ $ Bash) for deauth frames:
tshark -r capture.pcapng -Y "wlan.fc.type_subtype == 0x0c" -T fields -e frame.time -e wlan.sa -e wlan.da -e wlan.fixed.reason_code`,
    checklist: [
      'Enable WPA3-SAE with PMF set to Required (802.11w) on trusted SSIDs; isolate legacy IoT on a separate WPA2 VLAN.',
      'Never run active deauth on networks you do not own—use passive capture (`-r capture.pcap`) to verify PMF resilience.',
      'Monitor Kismet / Wireshark for spikes in reason code 6/7 management frames.',
    ],
  },
  {
    pattern: /\b(idor|bola|jwt|cors|csp|hsts|owasp|security\s+headers?|csrf|xss)\b/i,
    companionId: 'echidnagotchi',
    title: 'Web & API Defense Explained: OWASP Headers, JWT, CORS & IDOR',
    shell: 'Bash',
    explanation:
      'Modern web/API hardening prevents entire classes of vulnerabilities at the browser and gateway layers:\n• Security Headers: `Strict-Transport-Security` (HSTS) pins HTTPS, `Content-Security-Policy` (CSP) restricts script origins to defeat XSS, and `X-Content-Type-Options: nosniff` stops MIME confusion.\n• CORS & Auth: Never reflect arbitrary `Origin` headers with `Access-Control-Allow-Credentials: true`; enforce strict allowlists and validate JWT `alg`, `iss`, `aud`, and `exp` server-side (rejecting `alg=none`).\n• BOLA / IDOR (OWASP API1): Always verify on the server that the authenticated user owns or is authorized for the requested `resourceId` rather than trusting client-supplied IDs.',
    code: `# Audit HTTP response security headers on your authorized staging or local server
curl -sSIL https://your-authorized-lab.local | grep -iE '^(http/|strict-transport-security|content-security-policy|x-content-type-options|x-frame-options|access-control-allow-|set-cookie)'`,
    checklist: [
      'Pair strict server-side object ownership checks (tenantId/userId) on every route to prevent OWASP API1 BOLA/IDOR.',
      'Configure HSTS, CSP (nonce/strict-dynamic), and SameSite=Lax/Strict cookies on sensitive sessions.',
      'Inspect CORS preflight and JWT signatures using Burp Suite or OWASP ZAP in your authorized test environment.',
    ],
  },
  {
    pattern: /\b(dmarc|spf|dkim|p=reject|email\s+spoof|rdap)\b/i,
    companionId: 'dingogotchi',
    title: 'How SPF, DKIM, DMARC & RDAP Protect Domains From Impersonation',
    shell: 'Bash',
    explanation:
      'Email authentication rests on three DNS TXT layers working together: SPF publishes which mail server IPs may send for your domain, DKIM attaches a cryptographic RSA/Ed25519 signature to each message header/body, and DMARC (`_dmarc.domain`) tells receiving servers what to do when SPF/DKIM fail alignment (`p=none` monitor -> `p=quarantine` -> `p=reject`).\n\nRDAP (Registration Data Access Protocol) is the modern JSON/HTTPS replacement for WHOIS, giving defenders structured registrar, creation-date, and abuse-contact metadata for domain threat triage without paying for API keys.',
    code: `# Passive read-only SPF, DMARC & RDAP audit for an authorized domain
DOMAIN="example.com"
dig +short TXT "$DOMAIN" | grep -i spf
dig +short TXT "_dmarc.$DOMAIN"
curl -sS "https://rdap.org/domain/$DOMAIN" | jq '{ldhName, status, events}'`,
    checklist: [
      'Start DMARC with `p=none; rua=mailto:dmarc@yourdomain` to verify legitimate senders before enforcing `p=reject`.',
      'Audit all SPF `include:` entries so total DNS lookups stay at or below the 10-lookup RFC 7208 limit.',
      'Use RDAP creation dates in Dingogotchi OSINT workflows to spot newly registered lookalike domains.',
    ],
  },
  {
    pattern: /\b(rfc\s*3227|volatility|chain\s+of\s+custody|dfir|order\s+of\s+volatility|binwalk|uart|squashfs)\b/i,
    companionId: 'wombatgotchi',
    title: 'DFIR Volatility (RFC 3227) & Safe Hardware / Firmware Triage',
    shell: 'Bash',
    explanation:
      'Under RFC 3227 (Order of Volatility), incident responders collect fragile evidence first—CPU registers, RAM dumps, active network sockets, and running processes—before touching non-volatile disks, logs, or physical firmware. Every artifact gets hashed immediately (SHA-256) so analysis always runs on a verified copy rather than original media.\n\nFor embedded/IoT firmware audits, verify voltage levels with a multimeter (typically 3.3V TTL—never inject 5V into a 3.3V UART) before reading serial consoles, and run `binwalk` in non-privileged sandboxes to inspect SquashFS/ELF layers and generate SBOMs with Syft/Grype.',
    code: `# 1. Compute immutable SHA-256 hash before extracting or analyzing an image
sha256sum evidence_or_firmware.bin

# 2. Inspect firmware layout and unpack filesystem safely in a working copy
binwalk firmware_copy.bin
binwalk -Me firmware_copy.bin`,
    checklist: [
      'Never reboot a live DFIR host before acquiring volatile RAM and active socket tables.',
      'Verify GND continuity and 3.3V vs 1.8V logic levels before connecting USB-UART or SPI clips.',
      'Generate an SBOM (`syft firmware_dir -o json`) to inventory outdated embedded C/BusyBox libraries.',
    ],
  },
  {
    pattern: /\b(nmap|-sv|-sc|banner\s+grab|port\s+scan|service\s+enumeration)\b/i,
    companionId: 'echidnagotchi',
    title: 'How Authorized Nmap Discovery & Service Fingerprinting Work',
    shell: 'Bash',
    explanation:
      'Nmap maps reachable ports and identifies listening daemon versions so defenders know their true attack surface before an attacker does. `-sT` / `-sS` probes TCP port state (open, closed, filtered by firewall), while `-sV` completes banners/TLS handshakes to identify exact software versions, and `-oX` writes structured XML that PlatyPi imports cleanly into Capture Lab.\n\nAlways restrict scans to explicit in-scope IP/CIDR allowlists under written authorization (`-T3` polite rate limits in production so fragile embedded devices do not tip over).',
    code: `# Safe, read-only authorized service inventory saved as XML for PlatyPi
nmap -sV --version-light --script=http-security-headers -T3 -oX authorized_inventory.xml 127.0.0.1`,
    checklist: [
      'Compare discovered open ports against Gatorgotchi host firewall rules and close unnecessary listeners.',
      'Import `-oX` XML reports into PlatyPi Security Suite to track exposed TLS/HTTP services.',
      'Run only against targets listed in your signed scope or home lab subnet.',
    ],
  },
  {
    pattern: /\b(bug\s*bounty|cvss|safe\s+harbor|vdp|responsible\s+disclosure|triage)\b/i,
    companionId: 'tassiegotchi',
    title: 'Bug Bounty Scope, Safe Harbor & High-Signal CVSS Triage',
    shell: 'Guide',
    explanation:
      'Effective ethical vulnerability research starts by validating the program\'s in-scope domains/APIs, excluded asset rules, rate limits, and Safe Harbor legal protections before sending a single test request.\n\nA clear triage report pairs exact reproduction steps (minimal benign proof-of-concept without accessing other users\' PII), realistic CVSS v3.1/v4 impact (Confidentiality, Integrity, Availability, Privileges Required), and a concrete fix recommendation so engineering teams can patch and award bounties rapidly.',
    code: `# Minimal read-only scope check before testing an authorized Bug Bounty target
# 1. Confirm RFC 9116 security.txt & VDP policy endpoint:
curl -sS https://your-authorized-target.example/.well-known/security.txt`,
    checklist: [
      'Verify wildcards vs exclusions, out-of-scope third-party SaaS, and prohibited DoS/social-engineering rules.',
      'Stop immediately after minimal proof-of-access (e.g., own test accounts) — never exfiltrate real customer data.',
      'Open PlatyPi Bug Bounty Lab to compute CVSS scores and export clean Markdown disclosure reports.',
    ],
  },
];

const OFFLINE_DEFENSIVE_RECIPES: readonly OfflineRecipeMatch[] = [
  {
    pattern: /\b(wireshark|tshark|pcap|wpa3|beacon|deauth|pmf|wifi|wi-?fi|monitor\s*mode|airmon|alfa)\b/i,
    companionId: 'platygotchi',
    title: 'Zero-Cost RF & Wireshark Capture Playbook (Platygotchi)',
    shell: 'Bash',
    explanation:
      'Use a monitor-mode adapter (Alfa AWUS036ACH / Panda PAU09) with Npcap/tshark or Flipper/HackRF Mayhem to passively inspect Wi-Fi beacons, WPA3 PMF, or deauth reason codes locally at $0 cost.',
    code: `# 1. Verify adapter & enable passive monitor mode (Linux/Kali/Parrot)
iw dev
sudo airmon-ng start wlan1

# 2. Capture beacons & check WPA3-SAE / deauth frames with tshark
tshark -i wlan1mon -Y "wlan.fc.type_subtype == 0x08 || wlan.fc.type_subtype == 0x0c" -T fields -e wlan.sa -e wlan.ssid -e wlan.fixed.reason_code

# 3. Sub-GHz / SDR passive check (RTL-SDR V4 or HackRF One)
rtl_433 -f 433.92M -F json`,
    checklist: [
      'Hardware: Alfa AWUS036ACH / RTL-SDR Blog V4 / HackRF One + PortaPack (Mayhem) / Flipper Zero (Momentum).',
      'Software: Wireshark/tshark + Windows Npcap driver (or Aircrack-ng + rtl_433 on Linux).',
      'Import exported .pcap/.csv/.sub files into PlatyPi Captures or Radar & Sky for live Recharts telemetry.',
    ],
  },
  {
    pattern: /\b(ble|bluetooth|gatt|uuid|heltec|t114|meshtastic|ubertooth|nrf52|audio|speaker|headphone|btmon)\b/i,
    companionId: 'koalagotchi',
    title: 'Zero-Cost BLE GATT, Heltec T114 & Audio Playbook (Koalagotchi)',
    shell: 'Bash',
    explanation:
      'Use BlueZ (`bluetoothctl`/`btmon`), a Heltec Mesh Node T114 v2 (Meshtastic or NaughtyPlatypusCompanion firmware), or a Nordic nRF52840 Sniffer dongle to decode BLE GATT services and calibrate paired audio locally.',
    code: `# 1. Check Bluetooth controller & paired devices (Linux/Pi/Kali)
bluetoothctl show
bluetoothctl devices Paired

# 2. Capture raw HCI/BLE trace for Wireshark (BTL2CAP / ATT dissector)
sudo btmon -w ble_trace.btsnoop

# 3. Inspect Heltec T114 serial telemetry (115200 8N1) or use PlatyPi Audio & BLE WebSerial
picocom -b 115200 /dev/ttyACM0`,
    checklist: [
      'Hardware: Heltec Mesh Node T114 v2 (nRF52840 + SX1262 + L76K), nRF52840 Dongle, or Ubertooth One.',
      'Firmware: Meshtastic / NaughtyPlatypusCompanion on T114; Nordic nRF Sniffer .hex on nRF52840.',
      'Open PlatyPi Audio & BLE tab to decode SIG UUIDs (0x180F/0x2A19) and run stereo phase checks.',
    ],
  },
  {
    pattern: /\b(firewall|defender|ufw|nftables|sysmon|sigma|suricata|zeek|wazuh|arpwatch|ettercap|hardening|port|listening|doh|dns-over-https|tracker)\b/i,
    companionId: 'gatorgotchi',
    title: 'Zero-Cost Host Firewall & SOC Hardening Audit (Gatorgotchi)',
    shell: 'PowerShell',
    explanation:
      'Audit all workstation firewall profiles, listening sockets, and encrypted DNS posture locally with zero cloud calls—then pair with Switch DAI/arpwatch and Sysmon + Sigma rules for continuous Blue Team visibility.',
    code: `# Windows PowerShell (Read-Only Host Baseline Audit)
Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction | Format-Table -AutoSize
Get-NetTCPConnection -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess | Sort-Object LocalPort | Format-Table -AutoSize

# Linux / Kali / Parrot equivalent:
# sudo ufw status verbose && ss -tulnp`,
    checklist: [
      'Hardware/Firmware: Managed switch with DAI + DHCP Snooping, UEFI Secure Boot + TPM 2.0, OpenWrt WPA3-SAE PMF.',
      'Software: Sysmon, Sigma rules, Zeek, Suricata IDS, Wazuh, Arpwatch, Windows Defender Firewall / UFW.',
      'Verify results in PlatyPi OSINT & Defense tab checklists.',
    ],
  },
  {
    pattern: /\b(osint|dmarc|spf|dkim|dns|rdap|whois|asn|crt\.sh|amass|subfinder|subdomain|bloodhound|recon)\b/i,
    companionId: 'dingogotchi',
    title: 'Zero-Cost Passive DNS, DMARC & RDAP Recon Playbook (Dingogotchi)',
    shell: 'Bash',
    explanation:
      'Run strictly passive, read-only DNS, SPF/DMARC, RDAP ownership, and Certificate Transparency (`crt.sh`) checks against your authorized domain without paying for cloud AI tokens.',
    code: `# Replace example.com with your authorized domain
DOMAIN="example.com"

# 1. Inspect A, MX, NS, SPF, and DMARC posture
dig +short A "$DOMAIN" && dig +short MX "$DOMAIN"
dig +short TXT "$DOMAIN" | grep -i spf
dig +short TXT "_dmarc.$DOMAIN"

# 2. Read-only RDAP ownership lookup
curl -sS "https://rdap.org/domain/$DOMAIN" | jq '{ldhName, status, events}'`,
    checklist: [
      'Firmware/Isolation: Run OSINT inside an isolated VM / WireGuard VPN profile with DNSSEC-validating resolvers.',
      'Software: dig, whois/RDAP, OWASP Amass, Subfinder, crt.sh, Maltego, PlatyPi OSINT Command Center.',
      'Confirm written scope authorization before moving from passive DNS to active verification with Echidnagotchi.',
    ],
  },
  {
    pattern: /\b(owasp|burp|zap|nmap|csp|hsts|cors|jwt|api|header|pentest|ffuf|cvss|argon2|john|hashcat)\b/i,
    companionId: 'echidnagotchi',
    title: 'Zero-Cost OWASP Header, TLS & Authorized Nmap Audit (Echidnagotchi)',
    shell: 'Bash',
    explanation:
      'Inspect HTTP security headers (HSTS, CSP, CORS, SameSite) and generate clean read-only Nmap XML inventories on your authorized lab target using built-in tools.',
    code: `# 1. Audit OWASP HTTP security headers on your authorized lab host
curl -sSIL https://your-authorized-lab.local | grep -iE '^(http/|strict-transport-security|content-security-policy|x-content-type-options|x-frame-options|access-control-allow-origin|set-cookie)'

# 2. Read-only service & header inventory saved to XML for PlatyPi parsing
nmap -sV --script=http-security-headers -oX lab_inventory.xml 127.0.0.1`,
    checklist: [
      'Hardware/Lab: Segmented Raspberry Pi 5 or local VM test range (OpenWrt lab VLAN, PTES Rules of Engagement).',
      'Software: Burp Suite, OWASP ZAP, Nmap (-sV -oX), testssl.sh, ffuf, jwt_tool, curl -I.',
      'Hand off missing CSP/HSTS findings to Gatorgotchi for durable server hardening & SIEM alerts.',
    ],
  },
  {
    pattern: /\b(firmware|binwalk|ghidra|uart|jtag|swd|spi|bus\s*pirate|volatility|dfir|autopsy|yara|sbom|syft|squashfs|elf|hex|forensic)\b/i,
    companionId: 'wombatgotchi',
    title: 'Zero-Cost Firmware Reversing & DFIR Triage Playbook (Wombatgotchi)',
    shell: 'Bash',
    explanation:
      'Follow RFC 3227 Order of Volatility for DFIR (capture RAM and SHA-256 hashes first) and verify 3.3V levels with a multimeter before wiring UART/SPI hardware or unpacking firmware with Binwalk & Ghidra.',
    code: `# 1. Chain-of-custody SHA-256 hash BEFORE inspecting any firmware or image
sha256sum firmware.bin

# 2. Scan magic bytes & safely extract SquashFS / ELF layers with Binwalk
binwalk firmware.bin
binwalk -Me firmware.bin

# 3. Connect 3.3V USB-UART (TX->RX, RX->TX, GND->GND; check voltage first!)
picocom -b 115200 /dev/ttyUSB0`,
    checklist: [
      'Hardware: Bus Pirate v5, FT232H/CP2102 3.3V UART TTL, ST-Link/J-Link, Saleae/PulseView, SOIC-8 SPI clip + CH341A.',
      'Software: Binwalk, Ghidra, Radare2, Volatility 3, Autopsy, YARA, OpenOCD, CyberChef, Syft & Grype SBOM.',
      'Never power off a live DFIR target before capturing volatile memory and active network connections (RFC 3227).',
    ],
  },
];

/**
 * Deterministic, $0.00 offline responder backed by all 6+ Gotchis' real
 * hardware tools, firmware, software stacks, and written-out Q&A guides.
 * Transparently identified as offline/built-in—never impersonates cloud Gemini.
 */
export function buildZeroCostGotchiReply(params: {
  prompt: string;
  companionId?: string;
  targetLanguage?: string;
}): ZeroCostPlaybookReply {
  const prompt = params.prompt.trim();
  const preferredId = normalizeGotchiCompanionId(params.companionId);
  const directQuestion = isDirectQuestionPrompt(prompt);

  // 1. Prioritize rich conceptual Q&A explanations when a specific security concept/device is named
  for (const topic of OFFLINE_TOPIC_EXPLANATIONS) {
    if (topic.pattern.test(prompt)) {
      const chosenId = topic.companionId ?? preferredId;
      const gotchi = GOTCHI_SUMMARY_CATALOG[chosenId];
      return {
        title: topic.title,
        shell:
          params.targetLanguage && params.targetLanguage !== 'Auto'
            ? params.targetLanguage
            : topic.shell,
        explanation: `${topic.explanation}\n\n— ${gotchi.name} (${gotchi.role}) · Built-in Offline Knowledge ($0.00)`,
        code: topic.code,
        safetyChecklist: [
          ...topic.checklist,
          'Switch Hybrid Router to Local-First Hybrid or start llama.cpp (:8080) / Ollama (:11434) for deeper follow-ups.',
        ],
        companionId: chosenId,
      };
    }
  }

  // 2. Match hands-on defensive playbook recipes
  for (const recipe of OFFLINE_DEFENSIVE_RECIPES) {
    if (recipe.pattern.test(prompt)) {
      const chosenId = recipe.companionId ?? preferredId;
      const gotchi = GOTCHI_SUMMARY_CATALOG[chosenId];
      return {
        title: recipe.title,
        shell:
          params.targetLanguage && params.targetLanguage !== 'Auto'
            ? params.targetLanguage
            : recipe.shell,
        explanation: `${recipe.explanation}\n\n— ${gotchi.name} (${gotchi.role}) · Built-in Playbook ($0.00 API cost)`,
        code: recipe.code,
        safetyChecklist: [
          ...recipe.checklist,
          'Zero-Cost Mode: answered directly from PlatyPi built-in Gotchi playbooks (0 cloud tokens).',
        ],
        companionId: chosenId,
      };
    }
  }

  // 3. Tailored written-out response for any other direct question or general lab query
  const info = GOTCHI_SUMMARY_CATALOG[preferredId];
  const shell =
    params.targetLanguage && params.targetLanguage !== 'Auto' ? params.targetLanguage : 'Guide';

  const toolkitText = [
    `# ${info.name} — ${info.role} (Zero-Cost Built-In Playbook)`,
    `# Hardware / Tech Tools:`,
    ...info.hardwareTools.map((h) => `- ${h}`),
    ``,
    `# Firmware & Platforms:`,
    ...info.firmware.map((f) => `- ${f}`),
    ``,
    `# Software & CLI Stack:`,
    ...info.software.map((s) => `- ${s}`),
    ``,
    `# Step-by-Step How-To:`,
    info.howToUsePlaybook,
    ``,
    `# All ${ALL_SIX_GOTCHI_IDS.length} Squad Handoffs:`,
    info.squadHandoffs,
  ].join('\n');

  const questionSummary = prompt
    ? `Regarding "${prompt.slice(0, 140)}${prompt.length > 140 ? '...' : ''}":`
    : `As ${info.name} (${info.role}):`;

  const explanation = directQuestion
    ? `${questionSummary} ${info.name} handles ${info.role} workflows across ${info.software.slice(0, 4).join(', ')} and hardware such as ${info.hardwareTools.slice(0, 3).join(', ')}.\n\nRecommended approach: ${info.howToUsePlaybook} (${info.squadHandoffs})\n\nNote: You are currently in Stock Local ($0) mode with no local LLM daemon running on :8080 or :11434. Switch Hybrid Router to "Local-First Hybrid" (uses free local AI when running, or Gemini online) or launch llama.cpp/Ollama for open-ended reasoning on any topic.`
    : `${questionSummary} ${info.name} covers ${info.role}. Recommended playbook: ${info.howToUsePlaybook}\n\nAnswered offline at $0.00 using ${info.name}'s built-in stack (${info.software.slice(0, 3).join(', ')}). Switch Hybrid Router to Local-First Hybrid or start llama.cpp (:8080) / Ollama (:11434) for full freeform AI reasoning.`;

  return {
    title: directQuestion
      ? `${info.name} Explanation — ${info.role}`
      : `${info.name} Zero-Cost Toolkit & Playbook`,
    shell,
    explanation,
    code: toolkitText,
    safetyChecklist: [
      `Active Specialist: ${info.name} (${info.role}).`,
      `Recommended workflow: ${info.howToUsePlaybook}`,
      `Switch Hybrid Router to Local-First Hybrid or start llama.cpp (:8080) / Ollama (:11434) for deeper follow-up explanations.`,
    ],
    companionId: preferredId,
  };
}
