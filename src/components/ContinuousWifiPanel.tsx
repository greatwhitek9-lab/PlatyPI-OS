import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderPlus,
  Power,
  Radio,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  buildActiveCaptiveCommandBundle,
  buildWifiBandSweepPlan,
  CAPTIVE_WIFI_COMMANDS,
  ContinuousWifiConfig,
  ContinuousWifiRecord,
  summarizeWifiBandCounts,
  WIFI_BAND_ORDER,
  WIFI_BAND_SPECS,
  WifiBandId,
} from '../utils/continuousWifiLogic';
import { downloadTextFile } from '../utils/browserDownload';

interface ContinuousWifiPanelProps {
  config: ContinuousWifiConfig;
  records: ContinuousWifiRecord[];
  sweepCount: number;
  lastSweepIso: string | null;
  lastSweepNote: string;
  isSweeping: boolean;
  onToggleEnabled: () => void;
  onChangeInterval: (sec: 5 | 10 | 15 | 30) => void;
  onToggleAutoSave: (checked: boolean) => void;
  onToggleCommand: (commandId: string) => void;
  onToggleSweepBand?: (band: WifiBandId) => void;
  onTogglePscOnly6Ghz?: (checked: boolean) => void;
  onToggleIncludeDfs5Ghz?: (checked: boolean) => void;
  onManualSweep: () => void;
  onClearCollected: () => void;
  onSaveCollectedToCaptures: () => void;
}

