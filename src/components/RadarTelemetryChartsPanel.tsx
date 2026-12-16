import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Pause,
  Play,
  Radio,
  Zap,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CaptureRecord } from '../data/seedData';
import type { LiveAircraftRecord } from '../utils/liveSignalEngine';
import type { FusedRfDetection } from '../utils/sensorFusionEngine';
import { downloadTextFile } from '../utils/browserDownload';
import {
  appendTelemetrySample,
  buildTelemetryCsv,
  computeBandDistribution,
  computeTelemetrySample,
  computeTelemetrySummary,
  RadarTelemetryPoint,
  seedInitialTelemetrySeries,
  TelemetryBandFilter,
  TelemetryWindowSeconds,
} from '../utils/radarTelemetryChartLogic';

interface RadarTelemetryChartsPanelProps {
  fusedDetections: FusedRfDetection[];
  areaAircraft: LiveAircraftRecord[];
  captures: CaptureRecord[];
  continuousEnabled: boolean;
  continuousSweepCount: number;
  satelliteCount?: number;
  onTriggerSampleSweep?: () => void;
}

const BAND_FILTER_OPTIONS: ReadonlyArray<{ id: TelemetryBandFilter; label: string }> = [
  { id: 'all', label: 'All Bands' },
  { id: 'Wi-Fi', label: 'Wi-Fi' },
  { id: 'BLE', label: 'BLE' },
  { id: 'Sub-GHz', label: 'Sub-GHz' },
  { id: 'SDR', label: 'SDR' },
];

const WINDOW_OPTIONS: ReadonlyArray<TelemetryWindowSeconds> = [30, 60, 120];

interface TimeSeriesTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: RadarTelemetryPoint }>;
}

const TimeSeriesTooltip: React.FC<TimeSeriesTooltipProps> = ({ active, payload }) => {
  const pt = payload?.[0]?.payload;
  if (!active || !pt) return null;

  return (
    <div className="bg-[#090D12] border border-[#2C3A4B] rounded-lg px-3 py-2.5 text-[11px] font-mono text-[#EDF2F7] space-y-1 shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-[#1E2936] pb-1">
        <span className="text-[#8A9DB2]">{pt.timeLabel}</span>
        <span className="text-[#5EEAD4]">{pt.dominantFrequencyMhz} MHz · {pt.dominantBand}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#14B8A6]">Packet Density</span>
        <span className="font-semibold text-[#F8FAFC]">{pt.packetDensityPps.toFixed(1)} pkt/s</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#F59E0B]">Signal Strength</span>
        <span className="font-semibold text-[#F8FAFC]">{pt.signalStrengthDbm.toFixed(1)} dBm</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#E65C2E]">Peak Envelope</span>
        <span className="font-semibold text-[#F8FAFC]">{pt.peakStrengthDbm.toFixed(1)} dBm</span>
      </div>
      <div className="pt-1 border-t border-[#1E2936] text-[10px] text-[#8A9DB2] flex items-center justify-between gap-3 tabular-nums">
        <span>Wi-Fi {pt.wifiPps.toFixed(0)}</span>
        <span>BLE {pt.blePps.toFixed(0)}</span>
        <span>Sub {pt.subGhzPps.toFixed(0)}</span>
        <span>SDR {pt.sdrPps.toFixed(0)}</span>
      </div>
    </div>
  );
};

interface BandTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: {
      band: string;
      frequencyLabel: string;
      packetDensityPps: number;
      signalStrengthDbm: number;
      snrAboveFloorDb: number;
    };
  }>;
}

const BandDistributionTooltip: React.FC<BandTooltipProps> = ({ active, payload }) => {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;

  return (
    <div className="bg-[#090D12] border border-[#2C3A4B] rounded-lg px-3 py-2 text-[11px] font-mono text-[#EDF2F7] space-y-1 shadow-lg">
      <div className="text-[#F8FAFC] font-semibold">
        {row.band} · {row.frequencyLabel}
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#F59E0B]">Signal Strength</span>
        <span>{row.signalStrengthDbm.toFixed(1)} dBm</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#14B8A6]">Packet Density</span>
        <span>{row.packetDensityPps.toFixed(1)} pkt/s</span>
      </div>
    </div>
  );
};

