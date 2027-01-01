import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FolderPlus,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { CaptureRecord } from '../data/seedData';
import {
  buildDeauthIncidentCaptureRecord,
  createInitialDeauthState,
  DEAUTH_SIMULATION_PROFILES,
  DeauthDetectorState,
  DeauthSimulationProfileId,
  generateSimulatedMgmtBatch,
  ingestSimulatedFrameBatch,
  injectManualDeauthBurst,
  updateDeauthThreshold,
} from '../utils/deauthDetectorLogic';
import { downloadTextFile } from '../utils/browserDownload';
import {
  playSoundCue,
  shouldEmitRadarWarningPulse,
} from '../utils/soundEffectsEngine';
import { openDeauthMonitorWindow } from '../utils/deauthRealtimeEngine';

interface WifiDeauthDetectorPanelProps {
  onCaptureCollected?: (capture: CaptureRecord, rewardKey: string) => number;
}

const SHORT_REASON_LABELS: Record<number, string> = {
  1: 'R1 · Unspecified',
  2: 'R2 · Auth invalid',
  4: 'R4 · Inactivity',
  6: 'R6 · Class 2 frame',
  7: 'R7 · Class 3 STA',
  8: 'R8 · Leaving BSS',
};

function formatCompactSubtype(subtype: string): string {
  if (subtype === 'deauth') return 'Deauth (0x0C)';
  if (subtype === 'disassoc') return 'Disassoc (0x0A)';
  if (subtype === 'beacon') return 'Beacon (0x08)';
  return 'Probe (0x04)';
}

