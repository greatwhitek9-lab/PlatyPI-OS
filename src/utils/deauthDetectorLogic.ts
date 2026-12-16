import { CaptureRecord } from '../data/seedData';

export type DeauthSimulationProfileId =
  | 'baseline'
  | 'burst'
  | 'flood'
  | 'targeted-client';

export type MgmtFrameSubtype = 'deauth' | 'disassoc' | 'beacon' | 'probe-req';
export type InterferenceLevel = 'clear' | 'elevated' | 'critical';

export interface DeauthSimulationProfile {
  id: DeauthSimulationProfileId;
  label: string;
  shortLabel: string;
  description: string;
  defaultTargetHint: string;
}

export interface Simulated80211Frame {
  id: string;
  seq: number;
  timestampMs: number;
  timestampIso: string;
  subtype: MgmtFrameSubtype;
  subtypeHex: '0x0C' | '0x0A' | '0x08' | '0x04';
  frameTypeLabel: string;
  bssid: string;
  ssidHint: string;
  targetMac: string;
  isBroadcast: boolean;
  channel: number;
  band: '2.4 GHz' | '5 GHz';
  rssiDbm: number;
  reasonCode: number | null;
  reasonLabel: string;
  pmfProtected: boolean;
}

export interface BssidDeauthSummary {
  bssid: string;
  ssidHint: string;
  channel: number;
  band: '2.4 GHz' | '5 GHz';
  deauthAndDisassocCount: number;
  broadcastCount: number;
  targetedCount: number;
  lastSeenIso: string;
  dominantReasonCode: number | null;
  dominantReasonLabel: string;
  avgRssiDbm: number;
}

export interface InterferenceAssessment {
  level: InterferenceLevel;
  activeWarning: boolean;
  ratePerSec: number;
  recent1sCount: number;
  windowDeauthCount: number;
  windowDurationSec: number;
  affectedBssid: string | null;
  affectedSsid: string | null;
  affectedChannel: number | null;
  dominantReasonCode: number | null;
  dominantReasonLabel: string | null;
  headline: string;
  detail: string;
  recommendedActions: string[];
}

export interface DeauthDetectorState {
  totalMgmtFrames: number;
  deauthCount: number;
  disassocCount: number;
  benignMgmtCount: number;
  broadcastDeauthCount: number;
  targetedDeauthCount: number;
  peakDeauthPerSec: number;
  thresholdPerSec: number;
  windowDurationSec: number;
  nextSeq: number;
  windowTimestampsMs: number[];
  bssidTallies: Record<string, BssidDeauthSummary>;
  recentFrames: Simulated80211Frame[];
  lastUpdatedIso: string | null;
  assessment: InterferenceAssessment;
}

export const DEAUTH_REASON_CODES: Record<number, string> = {
  1: 'Reason 1 · Unspecified reason',
  2: 'Reason 2 · Previous authentication no longer valid',
  4: 'Reason 4 · Disassociated due to inactivity',
  6: 'Reason 6 · Class 2 frame received from nonauthenticated STA',
  7: 'Reason 7 · Class 3 frame received from nonassociated STA',
  8: 'Reason 8 · Disassociated because sending STA is leaving BSS',
};

