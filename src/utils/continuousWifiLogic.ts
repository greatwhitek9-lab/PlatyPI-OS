/**
 * PlatyPi OS — Continuous Passive Wi-Fi & Captive-Portal Scan/Collect Logic
 *
 * Pure, strictly defensive & read-only logic for:
 *  - Persistent ON/OFF continuous Wi-Fi scanning until explicitly turned off by the user
 *  - Detecting open / likely captive-portal Wi-Fi access points (hotel, airport, cafe, guest)
 *  - Merging & deduplicating observed real Wi-Fi BSSIDs across scan cycles
 *  - Managing persistent armed read-only captive-portal diagnostic commands (Windows, Wireshark/Npcap, Pi 5)
 */

export type CaptiveWifiClassification =
  | 'likely-captive'
  | 'open-unencrypted'
  | 'standard-secured';

export interface LiveWifiDetectionInput {
  id?: string;
  label: string;
  identifier: string;
  vendor?: string;
  band?: string;
  channelOrUuid?: string;
  securityOrClass?: string;
  rssiDbm?: number;
  observedAtIso?: string;
}

export interface ContinuousWifiRecord {
  bssid: string;
  ssid: string;
  security: string;
  band: string;
  channel: string;
  vendor: string;
  rssiDbm: number;
  peakRssiDbm: number;
  seenCount: number;
  firstSeenIso: string;
  lastSeenIso: string;
  captiveStatus: CaptiveWifiClassification;
  captiveReason: string;
}

export interface ContinuousWifiConfig {
  enabled: boolean;
  intervalSec: 5 | 10 | 15 | 30;
  autoSaveToCaptures: boolean;
  activeCommandIds: string[];
}

export interface CaptiveWifiCommandSpec {
  id: string;
  title: string;
  platform: 'Windows' | 'Wireshark / Npcap' | 'Pi 5 / Linux';
  summary: string;
  command: string;
  readOnlyNote: string;
}

export const CONTINUOUS_WIFI_STORAGE_KEY = 'platypi_continuous_wifi_v1';

export const CAPTIVE_WIFI_COMMANDS: CaptiveWifiCommandSpec[] = [
  {
    id: 'win-continuous-bssid',
    title: 'Continuous Windows BSSID & Open Wi-Fi Loop',
    platform: 'Windows',
    summary: 'Polls Windows WLAN BSSIDs continuously and highlights Open/Captive hotspots until Ctrl+C.',
    command:
      'while ($true) { Clear-Host; Get-Date; netsh wlan show networks mode=bssid | Select-String -Pattern "SSID|Authentication|Encryption|Signal|Channel"; Start-Sleep -Seconds 10 }',
    readOnlyNote: 'Read-only Windows netsh query; never disconnects or modifies your adapter.',
  },
  {
    id: 'win-captive-ncsi',
    title: 'Windows Captive-Portal NCSI & Redirect Check',
    platform: 'Windows',
    summary: 'Continuously checks active Wi-Fi interface state and Microsoft NCSI captive-portal probe reachability.',
    command:
      'while ($true) { netsh wlan show interfaces | Select-String "SSID|State|Authentication|Signal"; Invoke-WebRequest -Uri "http://www.msftconnecttest.com/connecttest.txt" -MaximumRedirection 0 -ErrorAction SilentlyContinue | Select-Object StatusCode, @{n="Location";e={$_.Headers.Location}}; Start-Sleep -Seconds 15 }',
    readOnlyNote: 'Read-only HTTP 302 redirect inspection (MaximumRedirection 0) to detect captive portals safely.',
  },
  {
    id: 'tshark-captive-watch',
    title: 'Continuous tshark + Npcap Captive-Portal Filter',
    platform: 'Wireshark / Npcap',
    summary: 'Streams live DHCP, DNS captive probes, and HTTP 302/307 portal redirects via Wireshark tshark + Npcap.',
    command:
      'tshark -i 1 -n -Y "http.response.code == 302 || http.response.code == 307 || dns.qry.name contains \\"captive\\" || dns.qry.name contains \\"msftconnecttest\\" || dhcp"',
    readOnlyNote: 'Passive read-only tshark display filter; runs continuously until stopped.',
  },
  {
    id: 'pi5-nmcli-captive',
    title: 'Raspberry Pi 5 Continuous Captive Wi-Fi Watch',
    platform: 'Pi 5 / Linux',
    summary: 'Continuously checks NetworkManager captive-portal status (full/portal/limited) and nearby Wi-Fi APs.',
    command:
      'while true; do date; nmcli networking connectivity check; nmcli -f SSID,BSSID,SECURITY,SIGNAL,CHAN dev wifi list --rescan yes; sleep 10; done',
    readOnlyNote: 'Native Linux NetworkManager read-only scan loop; safe alongside 4B Pi 5 LLM.',
  },
];