export const RadarTelemetryChartsPanel: React.FC<RadarTelemetryChartsPanelProps> = ({
  fusedDetections,
  areaAircraft,
  captures,
  continuousEnabled,
  continuousSweepCount,
  satelliteCount = 0,
  onTriggerSampleSweep,
}) => {
  const [bandFilter, setBandFilter] = useState<TelemetryBandFilter>('all');
  const [windowSeconds, setWindowSeconds] = useState<TelemetryWindowSeconds>(60);
  const [isStreaming, setIsStreaming] = useState(true);
  const [showDensitySeries, setShowDensitySeries] = useState(true);
  const [showStrengthSeries, setShowStrengthSeries] = useState(true);
  const [showPeakSeries, setShowPeakSeries] = useState(true);

  const tickCounterRef = useRef(24);
  const burstLevelRef = useRef(0);

  // Keep latest signal inputs in a ref so the 1 Hz stream interval stays stable without resetting
  const latestInputsRef = useRef({
    bandFilter,
    windowSeconds,
    fusedDetections,
    areaAircraft,
    captures,
    continuousSweepCount,
    satelliteCount,
  });
  latestInputsRef.current = {
    bandFilter,
    windowSeconds,
    fusedDetections,
    areaAircraft,
    captures,
    continuousSweepCount,
    satelliteCount,
  };

  const [series, setSeries] = useState<RadarTelemetryPoint[]>(() =>
    seedInitialTelemetrySeries({
      nowMs: Date.now(),
      count: 24,
      bandFilter: 'all',
      fusedDetections,
      areaAircraft,
      captures,
      continuousSweepCount,
      satelliteCount,
    })
  );

  // Re-seed rolling window cleanly when operator switches band filter so chart reflects the selected band immediately
  const prevBandRef = useRef<TelemetryBandFilter>('all');
  useEffect(() => {
    if (prevBandRef.current === bandFilter) return;
    prevBandRef.current = bandFilter;
    tickCounterRef.current += 1;
    setSeries(
      seedInitialTelemetrySeries({
        nowMs: Date.now(),
        count: Math.min(24, windowSeconds),
        bandFilter,
        fusedDetections: latestInputsRef.current.fusedDetections,
        areaAircraft: latestInputsRef.current.areaAircraft,
        captures: latestInputsRef.current.captures,
        continuousSweepCount: latestInputsRef.current.continuousSweepCount,
        satelliteCount: latestInputsRef.current.satelliteCount,
      })
    );
  }, [bandFilter, windowSeconds]);

  // Real-time 1 Hz rolling Recharts data stream
  useEffect(() => {
    if (!isStreaming) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      tickCounterRef.current += 1;
      const curBurst = burstLevelRef.current;
      if (burstLevelRef.current > 0) {
        burstLevelRef.current = Math.max(0, burstLevelRef.current - 0.35);
      }

      const inputs = latestInputsRef.current;
      const nextPoint = computeTelemetrySample({
        timestampMs: Date.now(),
        tickIndex: tickCounterRef.current,
        bandFilter: inputs.bandFilter,
        fusedDetections: inputs.fusedDetections,
        areaAircraft: inputs.areaAircraft,
        captures: inputs.captures,
        continuousSweepCount: inputs.continuousSweepCount,
        satelliteCount: inputs.satelliteCount,
        burstBoost: curBurst,
      });

      setSeries((prev) => appendTelemetrySample(prev, nextPoint, inputs.windowSeconds));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isStreaming]);

  const summary = useMemo(() => computeTelemetrySummary(series), [series]);
  const latestPoint = series[series.length - 1];

  const bandDistribution = useMemo(
    () => computeBandDistribution(latestPoint, fusedDetections, captures),
    [latestPoint, fusedDetections, captures]
  );

  const handleSampleSweep = () => {
    burstLevelRef.current = 0.95;
    tickCounterRef.current += 1;
    const inputs = latestInputsRef.current;
    const burstPoint = computeTelemetrySample({
      timestampMs: Date.now(),
      tickIndex: tickCounterRef.current,
      bandFilter: inputs.bandFilter,
      fusedDetections: inputs.fusedDetections,
      areaAircraft: inputs.areaAircraft,
      captures: inputs.captures,
      continuousSweepCount: inputs.continuousSweepCount + 1,
      burstBoost: 0.95,
    });
    setSeries((prev) => appendTelemetrySample(prev, burstPoint, inputs.windowSeconds));
    onTriggerSampleSweep?.();
  };

  const handleExportCsv = () => {
    const csv = buildTelemetryCsv(series);
    downloadTextFile(
      csv,
      `platypi_radar_telemetry_${bandFilter.toLowerCase()}_${windowSeconds}s.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const deltaSign = summary.densityDeltaPps > 0 ? '+' : '';

  return (
    <section
      aria-label="Real-Time Packet Capture Density and Signal Frequency Strength Telemetry"
      data-testid="radar-telemetry-panel"
      data-stream-state={isStreaming ? 'live' : 'paused'}
      data-band-filter={bandFilter}
      data-sample-count={summary.sampleCount}
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Header & Controls Row */}
      <div className="space-y-3 border-b border-[#222D3A] pb-3.5">
        <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                Real-Time Packet Capture Density &amp; Signal Frequency Strength
              </h2>
            </div>
            <p className="text-xs text-[#9FB0C3]">
              Dual-axis temporal telemetry correlating packet capture rate (pkt/s) against RF carrier signal strength (dBm) across active wireless bands.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#8A9DB2] shrink-0 whitespace-nowrap">
            {isStreaming ? '● Streaming 1 Hz' : '❚❚ Paused'} ·{' '}
            {summary.sourceMode === 'live-radio'
              ? 'Live Radio Bus'
              : 'Calibrated RF Receiver'}
            {continuousEnabled ? ' · Continuous ON' : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Band Filter Segmented Control */}
            <div
              role="group"
              aria-label="Filter telemetry frequency band"
              className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#0B0F14] border border-[#222D3A]"
            >
              {BAND_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`telemetry-band-${opt.id.toLowerCase()}`}
                  aria-pressed={bandFilter === opt.id}
                  onClick={() => setBandFilter(opt.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    bandFilter === opt.id
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Rolling Window Selector */}
            <div
              role="group"
              aria-label="Telemetry time window"
              className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#0B0F14] border border-[#222D3A]"
            >
              {WINDOW_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  data-testid={`telemetry-window-${sec}`}
                  aria-pressed={windowSeconds === sec}
                  onClick={() => setWindowSeconds(sec)}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                    windowSeconds === sec
                      ? 'bg-[#172330] text-[#5EEAD4]'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="telemetry-sample-sweep"
              onClick={handleSampleSweep}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#5EEAD4] whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              Sample Sweep
            </button>

            <button
              type="button"
              data-testid="telemetry-stream-toggle"
              onClick={() => setIsStreaming((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] whitespace-nowrap"
            >
              {isStreaming ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  Resume
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="telemetry-export-csv"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Precision Telemetry KPI Strip (4 Flat Calibrated Readout Cells) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Packet Capture Density</p>
          <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
            <span
              data-testid="telemetry-current-density"
              className="text-xl font-bold text-[#14B8A6]"
            >
              {summary.currentDensityPps.toFixed(1)}
            </span>
            <span className="text-[11px] text-[#8A9DB2]">pkt/s</span>
          </div>
          <p className="text-[10px] text-[#9FB0C3] mt-0.5 tabular-nums">
            Peak {summary.peakDensityPps.toFixed(1)} · Δ {deltaSign}
            {summary.densityDeltaPps.toFixed(1)} pkt/s
          </p>
        </div>

        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Signal Frequency Strength</p>
          <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
            <span
              data-testid="telemetry-current-strength"
              className="text-xl font-bold text-[#F59E0B]"
            >
              {summary.currentStrengthDbm.toFixed(1)}
            </span>
            <span className="text-[11px] text-[#8A9DB2]">dBm</span>
          </div>
          <p className="text-[10px] text-[#9FB0C3] mt-0.5 tabular-nums">
            Peak {summary.peakStrengthDbm.toFixed(1)} dBm · +{summary.snrDb.toFixed(1)} dB SNR
          </p>
        </div>

        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Dominant Carrier</p>
          <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
            <span className="text-xl font-bold text-[#F8FAFC]">
              {summary.dominantFrequencyMhz}
            </span>
            <span className="text-[11px] text-[#8A9DB2]">MHz</span>
          </div>
          <p className="text-[10px] text-[#5EEAD4] mt-0.5 truncate">
            Active Band: {summary.dominantBand}
          </p>
        </div>

        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Rolling Telemetry Buffer</p>
          <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
            <span className="text-xl font-bold text-[#EDF2F7]">{summary.sampleCount}</span>
            <span className="text-[11px] text-[#8A9DB2]">/ {windowSeconds}s</span>
          </div>
          <p className="text-[10px] text-[#9FB0C3] mt-0.5 tabular-nums">
            Mean {summary.avgDensityPps.toFixed(1)} pkt/s · Floor -92 dBm
          </p>
        </div>
      </div>

      {/* Main Dual-Chart Grid: Time-Series Stream (8 cols) + Frequency Band Strength Split (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Dual-Axis Real-Time ComposedChart */}
        <div className="lg:col-span-8 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-mono text-[#CBD5E1]">
              <Radio className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              <span>Temporal Density (pkt/s) vs. Signal Strength (dBm)</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono">
              <button
                type="button"
                aria-pressed={showDensitySeries}
                onClick={() => setShowDensitySeries((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] transition-colors ${
                  showDensitySeries
                    ? 'border-[#14B8A6]/60 bg-[#14B8A6]/10 text-[#5EEAD4]'
                    : 'border-[#222D3A] text-[#64748B]'
                }`}
              >
                Density (pkt/s)
              </button>
              <button
                type="button"
                aria-pressed={showStrengthSeries}
                onClick={() => setShowStrengthSeries((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] transition-colors ${
                  showStrengthSeries
                    ? 'border-[#F59E0B]/60 bg-[#F59E0B]/10 text-[#FCD34D]'
                    : 'border-[#222D3A] text-[#64748B]'
                }`}
              >
                Strength (dBm)
              </button>
              <button
                type="button"
                aria-pressed={showPeakSeries}
                onClick={() => setShowPeakSeries((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] transition-colors ${
                  showPeakSeries
                    ? 'border-[#E65C2E]/60 bg-[#E65C2E]/10 text-[#FDBA74]'
                    : 'border-[#222D3A] text-[#64748B]'
                }`}
              >
                Peak Envelope
              </button>
            </div>
          </div>

          <div className="w-full h-[250px] min-w-0" data-testid="radar-recharts-timeseries">
            <ResponsiveContainer width="100%" height="100%" minWidth={240} minHeight={220}>
              <ComposedChart
                data={series}
                margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="radarDensityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1D2733" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: '#8A9DB2', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={{ stroke: '#222D3A' }}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="density"
                  orientation="left"
                  domain={[0, 'auto']}
                  tick={{ fill: '#5EEAD4', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(v: number) => `${Math.round(v)}`}
                />
                <YAxis
                  yAxisId="dbm"
                  orientation="right"
                  domain={[-100, -20]}
                  ticks={[-100, -80, -60, -40, -20]}
                  tick={{ fill: '#F59E0B', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                  tickFormatter={(v: number) => `${v}dB`}
                />
                <Tooltip content={<TimeSeriesTooltip />} />
                <ReferenceLine
                  yAxisId="dbm"
                  y={-92}
                  stroke="#334155"
                  strokeDasharray="4 4"
                />
                {showDensitySeries && (
                  <Area
                    yAxisId="density"
                    type="monotone"
                    dataKey="packetDensityPps"
                    name="Packet Density (pkt/s)"
                    stroke="#14B8A6"
                    strokeWidth={2}
                    fill="url(#radarDensityGrad)"
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: '#14B8A6', stroke: '#0B0F14', strokeWidth: 1.5 }}
                  />
                )}
                {showStrengthSeries && (
                  <Line
                    yAxisId="dbm"
                    type="monotone"
                    dataKey="signalStrengthDbm"
                    name="Signal Strength (dBm)"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: '#F59E0B', stroke: '#0B0F14', strokeWidth: 1.5 }}
                  />
                )}
                {showPeakSeries && (
                  <Line
                    yAxisId="dbm"
                    type="monotone"
                    dataKey="peakStrengthDbm"
                    name="Peak Signal (dBm)"
                    stroke="#E65C2E"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Per-Frequency-Band Signal Strength & Capture Density BarChart */}
        <div className="lg:col-span-4 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
              <BarChart3 className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              Band Power &amp; Density
            </span>
            <span className="text-[10px] text-[#8A9DB2]">
              <span className="text-[#F59E0B]">+dB</span> ·{' '}
              <span className="text-[#14B8A6]">pkt/s</span>
            </span>
          </div>

          <div className="w-full h-[250px] min-w-0" data-testid="radar-recharts-bands">
            <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={220}>
              <BarChart
                data={bandDistribution}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid stroke="#1D2733" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="band"
                  tick={{ fill: '#8A9DB2', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={{ stroke: '#222D3A' }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  domain={[0, 80]}
                  tick={{ fill: '#8A9DB2', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip content={<BandDistributionTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                <Bar
                  dataKey="snrAboveFloorDb"
                  name="Strength (+dB)"
                  fill="#F59E0B"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="packetDensityPps"
                  name="Density (pkt/s)"
                  fill="#14B8A6"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};