export const WifiDeauthDetectorPanel: React.FC<WifiDeauthDetectorPanelProps> = ({
  onCaptureCollected,
}) => {
  const [profileId, setProfileId] = useState<DeauthSimulationProfileId>('burst');
  const [isRunning, setIsRunning] = useState(false);
  const [frameFilter, setFrameFilter] = useState<'all' | 'alerts-only'>('all');
  const [detectorState, setDetectorState] = useState<DeauthDetectorState>(() =>
    createInitialDeauthState(4, 10)
  );
  const [actionNotice, setActionNotice] = useState('');

  const tickRef = useRef(0);
  const profileRef = useRef(profileId);
  profileRef.current = profileId;
  const prevWarningLevelRef = useRef<'clear' | 'elevated' | 'critical'>('clear');
  const lastRadarPulseMsRef = useRef<number>(0);

  const activeProfile = useMemo(
    () =>
      DEAUTH_SIMULATION_PROFILES.find((p) => p.id === profileId) ??
      DEAUTH_SIMULATION_PROFILES[0],
    [profileId]
  );

  const runSingleSimulationTick = (targetProfile: DeauthSimulationProfileId) => {
    const tick = tickRef.current;
    tickRef.current += 1;
    const nowMs = Date.now();
    setDetectorState((prev) => {
      const batch = generateSimulatedMgmtBatch(targetProfile, tick, nowMs, prev.nextSeq);
      return ingestSimulatedFrameBatch(prev, batch, nowMs);
    });
  };

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      runSingleSimulationTick(profileRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    const level = detectorState.assessment.level;
    const prevLevel = prevWarningLevelRef.current;
    prevWarningLevelRef.current = level;
    if (level !== 'elevated' && level !== 'critical') return;

    const nowMs = Date.now();
    if (!shouldEmitRadarWarningPulse(lastRadarPulseMsRef.current, nowMs, level, prevLevel)) {
      return;
    }
    lastRadarPulseMsRef.current = nowMs;
    playSoundCue(
      level === 'critical' ? 'radar-warning-critical' : 'radar-warning-elevated',
      undefined,
      { skipIfSuspended: true }
    );
  }, [detectorState.assessment.level, detectorState.totalMgmtFrames]);

  const handleToggleRunning = () => {
    if (!isRunning) {
      setActionNotice('');
      runSingleSimulationTick(profileId);
      setIsRunning(true);
    } else {
      setIsRunning(false);
    }
  };

  const handleInjectBurst = () => {
    const nowMs = Date.now();
    const channelChoice = profileId === 'targeted-client' ? 149 : 6;
    const targetMode = profileId === 'targeted-client' ? 'client' : 'broadcast';
    setDetectorState((prev) =>
      injectManualDeauthBurst(prev, nowMs, {
        count: 12,
        channel: channelChoice,
        targetMode,
      })
    );
    setActionNotice(
      `Injected 12 simulated 0x0C/0x0A interference frames on Ch ${channelChoice}.`
    );
  };

  const handleReset = () => {
    setIsRunning(false);
    tickRef.current = 0;
    setDetectorState((prev) =>
      createInitialDeauthState(prev.thresholdPerSec, prev.windowDurationSec)
    );
    setActionNotice('Reset simulated frame counters and interference warning state.');
  };

  const handleThresholdChange = (rawVal: string) => {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const nowMs = Date.now();
    setDetectorState((prev) => updateDeauthThreshold(prev, parsed, nowMs));
  };

  const handleSaveSnapshotToCaptures = () => {
    if (!onCaptureCollected || detectorState.totalMgmtFrames === 0) return;
    const record = buildDeauthIncidentCaptureRecord(detectorState);
    const granted = onCaptureCollected(record, `sim-deauth:${record.filename}`);
    setActionNotice(
      granted > 0
        ? `Saved ${record.filename} to /captures (+${granted} XP).`
        : `Saved ${record.filename} to /captures.`
    );
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        schema: 'platypi.simulated-deauth-detector.v1',
        simulatedModeOnly: true,
        exportedAt: new Date().toISOString(),
        profileId,
        counters: {
          totalMgmtFrames: detectorState.totalMgmtFrames,
          deauthCount: detectorState.deauthCount,
          disassocCount: detectorState.disassocCount,
          benignMgmtCount: detectorState.benignMgmtCount,
          broadcastDeauthCount: detectorState.broadcastDeauthCount,
          targetedDeauthCount: detectorState.targetedDeauthCount,
          peakDeauthPerSec: detectorState.peakDeauthPerSec,
          thresholdPerSec: detectorState.thresholdPerSec,
        },
        assessment: detectorState.assessment,
        bssidTallies: Object.values(detectorState.bssidTallies),
        recentFrames: detectorState.recentFrames,
      },
      null,
      2
    );
    downloadTextFile(
      payload,
      'platypi_simulated_deauth_telemetry.json',
      'application/json;charset=utf-8'
    );
    setActionNotice('Exported simulated deauth telemetry log (.json).');
  };

  const visibleFrames = useMemo(() => {
    if (frameFilter === 'alerts-only') {
      return detectorState.recentFrames.filter(
        (f) => f.subtype === 'deauth' || f.subtype === 'disassoc'
      );
    }
    return detectorState.recentFrames;
  }, [detectorState.recentFrames, frameFilter]);

  const sortedBssidTallies = useMemo(
    () =>
      Object.values(detectorState.bssidTallies).sort(
        (a, b) => b.deauthAndDisassocCount - a.deauthAndDisassocCount
      ),
    [detectorState.bssidTallies]
  );

  const { assessment } = detectorState;
  const alertToneClasses =
    assessment.level === 'critical'
      ? 'border-[#EF4444]/70 bg-[#EF4444]/10 text-[#FCA5A5]'
      : assessment.level === 'elevated'
        ? 'border-[#F59E0B]/70 bg-[#F59E0B]/10 text-[#FDE68A]'
        : 'border-[#14B8A6]/40 bg-[#0D1218] text-[#5EEAD4]';

  return (
    <section
      data-testid="wifi-deauth-detector-panel"
      aria-label="Simulated Wi-Fi Deauthentication Frame Detector and Packet Counter"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-5"
    >
      {/* Header + Simulation Transport Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#F59E0B]">
            Simulated Training Analyzer · 802.11 Mgmt Frames (0x0C / 0x0A) · Zero Hardware Tx
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            Wi-Fi Deauthentication Frame Detector &amp; Packet Counter
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            Simulates 802.11 management-frame capture streams alongside your real packet tools to count deauthentication (<code className="font-mono text-[#EDF2F7]">0x0C</code>) and disassociation (<code className="font-mono text-[#EDF2F7]">0x0A</code>) spikes and warn of active wireless interference.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="deauth-open-realtime-btn"
            onClick={() => openDeauthMonitorWindow()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-500/50 bg-rose-950/40 hover:bg-rose-900/55 text-rose-200 transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
            Real-Time Monitor (.pcap)
          </button>
          <button
            type="button"
            data-testid="deauth-toggle-sim"
            aria-pressed={isRunning}
            onClick={handleToggleRunning}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              isRunning
                ? 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
                : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412]'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                Pause Simulation
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Start Simulation
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="deauth-inject-burst"
            onClick={handleInjectBurst}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#F59E0B]/50 bg-[#0D1218] hover:bg-[#18212C] text-[#FDE68A] transition-colors whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
            Inject Burst (+12)
          </button>

          <button
            type="button"
            data-testid="deauth-reset"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#CBD5E1] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>

          {onCaptureCollected && (
            <button
              type="button"
              data-testid="deauth-save-capture"
              disabled={detectorState.totalMgmtFrames === 0}
              onClick={handleSaveSnapshotToCaptures}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#5EEAD4] disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Save to /captures
            </button>
          )}
        </div>
      </div>

      {/* Colorblind-Accessible Active Wireless Interference Warning Banner */}
      <div
        data-testid="deauth-interference-banner"
        role={assessment.activeWarning ? 'alert' : 'status'}
        className={`rounded-lg border p-4 space-y-2.5 transition-colors ${alertToneClasses}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {assessment.level === 'critical' ? (
              <ShieldAlert className="w-4 h-4 text-[#F87171] shrink-0" aria-hidden="true" />
            ) : assessment.level === 'elevated' ? (
              <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
            )}
            <span className="text-xs font-mono font-bold tracking-wide">
              {assessment.headline}
            </span>
          </div>

          <span className="text-[11px] font-mono text-[#CBD5E1] tabular-nums shrink-0">
            Rate: {assessment.ratePerSec.toFixed(1)}/s · Threshold: {detectorState.thresholdPerSec}/s · Window:{' '}
            {assessment.windowDurationSec}s ({assessment.windowDeauthCount} hits)
          </span>
        </div>

        <p className="text-xs text-[#E2E8F0] leading-relaxed">{assessment.detail}</p>

        {assessment.activeWarning && (
          <div className="pt-1 flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px] font-mono text-[#F8FAFC] border-t border-white/10">
            <span>
              Affected Target: {assessment.affectedSsid ?? 'Simulated AP'} ({assessment.affectedBssid ?? 'Unknown'}) · Ch{' '}
              {assessment.affectedChannel ?? '?'} · {assessment.dominantReasonLabel ?? 'Reason 7'}
            </span>
            <span className="text-[#CBD5E1]">
              Defense: {assessment.recommendedActions[0]}
            </span>
          </div>
        )}
      </div>

      {/* 6-Column Tabular Packet Counter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Total Mgmt Frames</p>
          <p
            data-testid="counter-total-mgmt"
            className="text-lg font-mono font-bold text-[#F8FAFC] mt-0.5 tabular-nums"
          >
            {detectorState.totalMgmtFrames}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Deauth (0x0C)</p>
          <p
            data-testid="counter-deauth"
            className={`text-lg font-mono font-bold mt-0.5 tabular-nums ${
              detectorState.deauthCount > 0 ? 'text-[#FB923C]' : 'text-[#F8FAFC]'
            }`}
          >
            {detectorState.deauthCount}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Disassoc (0x0A)</p>
          <p
            data-testid="counter-disassoc"
            className={`text-lg font-mono font-bold mt-0.5 tabular-nums ${
              detectorState.disassocCount > 0 ? 'text-[#FBBF24]' : 'text-[#F8FAFC]'
            }`}
          >
            {detectorState.disassocCount}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Broadcast / Targeted</p>
          <p
            data-testid="counter-split"
            className="text-lg font-mono font-bold text-[#38BDF8] mt-0.5 tabular-nums"
          >
            {detectorState.broadcastDeauthCount} / {detectorState.targetedDeauthCount}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Current Rate</p>
          <p
            data-testid="counter-current-rate"
            className={`text-lg font-mono font-bold mt-0.5 tabular-nums ${
              assessment.level === 'critical'
                ? 'text-[#F87171]'
                : assessment.level === 'elevated'
                  ? 'text-[#FBBF24]'
                  : 'text-[#14B8A6]'
            }`}
          >
            {assessment.ratePerSec.toFixed(1)} <span className="text-xs font-normal text-[#8A9DB2]">/s</span>
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Peak Burst Rate</p>
          <p
            data-testid="counter-peak-rate"
            className="text-lg font-mono font-bold text-[#F8FAFC] mt-0.5 tabular-nums"
          >
            {detectorState.peakDeauthPerSec.toFixed(1)} <span className="text-xs font-normal text-[#8A9DB2]">/s</span>
          </p>
        </div>
      </div>

      {/* Scenario Profile, Alert Threshold & Feed Filter Controls */}
      <div className="p-3.5 rounded-lg bg-[#0D1218] border border-[#222D3A] text-xs space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-[#CBD5E1]">
              <span className="font-medium text-[#9FB0C3]">Scenario:</span>
              <select
                data-testid="deauth-scenario-select"
                value={profileId}
                onChange={(e) => setProfileId(e.target.value as DeauthSimulationProfileId)}
                className="px-2.5 py-1.5 rounded-md bg-[#090C10] border border-[#2C3A4B] text-[#F8FAFC] font-medium focus:outline-none focus:border-[#14B8A6]"
              >
                {DEAUTH_SIMULATION_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-[#CBD5E1]">
              <span className="font-medium text-[#9FB0C3]">Alert Threshold:</span>
              <select
                data-testid="deauth-threshold-select"
                value={detectorState.thresholdPerSec}
                onChange={(e) => handleThresholdChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-[#090C10] border border-[#2C3A4B] text-[#F8FAFC] font-mono tabular-nums focus:outline-none focus:border-[#14B8A6]"
              >
                {[2, 4, 6, 8, 12, 20].map((val) => (
                  <option key={val} value={val}>
                    {val} frames/sec
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-md bg-[#090C10] border border-[#24303D] p-0.5">
              <button
                type="button"
                onClick={() => setFrameFilter('all')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                  frameFilter === 'all'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                All Mgmt ({detectorState.recentFrames.length})
              </button>
              <button
                type="button"
                onClick={() => setFrameFilter('alerts-only')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                  frameFilter === 'alerts-only'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                Deauth / Disassoc Only
              </button>
            </div>

            <button
              type="button"
              disabled={detectorState.totalMgmtFrames === 0}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#334155] bg-[#090C10] hover:bg-[#161E28] text-[11px] font-medium text-[#CBD5E1] disabled:opacity-45 whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Export Log
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[#8A9DB2]">{activeProfile.description}</p>
      </div>

      {actionNotice && (
        <p className="text-xs font-mono text-[#5EEAD4]" role="status">
          {actionNotice}
        </p>
      )}

      {/* BSSID Tally Summary + Intercepted Simulated Frame Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-4 rounded-lg border border-[#222D3A] bg-[#090C10] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#222D3A] bg-[#0D1218] flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">Targeted BSSID Tallies</span>
            <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
              {sortedBssidTallies.length} source{sortedBssidTallies.length === 1 ? '' : 's'}
            </span>
          </div>

          {sortedBssidTallies.length === 0 ? (
            <div className="p-5 text-xs text-[#8A9DB2] space-y-1">
              <p className="font-medium text-[#CBD5E1]">No anomalous BSSID hits yet.</p>
              <p>
                Start the simulation or click &ldquo;Inject Burst (+12)&rdquo; to count affected BSSIDs, channels, and IEEE 802.11 reason codes.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1A222D]">
              {sortedBssidTallies.map((entry) => (
                <div key={entry.bssid} className="p-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#F8FAFC] truncate">
                      {entry.ssidHint}
                    </span>
                    <span className="font-mono font-bold text-[#FB923C] tabular-nums shrink-0">
                      {entry.deauthAndDisassocCount} frames
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[#9FB0C3] tabular-nums">
                    {entry.bssid} · Ch {entry.channel} ({entry.band}) · {entry.avgRssiDbm} dBm
                  </p>
                  <p className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
                    Broadcast {entry.broadcastCount} · Targeted {entry.targetedCount} ·{' '}
                    {entry.dominantReasonLabel}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-8 rounded-lg border border-[#222D3A] bg-[#090C10] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#222D3A] bg-[#0D1218] flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">
              Simulated 802.11 Management Frame Log
            </span>
            <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
              {isRunning ? `Live Sim · ${activeProfile.shortLabel}` : 'Idle / Manual'} · Showing {visibleFrames.length}
            </span>
          </div>

          {visibleFrames.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8A9DB2] space-y-2">
              <p className="font-semibold text-[#CBD5E1]">
                Simulated detector buffer is empty.
              </p>
              <p className="max-w-md mx-auto">
                Click &ldquo;Start Simulation&rdquo; to stream synthetic 802.11 frames or click &ldquo;Inject Burst (+12)&rdquo; to inspect deauth (<code className="font-mono">0x0C</code>) / disassoc (<code className="font-mono">0x0A</code>) frame counters and interference alerts.
              </p>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                  <tr>
                    <th className="py-2 px-2.5">#</th>
                    <th className="py-2 px-2.5">Subtype</th>
                    <th className="py-2 px-2.5">Source BSSID</th>
                    <th className="py-2 px-2.5">Target STA</th>
                    <th className="py-2 px-2 text-right">Ch</th>
                    <th className="py-2 px-2.5 text-right">RSSI</th>
                    <th className="py-2 px-2.5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A222D] font-mono text-[11px] tabular-nums">
                  {visibleFrames.map((frame) => {
                    const isAlertFrame =
                      frame.subtype === 'deauth' || frame.subtype === 'disassoc';
                    const compactReason =
                      frame.reasonCode === null
                        ? 'Normal mgmt'
                        : SHORT_REASON_LABELS[frame.reasonCode] ?? `R${frame.reasonCode}`;
                    return (
                      <tr
                        key={frame.id}
                        className={
                          isAlertFrame ? 'bg-[#EF4444]/6 hover:bg-[#EF4444]/10' : 'hover:bg-[#131A22]'
                        }
                      >
                        <td className="py-2 px-2.5 text-[#8A9DB2] whitespace-nowrap">#{frame.seq}</td>
                        <td
                          title={frame.frameTypeLabel}
                          className={`py-2 px-2.5 font-semibold whitespace-nowrap ${
                            frame.subtype === 'deauth'
                              ? 'text-[#FB923C]'
                              : frame.subtype === 'disassoc'
                                ? 'text-[#FBBF24]'
                                : 'text-[#5EEAD4]'
                          }`}
                        >
                          {formatCompactSubtype(frame.subtype)}
                        </td>
                        <td className="py-2 px-2.5 text-[#EDF2F7] whitespace-nowrap">
                          {frame.bssid}
                        </td>
                        <td
                          title={frame.isBroadcast ? 'Broadcast (FF:FF:FF:FF:FF:FF)' : frame.targetMac}
                          className="py-2 px-2.5 text-[#CBD5E1] whitespace-nowrap"
                        >
                          {frame.targetMac}
                        </td>
                        <td className="py-2 px-2 text-right text-[#CBD5E1] whitespace-nowrap">
                          {frame.channel}
                        </td>
                        <td className="py-2 px-2.5 text-right text-[#9FB0C3] whitespace-nowrap">
                          {frame.rssiDbm} dBm
                        </td>
                        <td
                          title={frame.reasonLabel}
                          className="py-2 px-2.5 text-[#CBD5E1] whitespace-nowrap"
                        >
                          {compactReason}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
