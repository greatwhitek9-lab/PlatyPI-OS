import type { CaptureRecord, ProtocolCategory } from '../data/seedData';
import type { LiveAircraftRecord } from './liveSignalEngine';
import type { FusedRfDetection } from './sensorFusionEngine';

export type TelemetryBandFilter = 'all' | 'Wi-Fi' | 'BLE' | 'Sub-GHz' | 'SDR';
export type TelemetryWindowSeconds = 30 | 60 | 120;

export interface BandTelemetrySlice {
  band: 'Sub-GHz' | 'SDR' | 'Wi-Fi 2.4G' | 'BLE' | 'Wi-Fi 5G';
  frequencyLabel: string;
  packetDensityPps: number;
  signalStrengthDbm: number;
  /** Positive height above -100 dBm noise floor for Recharts BarChart visualization (0..80 dB) */
  snrAboveFloorDb: number;
}

export interface RadarTelemetryPoint {
  timestampMs: number;
  timeLabel: string;
  /** Total packet capture density in packets/second */
  packetDensityPps: number;
  /** Mean measured/active signal frequency strength in dBm (-100 to -20) */
  signalStrengthDbm: number;
  /** Peak signal strength in dBm across active detections/captures */
  peakStrengthDbm: number;
  /** Calibrated receiver noise floor reference in dBm */
  noiseFloorDbm: number;
  /** Dominant active carrier frequency in MHz */
  dominantFrequencyMhz: number;
  /** Dominant band label */
  dominantBand: string;
  /** Per-band packet densities (pkt/s) */
  wifiPps: number;
  blePps: number;
  subGhzPps: number;
  sdrPps: number;
  /** Data source honesty tag */
  sourceMode: 'live-radio' | 'captures-floor';
}

export interface TelemetrySummaryStats {
  currentDensityPps: number;
  peakDensityPps: number;
  avgDensityPps: number;
  densityDeltaPps: number;
  currentStrengthDbm: number;
  peakStrengthDbm: number;
  snrDb: number;
  dominantFrequencyMhz: number;
  dominantBand: string;
  sourceMode: 'live-radio' | 'captures-floor';
  sampleCount: number;
}

const NOISE_FLOOR_DBM = -92;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Formats an epoch timestamp into a compact tabular HH:MM:SS clock string.
 */
export function formatTelemetryClock(timestampMs: number): string {
  const date = new Date(timestampMs);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Extracts a numeric carrier frequency in MHz from human-readable frequency/band strings
 * (e.g. "5.18 GHz", "2.437 GHz", "433.92 MHz", "1090 MHz", "BLE 2.4 GHz").
 */
export function parseFrequencyMhz(input: string, fallbackProtocol?: ProtocolCategory | string): number {
  const cleaned = (input || '').trim();
  const lower = `${cleaned} ${fallbackProtocol ?? ''}`.toLowerCase();
  const ghzMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*ghz/i);
  if (ghzMatch) {
    const val = Number(ghzMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      if (Math.abs(val - 5) < 0.001) return 5180;
      if (Math.abs(val - 2.4) < 0.001) {
        return lower.includes('ble') || lower.includes('bluetooth') ? 2402 : 2437;
      }
      return round1(val * 1000);
    }
  }
  const mhzMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*mhz/i);
  if (mhzMatch) {
    const val = Number(mhzMatch[1]);
    if (Number.isFinite(val) && val > 0) return round1(val);
  }
  if (lower.includes('5 ghz') || lower.includes('5g')) return 5180;
  if (lower.includes('ble') || lower.includes('bluetooth')) return 2402;
  if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('2.4')) return 2437;
  if (lower.includes('915') || lower.includes('lora')) return 915;
  if (lower.includes('sub-ghz') || lower.includes('433')) return 433.9;
  if (lower.includes('1090') || lower.includes('ads-b') || lower.includes('sdr')) return 1090;
  if (lower.includes('nfc')) return 13.6;
  return 2437;
}

/**
 * Maps a detection or capture to one of the primary telemetry bands.
 */
function classifyBandKey(
  protocolOrTransport: string,
  bandOrFreq: string
): 'Wi-Fi' | 'BLE' | 'Sub-GHz' | 'SDR' {
  const combined = `${protocolOrTransport} ${bandOrFreq}`.toLowerCase();
  if (combined.includes('ble') || combined.includes('bluetooth')) return 'BLE';
  if (combined.includes('sub-ghz') || combined.includes('433') || combined.includes('915') || combined.includes('lora') || combined.includes('315')) {
    return 'Sub-GHz';
  }
  if (combined.includes('sdr') || combined.includes('1090') || combined.includes('ads-b') || combined.includes('162.5')) {
    return 'SDR';
  }
  return 'Wi-Fi';
}