export const ContinuousWifiPanel: React.FC<ContinuousWifiPanelProps> = ({
  config,
  records,
  sweepCount,
  lastSweepIso,
  lastSweepNote,
  isSweeping,
  onToggleEnabled,
  onChangeInterval,
  onToggleAutoSave,
  onToggleCommand,
  onToggleSweepBand,
  onTogglePscOnly6Ghz,
  onToggleIncludeDfs5Ghz,
  onManualSweep,
  onClearCollected,
  onSaveCollectedToCaptures,
}) => {
  const [copiedBundle, setCopiedBundle] = useState(false);

  const captiveCount = useMemo(
    () => records.filter((r) => r.captiveStatus !== 'standard-secured').length,
    [records]
  );

  const bandCounts = useMemo(() => summarizeWifiBandCounts(records), [records]);

  const sweepPlan = useMemo(
    () =>
      buildWifiBandSweepPlan(config.sweepBands ?? WIFI_BAND_ORDER, {
        pscOnly6Ghz: config.pscOnly6Ghz ?? true,
        includeDfs5Ghz: config.includeDfs5Ghz ?? true,
      }),
    [config.sweepBands, config.pscOnly6Ghz, config.includeDfs5Ghz]
  );

  const activeBundleText = useMemo(
    () => buildActiveCaptiveCommandBundle(config.activeCommandIds),
    [config.activeCommandIds]
  );

  const handleCopyArmedCommands = async () => {
    try {
      await navigator.clipboard.writeText(activeBundleText);
      setCopiedBundle(true);
      window.setTimeout(() => setCopiedBundle(false), 1800);
    } catch {
      setCopiedBundle(false);
    }
  };

  const handleDownloadWatchScript = () => {
    downloadTextFile(
      activeBundleText,
      'platypi_captive_wifi_watch_commands.txt',
      'text/plain;charset=utf-8'
    );
  };

  const handleExportCollectedJson = () => {
    const payload = JSON.stringify(
      {
        schema: 'platypi.continuous-wifi.v1',
        exportedAt: new Date().toISOString(),
        continuousScanEnabled: config.enabled,
        intervalSec: config.intervalSec,
        sweepCount,
        totalCollected: records.length,
        captiveOrOpenCount: captiveCount,
        armedCaptiveCommands: config.activeCommandIds,
        records,
      },
      null,
      2
    );
    downloadTextFile(payload, 'platypi_continuous_wifi_log.json', 'application/json;charset=utf-8');
  };

  return (
    <section
      aria-label="Continuous Wi-Fi and Captive Portal Scan and Collect"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-5"
    >
      {/* Header + Persistent Master ON/OFF Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#14B8A6] flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${config.enabled ? 'animate-pulse text-[#2DD4BF]' : ''}`} aria-hidden="true" />
            Continuous Passive Scanner · Stays ON Across Tabs & Reloads Until Turned Off
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            Continuous Wi-Fi & Captive-Portal Scan & Collect
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            Runs ongoing read-only Wi-Fi sweeps to collect real nearby access points, flag open or captive-portal hotspots, and keep your armed captive-Wi-Fi diagnostic commands active until you explicitly turn them off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onManualSweep}
            disabled={isSweeping}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#EDF2F7] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#14B8A6] ${isSweeping ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isSweeping ? 'Sweeping...' : 'Sweep Now'}
          </button>

          <button
            type="button"
            aria-pressed={config.enabled}
            onClick={onToggleEnabled}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              config.enabled
                ? 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
                : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412]'
            }`}
          >
            <Power className="w-3.5 h-3.5" aria-hidden="true" />
            {config.enabled ? 'Turn OFF Continuous Scan' : 'Turn ON Continuous Scan'}
          </button>
        </div>
      </div>

      {/* 4-Column Live Status Telemetry */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Continuous State</p>
          <p
            className={`text-sm font-mono font-semibold mt-0.5 ${
              config.enabled ? 'text-[#2DD4BF]' : 'text-[#9FB0C3]'
            }`}
          >
            {config.enabled ? `ON · Every ${config.intervalSec}s` : 'OFF (Manual)'}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Completed Sweeps</p>
          <p className="text-sm font-mono font-semibold text-[#F8FAFC] mt-0.5 tabular-nums">
            {sweepCount}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Collected Wi-Fi APs</p>
          <p className="text-sm font-mono font-semibold text-[#F8FAFC] mt-0.5 tabular-nums">
            {records.length}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-[#222D3A] bg-[#0D1218]">
          <p className="text-[11px] text-[#8A9DB2]">Captive / Open Flagged</p>
          <p className="text-sm font-mono font-semibold text-[#FB923C] mt-0.5 tabular-nums">
            {captiveCount}
          </p>
        </div>
      </div>

      {/* Interval, Auto-Save & Collection Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-lg border border-[#222D3A] bg-[#0B0F14]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="continuous-interval" className="text-xs text-[#9FB0C3]">
              Scan Interval:
            </label>
            <select
              id="continuous-interval"
              value={config.intervalSec}
              onChange={(e) => onChangeInterval(Number(e.target.value) as 5 | 10 | 15 | 30)}
              className="px-2.5 py-1.5 text-xs font-mono rounded-md border border-[#2C3A4B] bg-[#11161D] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            >
              <option value={5}>5s</option>
              <option value={10}>10s</option>
              <option value={15}>15s</option>
              <option value={30}>30s</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoSaveToCaptures}
              onChange={(e) => onToggleAutoSave(e.target.checked)}
              className="rounded border-[#334155] accent-[#14B8A6]"
            />
            Auto-collect new Wi-Fi discoveries into /captures
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {records.length > 0 && (
            <button
              type="button"
              onClick={onSaveCollectedToCaptures}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Save Snapshot to /captures
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCollectedJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#334155] bg-[#11161D] hover:bg-[#1B2531] text-[#EDF2F7] transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Export Log (.json)
          </button>
          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearCollected}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#334155] text-[#9FB0C3] hover:text-white hover:bg-[#1B2531] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Multi-Band Frequency Sweep Controls (2.4 GHz / 5 GHz / 6 GHz) */}
      <div className="p-3.5 rounded-lg border border-[#222D3A] bg-[#0B0F14] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#8A9DB2] mr-1">
            Sweep Bands:
          </span>
          {WIFI_BAND_ORDER.map((bandId) => {
            const spec = WIFI_BAND_SPECS[bandId];
            const active = (config.sweepBands ?? WIFI_BAND_ORDER).includes(bandId);
            return (
              <button
                key={bandId}
                type="button"
                aria-pressed={active}
                data-testid={`continuous-band-${bandId}`}
                onClick={() => onToggleSweepBand?.(bandId)}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                  active
                    ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#5EEAD4]'
                    : 'border-[#2C3A4B] bg-[#11161D] text-[#8A9DB2] hover:text-white'
                }`}
              >
                <span>{spec.label}</span>
                <span className="text-[10px] opacity-80 tabular-nums">({bandCounts[bandId]})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9FB0C3]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeDfs5Ghz ?? true}
              onChange={(e) => onToggleIncludeDfs5Ghz?.(e.target.checked)}
              className="rounded border-[#334155] accent-[#14B8A6]"
            />
            5 GHz DFS
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.pscOnly6Ghz ?? true}
              onChange={(e) => onTogglePscOnly6Ghz?.(e.target.checked)}
              className="rounded border-[#334155] accent-[#14B8A6]"
            />
            6 GHz PSC Only
          </label>
          <span className="font-mono text-[#64748B]">
            {sweepPlan.frequenciesMhz.length} ch · ~{sweepPlan.estimatedDwellSec}s dwell
          </span>
        </div>
      </div>

      {/* Persistent Read-Only Captive Wi-Fi Diagnostic Commands */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Persistent Captive Wi-Fi Commands ({config.activeCommandIds.length} of{' '}
              {CAPTIVE_WIFI_COMMANDS.length} Armed ON)
            </h3>
            <p className="text-[11px] text-[#8A9DB2]">
              Toggle any read-only captive-portal watch command ON — it stays armed across tabs and restarts until you switch it OFF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyArmedCommands()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#EDF2F7] transition-colors"
            >
              {copiedBundle ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                  Copied Armed Commands
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  Copy Armed Commands
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadWatchScript}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#EDF2F7] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
              Download Script
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {CAPTIVE_WIFI_COMMANDS.map((cmd) => {
            const isOn = config.activeCommandIds.includes(cmd.id);
            return (
              <div
                key={cmd.id}
                className={`p-3.5 rounded-lg border transition-colors space-y-2 ${
                  isOn
                    ? 'border-[#14B8A6]/55 bg-[#0D171B]'
                    : 'border-[#222D3A] bg-[#0B0F14]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#14B8A6]">
                      {cmd.platform}
                    </span>
                    <p className="text-xs font-semibold text-[#F8FAFC]">{cmd.title}</p>
                    <p className="text-[11px] text-[#9FB0C3] leading-relaxed">{cmd.summary}</p>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isOn}
                    aria-label={`${cmd.title}: ${isOn ? 'Turn OFF' : 'Turn ON'}`}
                    onClick={() => onToggleCommand(cmd.id)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded border shrink-0 transition-colors ${
                      isOn
                        ? 'border-[#14B8A6] bg-[#14B8A6]/20 text-[#2DD4BF]'
                        : 'border-[#334155] bg-[#161E28] text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {isOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <pre className="p-2.5 rounded bg-[#070A0E] border border-[#1D2835] text-[#CBD5E1] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                  {cmd.command}
                </pre>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Status Note + Collected Networks Table */}
      <div className="space-y-3">
        <p
          role="status"
          className="text-xs text-[#9FB0C3] bg-[#0D1218] border border-[#222D3A] rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{lastSweepNote}</span>
          {lastSweepIso && (
            <span className="font-mono text-[11px] text-[#64748B]">
              Last sweep: {new Date(lastSweepIso).toLocaleTimeString()}
            </span>
          )}
        </p>

        {records.length > 0 && (
          <div className="border border-[#24303D] rounded-lg overflow-hidden bg-[#0B0F14]">
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                    <th className="py-2 px-3">SSID</th>
                    <th className="py-2 px-3">BSSID</th>
                    <th className="py-2 px-3">Security</th>
                    <th className="py-2 px-3">Captive Check</th>
                    <th className="py-2 px-3">Band / Ch</th>
                    <th className="py-2 px-3 text-right">Peak RSSI</th>
                    <th className="py-2 px-3 text-right">Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A222D]">
                  {records.map((rec) => (
                    <tr key={rec.bssid} className="hover:bg-[#141C25]">
                      <td className="py-2 px-3 font-medium text-[#F8FAFC]">{rec.ssid}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#9FB0C3]">{rec.bssid}</td>
                      <td className="py-2 px-3 text-[#CBD5E1]">{rec.security}</td>
                      <td className="py-2 px-3">
                        {rec.captiveStatus === 'likely-captive' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#FB923C]">
                            <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                            Likely Captive
                          </span>
                        ) : rec.captiveStatus === 'open-unencrypted' ? (
                          <span className="text-[11px] font-mono text-[#FBBF24]">Open Wi-Fi</span>
                        ) : (
                          <span className="text-[11px] font-mono text-[#2DD4BF]">Secured</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#9FB0C3]">
                        {rec.band} · {rec.channel}
                        {rec.frequencyMhz ? ` (${rec.frequencyMhz} MHz)` : ''}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-right tabular-nums text-[#E2E8F0]">
                        {rec.peakRssiDbm} dBm
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-right tabular-nums text-[#9FB0C3]">
                        {rec.seenCount}x
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