export const DEAUTH_SIMULATION_PROFILES: DeauthSimulationProfile[] = [
  {
    id: 'baseline',
    label: 'Baseline Quiet Airspace',
    shortLabel: 'Baseline',
    description:
      'Normal management traffic (beacons & probe requests) with an occasional standard client roaming disconnect.',
    defaultTargetHint: 'Nominal channel activity',
  },
  {
    id: 'burst',
    label: 'Intermittent Interference Burst',
    shortLabel: 'Burst',
    description:
      'Periodic spikes of unprotected 0x0C deauthentication frames targeting 2.4 GHz Channel 6 clients.',
    defaultTargetHint: 'Channel 6 · Lab-Guest-24G',
  },
  {
    id: 'flood',
    label: 'Sustained Deauth Flood',
    shortLabel: 'Flood',
    description:
      'High-rate broadcast (FF:FF:FF:FF:FF:FF) 0x0C + 0x0A flood simulating active wireless DoS interference.',
    defaultTargetHint: 'Broadcast FF:FF:FF:FF:FF:FF',
  },
  {
    id: 'targeted-client',
    label: 'Targeted Client Disconnect',
    shortLabel: 'Targeted STA',
    description:
      'Focused spoofed Reason 7 deauthentication frames aimed at a single workstation MAC on 5 GHz Channel 149.',
    defaultTargetHint: '5 GHz Ch 149 · Directed STA',
  },
];

interface SimulatedApFixture {
  bssid: string;
  ssidHint: string;
  channel: number;
  band: '2.4 GHz' | '5 GHz';
  rssiBase: number;
}

const SIM_APS: SimulatedApFixture[] = [
  {
    bssid: 'A4:2B:8C:11:4E:90',
    ssidHint: 'Lab-Corp-5G (SIM)',
    channel: 149,
    band: '5 GHz',
    rssiBase: -52,
  },
  {
    bssid: 'CC:40:D0:7F:21:08',
    ssidHint: 'Lab-Guest-24G (SIM)',
    channel: 6,
    band: '2.4 GHz',
    rssiBase: -48,
  },
  {
    bssid: '00:1A:2B:99:C3:14',
    ssidHint: 'IoT-Telemetry (SIM)',
    channel: 11,
    band: '2.4 GHz',
    rssiBase: -61,
  },
];

const SIM_CLIENT_MACS = [
  '3C:52:82:10:A4:7B',
  'D8:BB:C1:44:9E:02',
  'F4:D4:88:71:20:C9',
  '90:E8:68:33:1F:5A',
];

const RECENT_FRAMES_LIMIT = 60;
const BROADCAST_MAC = 'FF:FF:FF:FF:FF:FF';