export const DEFAULT_CONTINUOUS_WIFI_CONFIG: ContinuousWifiConfig = {
  enabled: false,
  intervalSec: 10,
  autoSaveToCaptures: true,
  activeCommandIds: ['win-continuous-bssid', 'tshark-captive-watch'],
};

const CAPTIVE_SSID_HINTS =
  /\b(?:guest|free[\s_-]*wi-?fi|public|airport|hotel|motel|lounge|cafe|coffee|starbucks|marriott|hilton|hyatt|sheraton|boingo|xfinitywifi|attwifi|captive|portal|visitor|hotspot|train|flight|inflight|library|mall|hospital|lobby)\b/i;

const OPEN_SECURITY_RX = /^(?:open|none|unsecured|--|\s*)$/i;

/**
 * Classifies a scanned Wi-Fi access point for captive-portal / open-network indicators.
 */
export function classifyCaptiveWifiCandidate(
  ssid: string,
  security: string
): { status: CaptiveWifiClassification; reason: string } {
  const cleanSsid = String(ssid || '').trim();
  const normalizedSsid = cleanSsid.replace(/[_-]+/g, ' ');
  const cleanSec = String(security || '').trim();
  const isOpen = OPEN_SECURITY_RX.test(cleanSec) || /\bopen\b/i.test(cleanSec);
  const hasCaptiveHint = CAPTIVE_SSID_HINTS.test(normalizedSsid);

  if (isOpen && hasCaptiveHint) {
    return {
      status: 'likely-captive',
      reason: 'Open Wi-Fi with public/guest hotspot SSID signature (high captive-portal likelihood).',
    };
  }
  if (hasCaptiveHint) {
    return {
      status: 'likely-captive',
      reason: 'Public/guest SSID signature commonly paired with a captive-portal login page.',
    };
  }
  if (isOpen) {
    return {
      status: 'open-unencrypted',
      reason: 'Unencrypted Open Wi-Fi network (no WPA2/WPA3 link encryption; verify VPN/captive portal).',
    };
  }
  return {
    status: 'standard-secured',
    reason: `Secured wireless network (${cleanSec || 'WPA2/WPA3'}).`,
  };
}

/**
 * Deduplicates and merges live Wi-Fi sweep detections into the persistent collection.
 */
export function mergeContinuousWifiSweep(
  existing: ContinuousWifiRecord[],
  detections: LiveWifiDetectionInput[],
  observedAtIso: string
): {
  records: ContinuousWifiRecord[];
  newlyDiscovered: ContinuousWifiRecord[];
  captiveCount: number;
} {
  const byBssid = new Map<string, ContinuousWifiRecord>();
  for (const rec of existing) {
    byBssid.set(rec.bssid.toUpperCase(), rec);
  }

  const newlyDiscovered: ContinuousWifiRecord[] = [];

  for (const item of detections) {
    const bssid = String(item.identifier || '').trim().toUpperCase();
    if (!bssid) continue;
    const ssid = String(item.label || '<Hidden SSID>').trim() || '<Hidden SSID>';
    const security = String(item.securityOrClass || 'Unknown').trim();
    const rssi = Number.isFinite(Number(item.rssiDbm)) ? Number(item.rssiDbm) : -80;
    const band = String(item.band || '2.4 GHz').trim();
    const channel = String(item.channelOrUuid || 'Auto').trim();
    const vendor = String(item.vendor || 'Wi-Fi AP').trim();
    const ts = item.observedAtIso || observedAtIso;
    const classification = classifyCaptiveWifiCandidate(ssid, security);

    const prev = byBssid.get(bssid);
    if (prev) {
      byBssid.set(bssid, {
        ...prev,
        ssid: ssid !== '<Hidden SSID>' ? ssid : prev.ssid,
        security: security !== 'Unknown' ? security : prev.security,
        band,
        channel,
        vendor,
        rssiDbm: rssi,
        peakRssiDbm: Math.max(prev.peakRssiDbm, rssi),
        seenCount: prev.seenCount + 1,
        lastSeenIso: ts,
        captiveStatus: classification.status,
        captiveReason: classification.reason,
      });
    } else {
      const created: ContinuousWifiRecord = {
        bssid,
        ssid,
        security,
        band,
        channel,
        vendor,
        rssiDbm: rssi,
        peakRssiDbm: rssi,
        seenCount: 1,
        firstSeenIso: ts,
        lastSeenIso: ts,
        captiveStatus: classification.status,
        captiveReason: classification.reason,
      };
      byBssid.set(bssid, created);
      newlyDiscovered.push(created);
    }
  }

  const rank = (s: CaptiveWifiClassification) =>
    s === 'likely-captive' ? 0 : s === 'open-unencrypted' ? 1 : 2;

  const records = Array.from(byBssid.values()).sort((a, b) => {
    const rDiff = rank(a.captiveStatus) - rank(b.captiveStatus);
    if (rDiff !== 0) return rDiff;
    return b.rssiDbm - a.rssiDbm;
  });

  const captiveCount = records.filter((r) => r.captiveStatus !== 'standard-secured').length;

  return { records, newlyDiscovered, captiveCount };
}

