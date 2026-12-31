/**
 * PlatyPi OS — Continuous Passive Wi-Fi & Captive-Portal Scan/Collect Logic
 *
 * Pure, strictly defensive & read-only logic for:
 *  - Persistent ON/OFF continuous Wi-Fi scanning until explicitly turned off by the user
 *  - 2.4 GHz, 5 GHz (UNII-1/2A/2C/3/4), and 6 GHz (Wi-Fi 6E/7 + PSC) frequency sweep planning
 *  - Detecting open / likely captive-portal Wi-Fi access points (hotel, airport, cafe, guest)
 *  - Merging & deduplicating observed real Wi-Fi BSSIDs across scan cycles
 *  - Managing persistent armed read-only captive-portal & tri-band diagnostic commands
 */

export type WifiBandId = '2.4ghz' | '5ghz' | '6ghz';

export type CaptiveWifiClassification =
  | 'likely-captive'
  | 'open-unencrypted'
  | 'standard-secured';

export interface WifiBandSpec {
  id: WifiBandId;
  label: string;
  shortLabel: string;
  freqRangeLabel: string;
  channels: number[];
  dfsChannels: number[];
  pscChannels: number[];
}

export const WIFI_6GHZ_ALL_CHANNELS: number[] = Array.from({ length: 59 }, (_, i) => 1 + i * 4); // 1, 5, 9 ... 233
export const WIFI_6GHZ_PSC_CHANNELS: number[] = [
  5, 21, 37, 53, 69, 85, 101, 117, 133, 149, 165, 181, 197, 213, 229,
];
export const WIFI_5GHZ_NON_DFS_CHANNELS: number[] = [36, 40, 44, 48, 149, 153, 157, 161, 165, 169, 173, 177];
export const WIFI_5GHZ_DFS_CHANNELS: number[] = [
  52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
];
export const WIFI_5GHZ_ALL_CHANNELS: number[] = [
  ...WIFI_5GHZ_NON_DFS_CHANNELS.slice(0, 4),
  ...WIFI_5GHZ_DFS_CHANNELS,
  ...WIFI_5GHZ_NON_DFS_CHANNELS.slice(4),
];
export const WIFI_24GHZ_CHANNELS: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export const WIFI_BAND_ORDER: WifiBandId[] = ['2.4ghz', '5ghz', '6ghz'];

export const WIFI_BAND_SPECS: Record<WifiBandId, WifiBandSpec> = {
  '2.4ghz': {
    id: '2.4ghz',
    label: '2.4 GHz',
    shortLabel: '2.4G',
    freqRangeLabel: '2412–2472 MHz',
    channels: WIFI_24GHZ_CHANNELS,
    dfsChannels: [],
    pscChannels: [1, 6, 11],
  },
  '5ghz': {
    id: '5ghz',
    label: '5 GHz',
    shortLabel: '5G',
    freqRangeLabel: '5180–5885 MHz',
    channels: WIFI_5GHZ_ALL_CHANNELS,
    dfsChannels: WIFI_5GHZ_DFS_CHANNELS,
    pscChannels: WIFI_5GHZ_NON_DFS_CHANNELS,
  },
  '6ghz': {
    id: '6ghz',
    label: '6 GHz',
    shortLabel: '6G',
    freqRangeLabel: '5955–7115 MHz',
    channels: WIFI_6GHZ_ALL_CHANNELS,
    dfsChannels: [],
    pscChannels: WIFI_6GHZ_PSC_CHANNELS,
  },
};

export interface LiveWifiDetectionInput {
  id?: string;
  label: string;
  identifier: string;
  vendor?: string;
  band?: string;
  channelOrUuid?: string;
  securityOrClass?: string;
  rssiDbm?: number;
  frequencyMhz?: number;
  observedAtIso?: string;
}

export interface ContinuousWifiRecord {
  bssid: string;
  ssid: string;
  security: string;
  band: string;
  bandId?: WifiBandId;
  frequencyMhz?: number;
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
  sweepBands: WifiBandId[];
  pscOnly6Ghz: boolean;
  includeDfs5Ghz: boolean;
}