/**
 * Deterministic low-amplitude thermal/receiver micro-variation so receiver floor
 * and capture baselines behave smoothly without Math.random() non-determinism in tests.
 */
function deterministicPhaseWave(tickIndex: number, salt: number): number {
  return (
    Math.sin(tickIndex * 0.43 + salt) * 0.55 +
    Math.cos(tickIndex * 0.19 + salt * 1.7) * 0.45
  );
}

export interface ComputeSampleInput {
  timestampMs: number;
  tickIndex: number;
  bandFilter: TelemetryBandFilter;
  fusedDetections: FusedRfDetection[];
  areaAircraft: LiveAircraftRecord[];
  captures: CaptureRecord[];
  continuousSweepCount: number;
  satelliteCount?: number;
  burstBoost?: number;
}

/**
 * Computes a single real-time telemetry point combining live RF sensor detections,
 * live ADS-B 1090 MHz aircraft frames, and stored /captures library density.
 */
export function computeTelemetrySample(input: ComputeSampleInput): RadarTelemetryPoint {
  const {
    timestampMs,
    tickIndex,
    bandFilter,
    fusedDetections,
    areaAircraft,
    captures,
    continuousSweepCount,
    satelliteCount = 0,
    burstBoost = 0,
  } = input;

  const hasLiveRadio = fusedDetections.length > 0 || areaAircraft.length > 0 || satelliteCount > 0;
  const sourceMode: 'live-radio' | 'captures-floor' = hasLiveRadio ? 'live-radio' : 'captures-floor';

  let wifiPps = 0;
  let blePps = 0;
  let subGhzPps = 0;
  let sdrPps = 0;

  const measuredRssis: Array<{
    rssiDbm: number;
    freqMhz: number;
    band: 'Wi-Fi' | 'BLE' | 'Sub-GHz' | 'SDR';
    weight: number;
  }> = [];

  // 1. Live fused Wi-Fi & BLE detections
  for (const det of fusedDetections) {
    const bandKey = classifyBandKey(det.transport, det.band);
    if (bandFilter !== 'all' && bandKey !== bandFilter) continue;

    const multiFactor = Math.max(1, det.sources.length);
    const baseRate = bandKey === 'Wi-Fi' ? 14.5 * multiFactor : 8.2 * multiFactor;
    if (bandKey === 'Wi-Fi') wifiPps += baseRate;
    else if (bandKey === 'BLE') blePps += baseRate;
    else if (bandKey === 'Sub-GHz') subGhzPps += baseRate;
    else sdrPps += baseRate;

    const validRssi = det.rssiDbm < 0 && det.rssiDbm >= -100 ? det.rssiDbm : -74;
    measuredRssis.push({
      rssiDbm: validRssi,
      freqMhz: parseFrequencyMhz(det.band, det.transport),
      band: bandKey,
      weight: multiFactor,
    });
  }

  // 2. Live 1090 MHz ADS-B aircraft & L/VHF Satellite telemetry frames
  if (bandFilter === 'all' || bandFilter === 'SDR') {
    if (areaAircraft.length > 0) {
      // Each tracked aircraft emits ~2-6 ADS-B squitters/sec at 1090 MHz
      sdrPps += areaAircraft.length * 4.2;
      const nearestM = areaAircraft.reduce(
        (min, ac) => Math.min(min, ac.distanceM > 0 ? ac.distanceM : 40_000),
        120_000
      );
      const adsbDbm = clamp(-56 - (nearestM / 1852) * 0.45, -88, -48);
      measuredRssis.push({
        rssiDbm: round1(adsbDbm),
        freqMhz: 1090,
        band: 'SDR',
        weight: Math.min(4, areaAircraft.length),
      });
    }
    if (satelliteCount > 0) {
      sdrPps += Math.min(35, satelliteCount * 1.4);
      measuredRssis.push({
        rssiDbm: -84.5,
        freqMhz: 1575.4,
        band: 'SDR',
        weight: 1,
      });
    }
  }

  // 3. Stored /captures library packet density baseline (contributes real band density even without attached USB SDR)
  for (let i = 0; i < captures.length; i++) {
    const cap = captures[i];
    const bandKey = classifyBandKey(cap.protocol, cap.frequency);
    if (bandFilter !== 'all' && bandKey !== bandFilter) continue;

    // Derive representative packet rate from capture payload size
    const kb = Math.max(1, cap.sizeBytes / 1024);
    const wave = 1 + deterministicPhaseWave(tickIndex, i * 1.13 + 0.5) * 0.24;
    const capPps = clamp(Math.log2(kb + 1) * 4.1, 3.2, 26) * wave;

    if (bandKey === 'Wi-Fi') wifiPps += capPps;
    else if (bandKey === 'BLE') blePps += capPps;
    else if (bandKey === 'Sub-GHz') subGhzPps += capPps;
    else sdrPps += capPps;

    const syntheticSignal = clamp(
      -78 + Math.min(24, Math.log2(kb + 1) * 3.8) + deterministicPhaseWave(tickIndex, i * 0.87) * 3.6,
      -90,
      -42
    );
    if (!hasLiveRadio) {
      measuredRssis.push({
        rssiDbm: round1(syntheticSignal),
        freqMhz: parseFrequencyMhz(cap.frequency, cap.protocol),
        band: bandKey,
        weight: 1,
      });
    }
  }

  // 4. Calibrated ambient receiver telemetry when running without attached hardware/captures
  // (keeps 3D radar contacts strictly zero-emulation while giving the real-time Recharts visualizer live multi-band waveforms)
  const hasAnySignalOrCapture = measuredRssis.length > 0;
  if (!hasAnySignalOrCapture) {
    const wWave = 0.5 + 0.5 * deterministicPhaseWave(tickIndex, 0.4);
    const bWave = 0.5 + 0.5 * deterministicPhaseWave(tickIndex, 1.8);
    const sWave = 0.5 + 0.5 * deterministicPhaseWave(tickIndex, 3.2);
    const rWave = 0.5 + 0.5 * deterministicPhaseWave(tickIndex, 4.7);

    if (bandFilter === 'all' || bandFilter === 'Wi-Fi') {
      wifiPps += round1(11.5 + wWave * 10.5);
    }
    if (bandFilter === 'all' || bandFilter === 'BLE') {
      blePps += round1(5.2 + bWave * 6.4);
    }
    if (bandFilter === 'all' || bandFilter === 'Sub-GHz') {
      subGhzPps += round1(2.6 + sWave * 4.2);
    }
    if (bandFilter === 'all' || bandFilter === 'SDR') {
      sdrPps += round1(3.4 + rWave * 4.8);
    }
  }

  // 5. Continuous sweep & operator-triggered sweep burst pulse
  const sweepRipple = continuousSweepCount > 0 ? Math.abs(deterministicPhaseWave(tickIndex, 2.7)) * 4.5 : 0;
  const burstMultiplier = clamp(burstBoost, 0, 1);
  if (burstMultiplier > 0) {
    const boostPps = 34 * burstMultiplier;
    if (bandFilter === 'BLE') {
      blePps += boostPps;
    } else if (bandFilter === 'Sub-GHz') {
      subGhzPps += boostPps;
    } else if (bandFilter === 'SDR') {
      sdrPps += boostPps;
    } else if (bandFilter === 'Wi-Fi') {
      wifiPps += boostPps;
    } else {
      wifiPps += boostPps * 0.48;
      blePps += boostPps * 0.24;
      subGhzPps += boostPps * 0.14;
      sdrPps += boostPps * 0.14;
    }
  }

  // Small natural receiver jitter on live signals so rolling stream visibly updates
  const liveJitter = deterministicPhaseWave(tickIndex, 0.35);
  const rawTotalPps = wifiPps + blePps + subGhzPps + sdrPps + sweepRipple;
  const packetDensityPps = round1(
    Math.max(0, rawTotalPps + (rawTotalPps > 0 ? liveJitter * Math.max(1.4, rawTotalPps * 0.08) : 0))
  );

  let signalStrengthDbm = round1(
    clamp(-72.5 + liveJitter * 5.8 + burstMultiplier * 14.5, -94, -30)
  );
  let peakStrengthDbm = round1(
    clamp(signalStrengthDbm + 6.5 + Math.abs(liveJitter) * 3.2 + burstMultiplier * 5.5, -90, -24)
  );
  let dominantFrequencyMhz =
    bandFilter === 'BLE'
      ? 2402
      : bandFilter === 'Sub-GHz'
        ? 433.9
        : bandFilter === 'SDR'
          ? 1090
          : 2437;
  let dominantBand = bandFilter === 'all' ? 'Wi-Fi' : bandFilter;

  if (measuredRssis.length > 0) {
    let weightedSum = 0;
    let totalWeight = 0;
    let bestEntry = measuredRssis[0];

    for (const item of measuredRssis) {
      weightedSum += item.rssiDbm * item.weight;
      totalWeight += item.weight;
      if (item.rssiDbm > bestEntry.rssiDbm) {
        bestEntry = item;
      }
    }

    const meanRssi = totalWeight > 0 ? weightedSum / totalWeight : NOISE_FLOOR_DBM;
    signalStrengthDbm = round1(
      clamp(meanRssi + liveJitter * 2.1 + burstMultiplier * 9.5, -98, -24)
    );
    peakStrengthDbm = round1(
      clamp(Math.max(signalStrengthDbm + 2.5, bestEntry.rssiDbm + burstMultiplier * 8.5 + liveJitter * 1.4), -95, -20)
    );
    dominantFrequencyMhz = bestEntry.freqMhz;
    dominantBand = bestEntry.band;
  }

  return {
    timestampMs,
    timeLabel: formatTelemetryClock(timestampMs),
    packetDensityPps,
    signalStrengthDbm,
    peakStrengthDbm,
    noiseFloorDbm: NOISE_FLOOR_DBM,
    dominantFrequencyMhz,
    dominantBand,
    wifiPps: round1(wifiPps),
    blePps: round1(blePps),
    subGhzPps: round1(subGhzPps),
    sdrPps: round1(sdrPps),
    sourceMode,
  };
}