function deterministicStep(seed: number, offset: number): number {
  const x = Math.sin((seed + 1) * 12.9898 + (offset + 1) * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function getReasonCodeLabel(reasonCode: number | null): string {
  if (reasonCode === null) return 'N/A (Normal Mgmt)';
  return DEAUTH_REASON_CODES[reasonCode] ?? `Reason ${reasonCode} · Management code`;
}

function buildMitigationActions(
  level: InterferenceLevel,
  dominantReasonCode: number | null,
  affectedChannel: number | null
): string[] {
  if (level === 'clear') {
    return [
      'Keep Protected Management Frames (WPA3-SAE / 802.11w PMF) enabled on managed APs.',
      'Continue monitoring 0x0C Deauth & 0x0A Disassoc baselines for sudden Reason 7 spikes.',
    ];
  }

  const actions = [
    'Enable WPA3-SAE or mandatory 802.11w Protected Management Frames (PMF) so clients ignore spoofed deauth frames.',
  ];
  if (affectedChannel && affectedChannel <= 14) {
    actions.push(
      `Move critical stations from crowded 2.4 GHz (Ch ${affectedChannel}) onto 5 GHz / 6 GHz channels with PMF.`
    );
  } else {
    actions.push(
      'Cross-check RSSI consistency between legitimate AP beacons and anomalous deauth bursts to spot spoofed transmitters.'
    );
  }
  if (dominantReasonCode === 7 || dominantReasonCode === 2) {
    actions.push(
      'High Reason 7/2 ratio matches unauthenticated frame injection patterns; export Wireshark filter (wlan.fc.type_subtype == 0x0c) for triage.'
    );
  }
  return actions;
}

export function evaluateInterferenceAssessment(params: {
  windowTimestampsMs: number[];
  bssidTallies: Record<string, BssidDeauthSummary>;
  thresholdPerSec: number;
  windowDurationSec: number;
  nowMs: number;
}): InterferenceAssessment {
  const { windowTimestampsMs, bssidTallies, thresholdPerSec, windowDurationSec, nowMs } = params;
  const safeWindowSec = Math.max(1, windowDurationSec);
  const windowCutoffMs = nowMs - safeWindowSec * 1000;
  const recent1sCutoffMs = nowMs - 1000;

  let windowDeauthCount = 0;
  let recent1sCount = 0;
  for (const ts of windowTimestampsMs) {
    if (ts >= windowCutoffMs) {
      windowDeauthCount += 1;
      if (ts >= recent1sCutoffMs) {
        recent1sCount += 1;
      }
    }
  }

  const avgWindowRate = windowDeauthCount / safeWindowSec;
  const rawRate = Math.max(recent1sCount, avgWindowRate);
  const ratePerSec = Math.round(rawRate * 10) / 10;

  const tallies = Object.values(bssidTallies).sort(
    (a, b) => b.deauthAndDisassocCount - a.deauthAndDisassocCount
  );
  const topSource = tallies[0] ?? null;

  let level: InterferenceLevel = 'clear';
  if (ratePerSec >= thresholdPerSec * 2.5 || avgWindowRate >= thresholdPerSec * 1.5) {
    level = 'critical';
  } else if (ratePerSec >= thresholdPerSec) {
    level = 'elevated';
  }

  const activeWarning = level !== 'clear';
  const affectedBssid = activeWarning && topSource ? topSource.bssid : null;
  const affectedSsid = activeWarning && topSource ? topSource.ssidHint : null;
  const affectedChannel = activeWarning && topSource ? topSource.channel : null;
  const dominantReasonCode = activeWarning && topSource ? topSource.dominantReasonCode : null;
  const dominantReasonLabel = activeWarning && topSource ? topSource.dominantReasonLabel : null;

  let headline = 'CLEAR · Simulated Baseline Normal';
  let detail =
    windowDeauthCount === 0
      ? 'No simulated deauthentication or disassociation burst detected within the active observation window.'
      : `Observed ${windowDeauthCount} simulated deauth/disassoc frame(s) in the last ${safeWindowSec}s (${ratePerSec.toFixed(
          1
        )}/s), remaining below the ${thresholdPerSec}/s interference alert threshold.`;

  if (level === 'critical') {
    headline = `CRITICAL INTERFERENCE · Simulated Deauth Flood (${ratePerSec.toFixed(1)}/s)`;
    detail = `Sustained deauthentication/disassociation rate (${ratePerSec.toFixed(
      1
    )}/s) sharply exceeds the ${thresholdPerSec}/s threshold on ${
      affectedSsid ?? 'simulated AP'
    } (${affectedBssid ?? 'Unknown BSSID'}, Ch ${affectedChannel ?? '?'}).`;
  } else if (level === 'elevated') {
    headline = `INTERFERENCE WARNING · Elevated Deauth Burst (${ratePerSec.toFixed(1)}/s)`;
    detail = `Simulated 0x0C/0x0A frame rate reached ${ratePerSec.toFixed(
      1
    )}/s (threshold ${thresholdPerSec}/s) targeting ${
      affectedSsid ?? 'simulated AP'
    } (${affectedBssid ?? 'Unknown BSSID'}, Ch ${affectedChannel ?? '?'}).`;
  }

  return {
    level,
    activeWarning,
    ratePerSec,
    recent1sCount,
    windowDeauthCount,
    windowDurationSec: safeWindowSec,
    affectedBssid,
    affectedSsid,
    affectedChannel,
    dominantReasonCode,
    dominantReasonLabel,
    headline,
    detail,
    recommendedActions: buildMitigationActions(level, dominantReasonCode, affectedChannel),
  };
}

export function createInitialDeauthState(
  thresholdPerSec = 4,
  windowDurationSec = 10
): DeauthDetectorState {
  const safeThreshold = Math.max(1, Math.round(thresholdPerSec));
  const safeWindowSec = Math.max(2, Math.round(windowDurationSec));
  return {
    totalMgmtFrames: 0,
    deauthCount: 0,
    disassocCount: 0,
    benignMgmtCount: 0,
    broadcastDeauthCount: 0,
    targetedDeauthCount: 0,
    peakDeauthPerSec: 0,
    thresholdPerSec: safeThreshold,
    windowDurationSec: safeWindowSec,
    nextSeq: 1,
    windowTimestampsMs: [],
    bssidTallies: {},
    recentFrames: [],
    lastUpdatedIso: null,
    assessment: evaluateInterferenceAssessment({
      windowTimestampsMs: [],
      bssidTallies: {},
      thresholdPerSec: safeThreshold,
      windowDurationSec: safeWindowSec,
      nowMs: 0,
    }),
  };
}

function makeFrame(params: {
  seq: number;
  timestampMs: number;
  subtype: MgmtFrameSubtype;
  ap: SimulatedApFixture;
  targetMac: string;
  reasonCode: number | null;
  rssiJitter: number;
  pmfProtected?: boolean;
}): Simulated80211Frame {
  const { seq, timestampMs, subtype, ap, targetMac, reasonCode, rssiJitter, pmfProtected = false } =
    params;
  const subtypeMeta: Record<
    MgmtFrameSubtype,
    { hex: '0x0C' | '0x0A' | '0x08' | '0x04'; label: string }
  > = {
    deauth: { hex: '0x0C', label: 'Deauthentication (0x0C)' },
    disassoc: { hex: '0x0A', label: 'Disassociation (0x0A)' },
    beacon: { hex: '0x08', label: 'Beacon (0x08)' },
    'probe-req': { hex: '0x04', label: 'Probe Request (0x04)' },
  };
  const meta = subtypeMeta[subtype];
  const isBroadcast = targetMac === BROADCAST_MAC;
  return {
    id: `sim-frame-${seq}-${timestampMs}`,
    seq,
    timestampMs,
    timestampIso: new Date(timestampMs).toISOString(),
    subtype,
    subtypeHex: meta.hex,
    frameTypeLabel: meta.label,
    bssid: ap.bssid,
    ssidHint: ap.ssidHint,
    targetMac,
    isBroadcast,
    channel: ap.channel,
    band: ap.band,
    rssiDbm: Math.max(-92, Math.min(-24, ap.rssiBase + rssiJitter)),
    reasonCode,
    reasonLabel: getReasonCodeLabel(reasonCode),
    pmfProtected,
  };
}

export function generateSimulatedMgmtBatch(
  profileId: DeauthSimulationProfileId,
  tickIndex: number,
  nowMs: number,
  startSeq = 1
): Simulated80211Frame[] {
  const frames: Simulated80211Frame[] = [];
  let seq = startSeq;

  // Baseline beacons / probe requests present on every tick (real-world channel background)
  const benignCount = profileId === 'flood' ? 3 : 4;
  for (let i = 0; i < benignCount; i += 1) {
    const ap = SIM_APS[(tickIndex + i) % SIM_APS.length];
    const isBeacon = i % 2 === 0;
    const jitter = Math.round((deterministicStep(tickIndex, i) - 0.5) * 6);
    frames.push(
      makeFrame({
        seq: seq++,
        timestampMs: nowMs - Math.max(0, 600 - i * 120),
        subtype: isBeacon ? 'beacon' : 'probe-req',
        ap,
        targetMac: isBeacon ? BROADCAST_MAC : SIM_CLIENT_MACS[i % SIM_CLIENT_MACS.length],
        reasonCode: null,
        rssiJitter: jitter,
      })
    );
  }

  if (profileId === 'baseline') {
    // At most 1 normal roaming disassoc every 6th tick
    if (tickIndex % 6 === 3) {
      frames.push(
        makeFrame({
          seq: seq++,
          timestampMs: nowMs - 80,
          subtype: 'disassoc',
          ap: SIM_APS[0],
          targetMac: SIM_CLIENT_MACS[tickIndex % SIM_CLIENT_MACS.length],
          reasonCode: 8,
          rssiJitter: -3,
          pmfProtected: true,
        })
      );
    }
    return frames;
  }

  if (profileId === 'burst') {
    // Alternating calm / spike burst ticks (5..8 deauths on burst ticks, 1..2 on calm ticks)
    const isSpike = tickIndex % 3 !== 0;
    const deauthCount = isSpike ? 6 + (tickIndex % 3) : 1;
    const ap = SIM_APS[1]; // Channel 6 Lab-Guest-24G
    for (let i = 0; i < deauthCount; i += 1) {
      const subtype: MgmtFrameSubtype = i % 4 === 3 ? 'disassoc' : 'deauth';
      const targetBroadcast = i % 2 === 0;
      const reasonCode = subtype === 'disassoc' ? 4 : i % 3 === 0 ? 7 : 2;
      frames.push(
        makeFrame({
          seq: seq++,
          timestampMs: nowMs - i * 45,
          subtype,
          ap,
          targetMac: targetBroadcast ? BROADCAST_MAC : SIM_CLIENT_MACS[i % SIM_CLIENT_MACS.length],
          reasonCode,
          rssiJitter: Math.round((deterministicStep(tickIndex, 20 + i) - 0.5) * 8),
        })
      );
    }
    return frames;
  }

  if (profileId === 'flood') {
    // High-density sustained flood (11..14 frames/sec across broadcast & clients)
    const floodCount = 11 + (tickIndex % 4);
    const ap = SIM_APS[1]; // Channel 6 broadcast target
    for (let i = 0; i < floodCount; i += 1) {
      const subtype: MgmtFrameSubtype = i % 5 === 4 ? 'disassoc' : 'deauth';
      const isBroadcast = i % 5 !== 1;
      const reasonCode = subtype === 'disassoc' ? 1 : i % 2 === 0 ? 7 : 2;
      frames.push(
        makeFrame({
          seq: seq++,
          timestampMs: nowMs - i * 35,
          subtype,
          ap,
          targetMac: isBroadcast ? BROADCAST_MAC : SIM_CLIENT_MACS[i % SIM_CLIENT_MACS.length],
          reasonCode,
          rssiJitter: Math.round((deterministicStep(tickIndex, 40 + i) - 0.5) * 10),
        })
      );
    }
    return frames;
  }

  // targeted-client: directed spoofed frames at a single workstation on 5 GHz Ch 149
  const targetedCount = 6 + (tickIndex % 3);
  const ap = SIM_APS[0];
  const victimMac = SIM_CLIENT_MACS[0];
  for (let i = 0; i < targetedCount; i += 1) {
    const subtype: MgmtFrameSubtype = i % 4 === 3 ? 'disassoc' : 'deauth';
    const reasonCode = subtype === 'disassoc' ? 6 : 7;
    frames.push(
      makeFrame({
        seq: seq++,
        timestampMs: nowMs - i * 50,
        subtype,
        ap,
        targetMac: victimMac,
        reasonCode,
        rssiJitter: -4 + (i % 5),
      })
    );
  }
  return frames;
}

export function ingestSimulatedFrameBatch(
  prev: DeauthDetectorState,
  batch: Simulated80211Frame[],
  nowMs: number,
  thresholdPerSecOverride?: number
): DeauthDetectorState {
  const thresholdPerSec = Math.max(
    1,
    Math.round(thresholdPerSecOverride ?? prev.thresholdPerSec)
  );
  const cutoffMs = nowMs - prev.windowDurationSec * 1000;

  let deauthAdded = 0;
  let disassocAdded = 0;
  let benignAdded = 0;
  let broadcastAdded = 0;
  let targetedAdded = 0;

  const newTimestamps = prev.windowTimestampsMs.filter((ts) => ts >= cutoffMs);
  const nextTallies: Record<string, BssidDeauthSummary> = { ...prev.bssidTallies };

  for (const frame of batch) {
    if (frame.subtype === 'deauth' || frame.subtype === 'disassoc') {
      if (frame.subtype === 'deauth') deauthAdded += 1;
      else disassocAdded += 1;

      if (frame.isBroadcast) broadcastAdded += 1;
      else targetedAdded += 1;

      if (frame.timestampMs >= cutoffMs) {
        newTimestamps.push(frame.timestampMs);
      }

      const key = frame.bssid;
      const existing = nextTallies[key];
      const nextCount = (existing?.deauthAndDisassocCount ?? 0) + 1;
      const nextAvgRssi = existing
        ? Math.round((existing.avgRssiDbm * existing.deauthAndDisassocCount + frame.rssiDbm) / nextCount)
        : frame.rssiDbm;
      nextTallies[key] = {
        bssid: frame.bssid,
        ssidHint: frame.ssidHint,
        channel: frame.channel,
        band: frame.band,
        deauthAndDisassocCount: nextCount,
        broadcastCount: (existing?.broadcastCount ?? 0) + (frame.isBroadcast ? 1 : 0),
        targetedCount: (existing?.targetedCount ?? 0) + (frame.isBroadcast ? 0 : 1),
        lastSeenIso: frame.timestampIso,
        dominantReasonCode: frame.reasonCode ?? existing?.dominantReasonCode ?? null,
        dominantReasonLabel:
          frame.reasonCode !== null
            ? frame.reasonLabel
            : existing?.dominantReasonLabel ?? 'Unspecified',
        avgRssiDbm: nextAvgRssi,
      };
    } else {
      benignAdded += 1;
    }
  }

  const assessment = evaluateInterferenceAssessment({
    windowTimestampsMs: newTimestamps,
    bssidTallies: nextTallies,
    thresholdPerSec,
    windowDurationSec: prev.windowDurationSec,
    nowMs,
  });

  const orderedNew = [...batch].sort((a, b) => b.seq - a.seq);
  const mergedRecent = [...orderedNew, ...prev.recentFrames].slice(0, RECENT_FRAMES_LIMIT);

  return {
    totalMgmtFrames: prev.totalMgmtFrames + batch.length,
    deauthCount: prev.deauthCount + deauthAdded,
    disassocCount: prev.disassocCount + disassocAdded,
    benignMgmtCount: prev.benignMgmtCount + benignAdded,
    broadcastDeauthCount: prev.broadcastDeauthCount + broadcastAdded,
    targetedDeauthCount: prev.targetedDeauthCount + targetedAdded,
    peakDeauthPerSec: Math.max(prev.peakDeauthPerSec, assessment.ratePerSec),
    thresholdPerSec,
    windowDurationSec: prev.windowDurationSec,
    nextSeq: prev.nextSeq + batch.length,
    windowTimestampsMs: newTimestamps,
    bssidTallies: nextTallies,
    recentFrames: mergedRecent,
    lastUpdatedIso:
      batch.length > 0 ? new Date(nowMs).toISOString() : prev.lastUpdatedIso,
    assessment,
  };
}

export function injectManualDeauthBurst(
  prev: DeauthDetectorState,
  nowMs: number,
  options?: { count?: number; channel?: 6 | 149; targetMode?: 'broadcast' | 'client' }
): DeauthDetectorState {
  const count = Math.max(4, Math.min(40, options?.count ?? 12));
  const ap = options?.channel === 149 ? SIM_APS[0] : SIM_APS[1];
  const targetMode = options?.targetMode ?? 'broadcast';
  const batch: Simulated80211Frame[] = [];

  for (let i = 0; i < count; i += 1) {
    const subtype: MgmtFrameSubtype = i % 4 === 3 ? 'disassoc' : 'deauth';
    const isBroadcast = targetMode === 'broadcast' ? i % 4 !== 1 : false;
    batch.push(
      makeFrame({
        seq: prev.nextSeq + i,
        timestampMs: nowMs - i * 25,
        subtype,
        ap,
        targetMac: isBroadcast ? BROADCAST_MAC : SIM_CLIENT_MACS[i % SIM_CLIENT_MACS.length],
        reasonCode: subtype === 'disassoc' ? 4 : 7,
        rssiJitter: -2 + (i % 5),
      })
    );
  }

  return ingestSimulatedFrameBatch(prev, batch, nowMs);
}

export function updateDeauthThreshold(
  prev: DeauthDetectorState,
  nextThresholdPerSec: number,
  nowMs: number
): DeauthDetectorState {
  const safeThreshold = Math.max(1, Math.min(50, Math.round(nextThresholdPerSec)));
  const assessment = evaluateInterferenceAssessment({
    windowTimestampsMs: prev.windowTimestampsMs,
    bssidTallies: prev.bssidTallies,
    thresholdPerSec: safeThreshold,
    windowDurationSec: prev.windowDurationSec,
    nowMs,
  });

  return {
    ...prev,
    thresholdPerSec: safeThreshold,
    assessment,
  };
}

export function buildDeauthIncidentCaptureRecord(
  state: DeauthDetectorState,
  now = new Date()
): CaptureRecord {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const slugStamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  const topFrames = state.recentFrames
    .filter((f) => f.subtype === 'deauth' || f.subtype === 'disassoc')
    .slice(0, 6);

  const frameLines =
    topFrames.length > 0
      ? topFrames.map(
          (f) =>
            `[SIM] #${f.seq} ${f.frameTypeLabel} | Src=${f.bssid} -> Dst=${f.targetMac} | Ch ${f.channel} (${f.band}) | ${f.rssiDbm} dBm | ${f.reasonLabel}`
        )
      : ['[SIM] No deauthentication or disassociation frames logged in this snapshot.'];

  const bodyText = [
    `# PlatyPi Simulated 802.11 Deauthentication Incident Snapshot`,
    `Mode: Simulated Training Stream (Zero Hardware Transmission)`,
    `Severity: ${state.assessment.level.toUpperCase()} · ${state.assessment.headline}`,
    `Total Mgmt Frames: ${state.totalMgmtFrames} | Deauth (0x0C): ${state.deauthCount} | Disassoc (0x0A): ${state.disassocCount}`,
    `Peak Rate: ${state.peakDeauthPerSec.toFixed(1)}/s | Broadcast: ${state.broadcastDeauthCount} | Targeted: ${state.targetedDeauthCount}`,
    `--- Recent Frames ---`,
    ...frameLines,
  ].join('\n');

  return {
    id: `sim-deauth-cap-${now.getTime()}`,
    filename: `sim_deauth_detector_${slugStamp}.json`,
    folder: '/captures/wifi-deauth-sim',
    protocol: 'Wi-Fi',
    summary: `[Simulated] ${state.assessment.headline} (${state.deauthCount} deauth / ${state.disassocCount} disassoc)`,
    timestamp: stamp,
    sizeBytes: bodyText.length,
    frequency: state.assessment.affectedChannel
      ? `Ch ${state.assessment.affectedChannel}`
      : '2.4 / 5 GHz',
    sourceLabel: 'Simulated 802.11 Deauth Detector',
    framePreview: bodyText,
    wiresharkFilter: 'wlan.fc.type_subtype == 0x0c || wlan.fc.type_subtype == 0x0a',
    educationalNotes:
      'Simulated training drill capture. On production WLANs, enforce 802.11w Protected Management Frames (WPA3-SAE PMF) to defend against spoofed 0x0C/0x0A disconnects.',
  };
}