export interface CaptiveWifiCommandSpec {
  id: string;
  title: string;
  platform: 'Windows' | 'Wireshark / Npcap' | 'Pi 5 / Linux' | 'OpenWrt';
  summary: string;
  command: string;
  readOnlyNote: string;
}

export interface WifiBandSweepPlan {
  bands: WifiBandId[];
  channels: number[];
  frequenciesMhz: number[];
  bandBreakdown: Record<WifiBandId, number>;
  label: string;
  estimatedDwellSec: number;
  iwScanCommand: string;
}

export const CONTINUOUS_WIFI_STORAGE_KEY = 'platypi_continuous_wifi_v1';

export const CAPTIVE_WIFI_COMMANDS: CaptiveWifiCommandSpec[] = [
  {
    id: 'win-continuous-bssid',
    title: 'Continuous Windows BSSID & Tri-Band Wi-Fi Loop',
    platform: 'Windows',
    summary: 'Polls Windows WLAN BSSIDs continuously across 2.4, 5, and 6 GHz and highlights Open/Captive hotspots until Ctrl+C.',
    command:
      'while ($true) { Clear-Host; Get-Date; netsh wlan show networks mode=bssid | Select-String -Pattern "SSID|Authentication|Encryption|Signal|Band|Channel|Radio type"; Start-Sleep -Seconds 10 }',
    readOnlyNote: 'Read-only Windows netsh query; never disconnects or modifies your adapter.',
  },
  {
    id: 'win-captive-ncsi',
    title: 'Windows Captive-Portal NCSI & Redirect Check',
    platform: 'Windows',
    summary: 'Continuously checks active Wi-Fi interface state and Microsoft NCSI captive-portal probe reachability.',
    command:
      'while ($true) { netsh wlan show interfaces | Select-String "SSID|State|Authentication|Band|Signal"; Invoke-WebRequest -Uri "http://www.msftconnecttest.com/connecttest.txt" -MaximumRedirection 0 -ErrorAction SilentlyContinue | Select-Object StatusCode, @{n="Location";e={$_.Headers.Location}}; Start-Sleep -Seconds 15 }',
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
    title: 'Raspberry Pi 5 Continuous 2.4 / 5 / 6 GHz Wi-Fi Watch',
    platform: 'Pi 5 / Linux',
    summary: 'Continuously checks NetworkManager captive-portal status and nearby Wi-Fi APs with frequency (MHz) and channel.',
    command:
      'while true; do date; nmcli networking connectivity check; nmcli -f SSID,BSSID,SECURITY,SIGNAL,CHAN,FREQ,RATE dev wifi list --rescan yes; sleep 10; done',
    readOnlyNote: 'Native Linux NetworkManager read-only scan loop; safe alongside 4B Pi 5 LLM.',
  },
  {
    id: 'openwrt-triband-sweep',
    title: 'OpenWrt 5 GHz & 6 GHz PSC Continuous Frequency Sweep',
    platform: 'OpenWrt',
    summary: 'Passive iw scan sweeping 5 GHz (UNII-1/3) and 6 GHz Wi-Fi 6E Preferred Scanning Channels on OpenWrt routers.',
    command:
      'IFACE=phy0-ap0; while true; do date; iw dev "$IFACE" scan freq 5180 5200 5220 5240 5745 5765 5785 5805 5825 5975 6055 6135 6215 6295 6375 6455 6535 6615 6695 6775 6855 6935 7015 7095 2>/dev/null | grep -E "^BSS|freq:|signal:|SSID:"; sleep 10; done',
    readOnlyNote: 'Read-only OpenWrt nl80211 frequency sweep; adjust IFACE to match `iw dev` output on your router.',
  },
];

export const DEFAULT_CONTINUOUS_WIFI_CONFIG: ContinuousWifiConfig = {
  enabled: false,
  intervalSec: 10,
  autoSaveToCaptures: true,
  activeCommandIds: ['win-continuous-bssid', 'tshark-captive-watch'],
  sweepBands: ['2.4ghz', '5ghz', '6ghz'],
  pscOnly6Ghz: true,
  includeDfs5Ghz: true,
};