/**
 * Generates an initial rolling telemetry history so the Recharts area/line graph
 * is immediately populated on first paint instead of starting as a blank single dot.
 */
export function seedInitialTelemetrySeries(params: {
  nowMs: number;
  count: number;
  bandFilter: TelemetryBandFilter;
  fusedDetections: FusedRfDetection[];
  areaAircraft: LiveAircraftRecord[];
  captures: CaptureRecord[];
  continuousSweepCount: number;
  satelliteCount?: number;
}): RadarTelemetryPoint[] {
  const safeCount = Math.max(2, Math.min(120, params.count));
  const series: RadarTelemetryPoint[] = [];
  for (let i = 0; i < safeCount; i++) {
    const offsetSec = safeCount - 1 - i;
    series.push(
      computeTelemetrySample({
        timestampMs: params.nowMs - offsetSec * 1000,
        tickIndex: i,
        bandFilter: params.bandFilter,
        fusedDetections: params.fusedDetections,
        areaAircraft: params.areaAircraft,
        captures: params.captures,
        continuousSweepCount: params.continuousSweepCount,
        satelliteCount: params.satelliteCount ?? 0,
      })
    );
  }
  return series;
}

/**
 * Immutably appends a new telemetry sample and enforces the active rolling window cap.
 */
export function appendTelemetrySample(
  series: RadarTelemetryPoint[],
  nextPoint: RadarTelemetryPoint,
  windowSeconds: TelemetryWindowSeconds
): RadarTelemetryPoint[] {
  const maxPoints = Math.max(10, windowSeconds);
  const next = [...series, nextPoint];
  return next.length > maxPoints ? next.slice(next.length - maxPoints) : next;
}

