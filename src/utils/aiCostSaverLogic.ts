import {
  ALL_SIX_GOTCHI_IDS,
  GOTCHI_SUMMARY_CATALOG,
  type GotchiCompanionId,
  normalizeGotchiCompanionId,
} from './geminiInteractionsLogic.ts';

export const ZERO_COST_CLOUD_MODEL = 'gemini-3.5-flash-lite' as const;
export const UPGRADED_BIG_BRAIN_MODEL = 'gemini-4-hydrogen' as const;
export const UPGRADED_APEX_BRAIN_MODEL = 'gemini-4-neon' as const;
export const ZERO_COST_ASSISTANT_MAX_OUTPUT_TOKENS = 650;
export const UPGRADED_ASSISTANT_MAX_OUTPUT_TOKENS = 1600;
export const ZERO_COST_CONVERT_MAX_OUTPUT_TOKENS = 1100;
export const UPGRADED_CONVERT_MAX_OUTPUT_TOKENS = 2048;
export const DEFAULT_AI_CACHE_MAX_ENTRIES = 128;
export const DEFAULT_AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const AI_BRAIN_TIER_STORAGE_KEY = 'platypi_ai_brain_tier_v1';

export type AiBrainTier = 'stock' | 'upgraded';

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

export interface ZeroCostPlaybookReply {
  title: string;
  shell: string;
  explanation: string;
  code: string;
  safetyChecklist: string[];
  companionId: GotchiCompanionId;
}

interface OfflineRecipeMatch {
  pattern: RegExp;
  companionId?: GotchiCompanionId;
  title: string;
  shell: string;
  explanation: string;
  code: string;
  checklist: string[];
}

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
 * Deterministic, $0.00 offline responder backed by all 6 Gotchis' real
 * hardware tools, firmware, software stacks, and playbooks.
 * Transparently identified as offline/built-in—never impersonates cloud Gemini.
 */
export function buildZeroCostGotchiReply(params: {
  prompt: string;
  companionId?: string;
  targetLanguage?: string;
}): ZeroCostPlaybookReply {
  const prompt = params.prompt.trim();
  const preferredId = normalizeGotchiCompanionId(params.companionId);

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
        explanation: `${recipe.explanation} (${gotchi.name} offline playbook · $0.00 API cost.)`,
        code: recipe.code,
        safetyChecklist: [
          ...recipe.checklist,
          'Zero-Cost Mode: answered directly from PlatyPi built-in Gotchi playbooks (0 cloud tokens).',
        ],
        companionId: chosenId,
      };
    }
  }

  // Fallback to the active Gotchi's complete hardware/firmware/software toolkit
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

  return {
    title: `${info.name} Zero-Cost Toolkit & Playbook`,
    shell,
    explanation: `Answered offline at $0.00 using ${info.name}'s built-in hardware, firmware, and software manual. Start free local llama.cpp (:8080) or Ollama (:11434) for full freeform AI reasoning at $0.`,
    code: toolkitText,
    safetyChecklist: [
      `Zero-Cost Mode: 0 cloud API tokens spent.`,
      `For freeform local AI at $0, launch llama.cpp (:8080) or Ollama (:11434) on your machine.`,
      `Need another specialist? Switch across all ${ALL_SIX_GOTCHI_IDS.length} Gotchis or ask about Wi-Fi, BLE, Firewall, OSINT, OWASP, Firmware, or Bug Bounty.`,
    ],
    companionId: preferredId,
  };
}