/**
 * Converts a Wi-Fi channel number and band ID into its center frequency in MHz (IEEE 802.11).
 */
export function wifiChannelToFrequencyMhz(channel: number, bandId: WifiBandId): number {
  const ch = Math.round(channel);
  if (bandId === '6ghz') {
    if (ch === 2) return 5935;
    return 5950 + Math.max(1, Math.min(233, ch)) * 5;
  }
  if (bandId === '5ghz') {
    return 5000 + Math.max(32, Math.min(177, ch)) * 5;
  }
  if (ch === 14) return 2484;
  return 2407 + Math.max(1, Math.min(13, ch)) * 5;
}

/**
 * Resolves canonical Wi-Fi band ID, display label, channel, and center frequency in MHz
 * from heterogeneous OS scan parsers (`netsh`, `nmcli`, `iw`, `airport`, `system_profiler`).
 */
export function resolveWifiBandAndFrequency(input: {
  channel?: number | string;
  frequencyMhz?: number;
  bandHint?: string;
}): {
  bandId: WifiBandId;
  bandLabel: '2.4 GHz' | '5 GHz' | '6 GHz';
  channelNum: number;
  frequencyMhz: number;
} {
  const rawHint = String(input.bandHint ?? '').toLowerCase();
  const parsedFreq = Number(input.frequencyMhz);
  const hasFreq = Number.isFinite(parsedFreq) && parsedFreq >= 2400 && parsedFreq <= 7200;

  const chStr = String(input.channel ?? '').replace(/[^0-9]/g, '');
  const parsedCh = chStr ? Number.parseInt(chStr, 10) : NaN;
  const hasCh = Number.isFinite(parsedCh) && parsedCh > 0;

  let bandId: WifiBandId;
  if (hasFreq) {
    bandId = parsedFreq >= 5925 ? '6ghz' : parsedFreq >= 4900 ? '5ghz' : '2.4ghz';
  } else if (/\b6\s*(?:ghz|g|e)\b|6g\d|wifi\s*6e|802\.11ax.*6/i.test(rawHint)) {
    bandId = '6ghz';
  } else if (/\b5\s*(?:ghz|g)\b|5g\d|802\.11a(?:c|(?![x]))/i.test(rawHint)) {
    bandId = '5ghz';
  } else if (/\b2(?:\.4)?\s*(?:ghz|g)\b/i.test(rawHint)) {
    bandId = '2.4ghz';
  } else if (hasCh) {
    bandId = parsedCh > 177 ? '6ghz' : parsedCh >= 32 ? '5ghz' : '2.4ghz';
  } else {
    bandId = '2.4ghz';
  }

  let channelNum: number;
  if (hasCh) {
    channelNum = parsedCh;
  } else if (hasFreq) {
    if (bandId === '6ghz') {
      channelNum = parsedFreq === 5935 ? 2 : Math.max(1, Math.round((parsedFreq - 5950) / 5));
    } else if (bandId === '5ghz') {
      channelNum = Math.max(32, Math.round((parsedFreq - 5000) / 5));
    } else {
      channelNum = parsedFreq === 2484 ? 14 : Math.max(1, Math.min(13, Math.round((parsedFreq - 2407) / 5)));
    }
  } else {
    channelNum = bandId === '6ghz' ? 37 : bandId === '5ghz' ? 36 : 6;
  }

  const frequencyMhz = hasFreq
    ? Math.round(parsedFreq)
    : wifiChannelToFrequencyMhz(channelNum, bandId);

  const bandLabel = WIFI_BAND_SPECS[bandId].label as '2.4 GHz' | '5 GHz' | '6 GHz';
  return { bandId, bandLabel, channelNum, frequencyMhz };
}

/**
 * Normalizes a requested band list from query strings or UI toggles.
 */