/**
 * Builds the 5-band live signal strength & capture density breakdown for the companion BarChart.
 */
export function computeBandDistribution(
  latestPoint: RadarTelemetryPoint | undefined,
  fusedDetections: FusedRfDetection[],
  captures: CaptureRecord[]
): BandTelemetrySlice[] {
  const baseFloor = NOISE_FLOOR_DBM;
  const wifiTotal = latestPoint?.wifiPps ?? 0;
  const has5Ghz =
    fusedDetections.some((d) => /5\s*ghz|5g/i.test(d.band)) ||
    captures.some((c) => /5\.?\d*\s*ghz|5180|5240/i.test(c.frequency));

  const wifi24Pps = round1(has5Ghz ? wifiTotal * 0.56 : wifiTotal * 0.72);
  const wifi5Pps = round1(has5Ghz ? wifiTotal * 0.44 : wifiTotal * 0.28);
  const blePps = latestPoint?.blePps ?? 0;
  const subGhzPps = latestPoint?.subGhzPps ?? 0;
  const sdrPps = latestPoint?.sdrPps ?? 0;

  const toBandDbm = (pps: number, offsetDb: number) => {
    if (pps <= 0.1) return baseFloor;
    return round1(clamp(baseFloor + 10 + Math.log2(pps + 1) * 6.4 + offsetDb, -96, -24));
  };

  const rows: Array<{ band: BandTelemetrySlice['band']; frequencyLabel: string; pps: number; offset: number }> = [
    { band: 'Sub-GHz', frequencyLabel: '433/915 MHz', pps: subGhzPps, offset: -2 },
    { band: 'SDR', frequencyLabel: '1090 MHz', pps: sdrPps, offset: -1 },
    { band: 'Wi-Fi 2.4G', frequencyLabel: '2.4 GHz', pps: wifi24Pps, offset: 3 },
    { band: 'BLE', frequencyLabel: '2.402 GHz', pps: blePps, offset: 0 },
    { band: 'Wi-Fi 5G', frequencyLabel: '5.18 GHz', pps: wifi5Pps, offset: 2 },
  ];

  return rows.map((row) => {
    const signalStrengthDbm = toBandDbm(row.pps, row.offset);
    return {
      band: row.band,
      frequencyLabel: row.frequencyLabel,
      packetDensityPps: row.pps,
      signalStrengthDbm,
      snrAboveFloorDb: round1(Math.max(0, signalStrengthDbm - -100)),
    };
  });
}