/**
 * Toggles a persistent captive Wi-Fi command ON or OFF (stays in that state until toggled again).
 */
export function togglePersistentCommandId(activeIds: string[], commandId: string): string[] {
  const validIds = new Set(CAPTIVE_WIFI_COMMANDS.map((c) => c.id));
  if (!validIds.has(commandId)) return activeIds;
  if (activeIds.includes(commandId)) {
    return activeIds.filter((id) => id !== commandId);
  }
  return [...activeIds, commandId];
}

/**
 * Builds a clean copyable/downloadable read-only watch script containing ONLY the commands
 * currently toggled ON by the user.
 */
export function buildActiveCaptiveCommandBundle(activeIds: string[]): string {
  const armed = CAPTIVE_WIFI_COMMANDS.filter((c) => activeIds.includes(c.id));
  if (armed.length === 0) {
    return '# No captive Wi-Fi commands are currently toggled ON.\n# Enable one or more commands in PlatyPi -> Captures to generate a persistent watch script.';
  }

  const lines = [
    '# ==========================================================================',
    '# PlatyPi OS — Persistent Read-Only Captive Wi-Fi Watch Commands',
    `# Armed commands: ${armed.length} (stays ON until explicitly turned OFF)`,
    '# Strictly defensive & read-only — zero packet injection or spoofing.',
    '# ==========================================================================',
    '',
  ];

  for (const item of armed) {
    lines.push(`# [${item.platform}] ${item.title}`);
    lines.push(`# ${item.readOnlyNote}`);
    lines.push(item.command);
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Safely parses persisted continuous Wi-Fi configuration from localStorage JSON.
 */
export function parsePersistedContinuousState(raw: string | null): {
  config: ContinuousWifiConfig;
  records: ContinuousWifiRecord[];
  sweepCount: number;
} {
  if (!raw) {
    return {
      config: DEFAULT_CONTINUOUS_WIFI_CONFIG,
      records: [],
      sweepCount: 0,
    };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const cfg = (parsed.config ?? {}) as Record<string, unknown>;
    const validIntervals = new Set([5, 10, 15, 30]);
    const intervalSec = validIntervals.has(Number(cfg.intervalSec))
      ? (Number(cfg.intervalSec) as 5 | 10 | 15 | 30)
      : DEFAULT_CONTINUOUS_WIFI_CONFIG.intervalSec;
    const validCmdIds = new Set(CAPTIVE_WIFI_COMMANDS.map((c) => c.id));
    const activeCommandIds = Array.isArray(cfg.activeCommandIds)
      ? cfg.activeCommandIds.map(String).filter((id) => validCmdIds.has(id))
      : DEFAULT_CONTINUOUS_WIFI_CONFIG.activeCommandIds;

    const records = Array.isArray(parsed.records)
      ? (parsed.records as ContinuousWifiRecord[]).filter(
          (r) => r && typeof r.bssid === 'string' && typeof r.ssid === 'string'
        )
      : [];

    const sweepCount =
      typeof parsed.sweepCount === 'number' && Number.isFinite(parsed.sweepCount) && parsed.sweepCount >= 0
        ? Math.floor(parsed.sweepCount)
        : 0;

    return {
      config: {
        enabled: Boolean(cfg.enabled),
        intervalSec,
        autoSaveToCaptures:
          typeof cfg.autoSaveToCaptures === 'boolean' ? cfg.autoSaveToCaptures : true,
        activeCommandIds,
      },
      records,
      sweepCount,
    };
  } catch {
    return {
      config: DEFAULT_CONTINUOUS_WIFI_CONFIG,
      records: [],
      sweepCount: 0,
    };
  }
}