export function normalizeWifiBandList(raw: unknown): WifiBandId[] {
  const valid = new Set<WifiBandId>(WIFI_BAND_ORDER);
  if (!Array.isArray(raw)) {
    if (typeof raw === 'string' && raw.trim()) {
      const tokens = raw
        .toLowerCase()
        .split(/[,\s]+/)
        .map((t) => {
          if (t === '2.4' || t === '2.4g' || t === '2.4ghz') return '2.4ghz';
          if (t === '5' || t === '5g' || t === '5ghz') return '5ghz';
          if (t === '6' || t === '6g' || t === '6e' || t === '6ghz') return '6ghz';
          return t;
        })
        .filter((t): t is WifiBandId => valid.has(t as WifiBandId));
      if (tokens.length > 0) {
        return WIFI_BAND_ORDER.filter((b) => tokens.includes(b));
      }
    }
    return [...WIFI_BAND_ORDER];
  }
  const picked = new Set(
    raw
      .map((item) => String(item).toLowerCase())
      .filter((t): t is WifiBandId => valid.has(t as WifiBandId))
  );
  return picked.size > 0 ? WIFI_BAND_ORDER.filter((b) => picked.has(b)) : [...WIFI_BAND_ORDER];
}

/**
 * Generates an ordered channel and MHz frequency sweep plan for 2.4 GHz, 5 GHz, and 6 GHz.
 */
export function buildWifiBandSweepPlan(
  selectedBands: WifiBandId[],
  opts?: { pscOnly6Ghz?: boolean; includeDfs5Ghz?: boolean; interfaceName?: string }
): WifiBandSweepPlan {
  const bands = normalizeWifiBandList(selectedBands);
  const pscOnly6Ghz = opts?.pscOnly6Ghz ?? true;
  const includeDfs5Ghz = opts?.includeDfs5Ghz ?? true;
  const iface = String(opts?.interfaceName || 'wlan0').replace(/[^a-zA-Z0-9._-]/g, '') || 'wlan0';

  const channels: number[] = [];
  const frequenciesMhz: number[] = [];
  const bandBreakdown: Record<WifiBandId, number> = {
    '2.4ghz': 0,
    '5ghz': 0,
    '6ghz': 0,
  };

  for (const band of bands) {
    let bandChannels: number[];
    if (band === '2.4ghz') {
      bandChannels = WIFI_24GHZ_CHANNELS;
    } else if (band === '5ghz') {
      bandChannels = includeDfs5Ghz ? WIFI_5GHZ_ALL_CHANNELS : WIFI_5GHZ_NON_DFS_CHANNELS;
    } else {
      bandChannels = pscOnly6Ghz ? WIFI_6GHZ_PSC_CHANNELS : WIFI_6GHZ_ALL_CHANNELS;
    }
    bandBreakdown[band] = bandChannels.length;
    for (const ch of bandChannels) {
      channels.push(ch);
      frequenciesMhz.push(wifiChannelToFrequencyMhz(ch, band));
    }
  }

  const label = bands.map((b) => WIFI_BAND_SPECS[b].label).join(' + ');
  const estimatedDwellSec = Math.round(frequenciesMhz.length * 0.12 * 10) / 10;
  const iwScanCommand = `iw dev ${iface} scan freq ${frequenciesMhz.join(' ')}`;

  return {
    bands,
    channels,
    frequenciesMhz,
    bandBreakdown,
    label,
    estimatedDwellSec,
    iwScanCommand,
  };
}

/**
 * Counts collected records across 2.4 GHz, 5 GHz, and 6 GHz bands.
 */
export function summarizeWifiBandCounts(records: readonly ContinuousWifiRecord[]): {
  '2.4ghz': number;
  '5ghz': number;
  '6ghz': number;
  captiveByBand: Record<WifiBandId, number>;
} {
  const counts: Record<WifiBandId, number> = { '2.4ghz': 0, '5ghz': 0, '6ghz': 0 };
  const captiveByBand: Record<WifiBandId, number> = { '2.4ghz': 0, '5ghz': 0, '6ghz': 0 };

  for (const rec of records) {
    const resolved =
      rec.bandId ??
      resolveWifiBandAndFrequency({
        bandHint: rec.band,
        channel: rec.channel,
        frequencyMhz: rec.frequencyMhz,
      }).bandId;
    counts[resolved] += 1;
    if (rec.captiveStatus !== 'standard-secured') {
      captiveByBand[resolved] += 1;
    }
  }

  return {
    ...counts,
    captiveByBand,
  };
}