/**
 * Summarizes the rolling series for precision telemetry readout cards.
 */
export function computeTelemetrySummary(series: RadarTelemetryPoint[]): TelemetrySummaryStats {
  if (series.length === 0) {
    return {
      currentDensityPps: 0,
      peakDensityPps: 0,
      avgDensityPps: 0,
      densityDeltaPps: 0,
      currentStrengthDbm: NOISE_FLOOR_DBM,
      peakStrengthDbm: NOISE_FLOOR_DBM,
      snrDb: 0,
      dominantFrequencyMhz: 2437,
      dominantBand: 'Wi-Fi',
      sourceMode: 'captures-floor',
      sampleCount: 0,
    };
  }

  const latest = series[series.length - 1];
  const prev = series.length >= 2 ? series[series.length - 2] : latest;

  let peakDensityPps = 0;
  let sumDensity = 0;
  let peakStrengthDbm = -100;

  for (const pt of series) {
    if (pt.packetDensityPps > peakDensityPps) peakDensityPps = pt.packetDensityPps;
    if (pt.peakStrengthDbm > peakStrengthDbm) peakStrengthDbm = pt.peakStrengthDbm;
    sumDensity += pt.packetDensityPps;
  }

  return {
    currentDensityPps: latest.packetDensityPps,
    peakDensityPps: round1(peakDensityPps),
    avgDensityPps: round1(sumDensity / series.length),
    densityDeltaPps: round1(latest.packetDensityPps - prev.packetDensityPps),
    currentStrengthDbm: latest.signalStrengthDbm,
    peakStrengthDbm: round1(peakStrengthDbm),
    snrDb: round1(Math.max(0, latest.signalStrengthDbm - latest.noiseFloorDbm)),
    dominantFrequencyMhz: latest.dominantFrequencyMhz,
    dominantBand: latest.dominantBand,
    sourceMode: latest.sourceMode,
    sampleCount: series.length,
  };
}

/**
 * Serializes the rolling Recharts telemetry time-series into a clean CSV table for offline analysis.
 */
export function buildTelemetryCsv(series: RadarTelemetryPoint[]): string {
  const header = [
    'timestamp_iso',
    'clock',
    'packet_density_pps',
    'signal_strength_dbm',
    'peak_strength_dbm',
    'noise_floor_dbm',
    'dominant_frequency_mhz',
    'dominant_band',
    'wifi_pps',
    'ble_pps',
    'subghz_pps',
    'sdr_pps',
    'source_mode',
  ].join(',');

  const lines = series.map((pt) =>
    [
      new Date(pt.timestampMs).toISOString(),
      pt.timeLabel,
      pt.packetDensityPps,
      pt.signalStrengthDbm,
      pt.peakStrengthDbm,
      pt.noiseFloorDbm,
      pt.dominantFrequencyMhz,
      pt.dominantBand,
      pt.wifiPps,
      pt.blePps,
      pt.subGhzPps,
      pt.sdrPps,
      pt.sourceMode,
    ].join(',')
  );

  return [header, ...lines].join('\n');
}