export function filterContinuousRecordsByBands(
  records: readonly ContinuousWifiRecord[],
  bands: readonly WifiBandId[]
): ContinuousWifiRecord[] {
  const allowed = new Set(normalizeWifiBandList([...bands]));
  return records.filter((rec) => {
    const b =
      rec.bandId ??
      resolveWifiBandAndFrequency({
        bandHint: rec.band,
        channel: rec.channel,
        frequencyMhz: rec.frequencyMhz,
      }).bandId;
    return allowed.has(b);
  });
}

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
 * Deduplicates and merges live Wi-Fi sweep detections into the persistent collection,
 * optionally scoped to the active sweep bands (2.4 / 5 / 6 GHz).
 */
export function mergeContinuousWifiSweep(
  existing: ContinuousWifiRecord[],
  detections: LiveWifiDetectionInput[],
  observedAtIso: string,
  allowedBands?: WifiBandId[]
): {
  records: ContinuousWifiRecord[];
  newlyDiscovered: ContinuousWifiRecord[];
  captiveCount: number;
  bandCounts: Record<WifiBandId, number>;
} {
  const byBssid = new Map<string, ContinuousWifiRecord>();
  for (const rec of existing) {
    byBssid.set(rec.bssid.toUpperCase(), rec);
  }
  const bandFilter = allowedBands ? new Set(normalizeWifiBandList(allowedBands)) : null;

  const newlyDiscovered: ContinuousWifiRecord[] = [];

  for (const item of detections) {
    const bssid = String(item.identifier || '').trim().toUpperCase();
    if (!bssid) continue;
    const resolved = resolveWifiBandAndFrequency({
      bandHint: item.band,
      channel: item.channelOrUuid,
      frequencyMhz: item.frequencyMhz,
    });
    if (bandFilter && !bandFilter.has(resolved.bandId)) continue;

    const ssid = String(item.label || '<Hidden SSID>').trim() || '<Hidden SSID>';
    const security = String(item.securityOrClass || 'Unknown').trim();
    const rssi = Number.isFinite(Number(item.rssiDbm)) ? Number(item.rssiDbm) : -80;
    const band = resolved.bandLabel;
    const channel = String(item.channelOrUuid || `CH ${resolved.channelNum}`).trim();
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
        bandId: resolved.bandId,
        frequencyMhz: resolved.frequencyMhz,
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
        bandId: resolved.bandId,
        frequencyMhz: resolved.frequencyMhz,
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
  const counts = summarizeWifiBandCounts(records);

  return {
    records,
    newlyDiscovered,
    captiveCount,
    bandCounts: {
      '2.4ghz': counts['2.4ghz'],
      '5ghz': counts['5ghz'],
      '6ghz': counts['6ghz'],
    },
  };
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
    '# PlatyPi OS — Persistent Read-Only Captive & Tri-Band Wi-Fi Watch Commands',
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

    const sweepBands = normalizeWifiBandList(cfg.sweepBands);
    const pscOnly6Ghz = typeof cfg.pscOnly6Ghz === 'boolean' ? cfg.pscOnly6Ghz : true;
    const includeDfs5Ghz = typeof cfg.includeDfs5Ghz === 'boolean' ? cfg.includeDfs5Ghz : true;

    const records = Array.isArray(parsed.records)
      ? (parsed.records as ContinuousWifiRecord[])
          .filter((r) => r && typeof r.bssid === 'string' && typeof r.ssid === 'string')
          .map((r) => {
            if (r.bandId && r.frequencyMhz) return r;
            const resolved = resolveWifiBandAndFrequency({
              bandHint: r.band,
              channel: r.channel,
              frequencyMhz: r.frequencyMhz,
            });
            return {
              ...r,
              band: resolved.bandLabel,
              bandId: resolved.bandId,
              frequencyMhz: resolved.frequencyMhz,
            };
          })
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
        sweepBands,
        pscOnly6Ghz,
        includeDfs5Ghz,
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
