import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Usb,
  Wifi,
} from 'lucide-react';
import type { PlatyPiToolSpec } from '../utils/platypiToolsAndA11y';
import {
  buildStrykerToolLinkMatrix,
  RECOMMENDED_BLE_ADAPTERS,
  RECOMMENDED_SDR_ADAPTERS,
  RECOMMENDED_WIFI_ADAPTERS,
  type StrykerBridgeStatus,
  type StrykerToolLinkItem,
} from '../utils/strykerBridgeEngine';

export interface StrykerBridgePanelProps {
  status: StrykerBridgeStatus | null;
  loading: boolean;
  tools: PlatyPiToolSpec[];
  onRefresh: () => void;
  onLaunchTool: (toolId: string) => void;
  onOpenDrivers?: () => void;
  onOpenHardware?: () => void;
  compact?: boolean;
}

function getLinkBadge(linkStatus: StrykerToolLinkItem['status']): {
  label: string;
  cls: string;
} {
  switch (linkStatus) {
    case 'linked':
      return {
        label: 'Linked',
        cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'adapter-needed':
      return {
        label: 'Needs Adapter',
        cls: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
      };
    case 'bridge-offline':
      return {
        label: 'Bridge Offline',
        cls: 'border-slate-500/40 bg-slate-500/15 text-slate-200',
      };
    case 'rootless-ready':
    default:
      return {
        label: 'Rootless Ready',
        cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200',
      };
  }
}

export const StrykerBridgePanel: React.FC<StrykerBridgePanelProps> = ({
  status,
  loading,
  tools,
  onRefresh,
  onLaunchTool,
  onOpenDrivers,
  onOpenHardware,
  compact = false,
}) => {
  const [matrixExpanded, setMatrixExpanded] = useState(!compact);

  const linkMatrix = useMemo(
    () => buildStrykerToolLinkMatrix(tools, status),
    [tools, status]
  );

  const matrixCounts = useMemo(() => {
    let linked = 0;
    let adapterNeeded = 0;
    let rootless = 0;
    let offline = 0;
    for (const item of linkMatrix) {
      if (item.status === 'linked') linked += 1;
      else if (item.status === 'adapter-needed') adapterNeeded += 1;
      else if (item.status === 'rootless-ready') rootless += 1;
      else offline += 1;
    }
    return { linked, adapterNeeded, rootless, offline };
  }, [linkMatrix]);

  const bridgeBadge = useMemo(() => {
    if (loading && !status) {
      return {
        label: 'Checking ADB & Adapters…',
        cls: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
      };
    }
    if (status?.bridgeConnected) {
      const ver = status?.strykerPackage?.versionName
        ? ` v${status.strykerPackage.versionName}`
        : '';
      return {
        label: `ADB Linked · ${status?.strykerPackage?.packageName ?? 'stryker'}${ver}`,
        cls: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
      };
    }
    if (status && !status.adbAvailable) {
      return {
        label: 'adb Missing on Host',
        cls: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
      };
    }
    if (status?.authorizedAndroidSerial && !status?.strykerPackage?.installed) {
      return {
        label: 'Android Connected · Stryker Not Detected',
        cls: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
      };
    }
    return {
      label: 'Awaiting Android ADB Link',
      cls: 'border-slate-500/40 bg-slate-800/70 text-slate-200',
    };
  }, [status, loading]);

  const hostBinaries = status?.hostBinaries ?? {};
  const hostBinaryEntries = Object.entries(hostBinaries);
  const detectedAdapters = status?.adapters ?? [];
  const externalCount = status?.externalAdapterCount ?? 0;

  return (
    <section
      data-testid="stryker-bridge-panel"
      aria-label="StrykerOSS connection and external adapter diagnostics"
      className="rounded-xl border border-[#1E3A3F] bg-[#0B1418] p-4 space-y-4"
    >
      {/* Top Bar: Connection Status & Verify Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#5EEAD4] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#F8FAFC]">
              StrykerOSS Connection &amp; Adapter Diagnostics
            </h2>
            <span
              data-testid="stryker-bridge-status-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-medium ${bridgeBadge.cls}`}
            >
              {status?.bridgeConnected ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>{bridgeBadge.label}</span>
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {status?.note ??
              'Checks live ADB device links, installed StrykerOSS Android package, and external USB Wi-Fi / BLE / SDR adapters before tools run.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenDrivers && (
            <button
              type="button"
              onClick={onOpenDrivers}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#243942] bg-[#0D1A20] text-[11px] font-medium text-slate-200 hover:border-[#14B8A6] transition-colors whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
              Drivers &amp; USB Setup
            </button>
          )}
          {onOpenHardware && (
            <button
              type="button"
              onClick={onOpenHardware}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#243942] bg-[#0D1A20] text-[11px] font-medium text-slate-200 hover:border-[#14B8A6] transition-colors whitespace-nowrap"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              Hardware Inventory
            </button>
          )}
          <button
            type="button"
            data-testid="stryker-verify-btn"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] text-[#042F2E] hover:bg-[#2DD4BF] disabled:opacity-60 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{loading ? 'Checking…' : 'Verify Connection & Detect Adapters'}</span>
          </button>
        </div>
      </div>

      {/* Live Quick Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#1A2E35] text-xs">
        <div className="rounded-lg bg-[#081014] border border-[#182B33] p-2.5">
          <div className="text-[11px] text-slate-400">ADB Android Devices</div>
          <div className="text-sm font-mono font-bold text-[#F8FAFC] tabular-nums mt-0.5">
            {status ? (status.adbDevices?.length ?? 0) : '—'} detected
          </div>
          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
            {status?.authorizedAndroidSerial
              ? `Active: ${status.authorizedAndroidSerial}`
              : status?.adbAvailable
                ? 'Connect USB/Wireless ADB'
                : 'Install platform-tools (adb)'}
          </div>
        </div>

        <div className="rounded-lg bg-[#081014] border border-[#182B33] p-2.5">
          <div className="text-[11px] text-slate-400">External USB Adapters</div>
          <div
            data-testid="stryker-external-adapter-count"
            className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${
              externalCount > 0 ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {status ? externalCount : '—'} external USB
          </div>
          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
            {status
              ? `${detectedAdapters.length} total OS interfaces`
              : 'Scanning USB & radio buses…'}
          </div>
        </div>

        <div className="rounded-lg bg-[#081014] border border-[#182B33] p-2.5">
          <div className="text-[11px] text-slate-400">18-Tool Link Health</div>
          <div className="text-sm font-mono font-bold text-[#5EEAD4] tabular-nums mt-0.5">
            {matrixCounts.linked + matrixCounts.rootless} ready · {matrixCounts.adapterNeeded} need USB
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {matrixCounts.offline} awaiting root / Pi 5 bridge
          </div>
        </div>

        <div className="rounded-lg bg-[#081014] border border-[#182B33] p-2.5">
          <div className="text-[11px] text-slate-400">Source &amp; Quick Install</div>
          <code className="block text-[10px] font-mono text-cyan-200 truncate mt-1 select-all">
            adb install -r strykerapp.apk
          </code>
          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5 select-all">
            github.com/zalexdev/strykerapp
          </div>
        </div>
      </div>

      {/* Live Attached Adapters Strip */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
            <Usb className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            Live Attached Adapters &amp; Radios
          </span>
          {status?.checkedAtIso && (
            <span className="font-mono text-slate-500">
              Scanned {new Date(status.checkedAtIso).toLocaleTimeString()}
            </span>
          )}
        </div>

        {detectedAdapters.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {detectedAdapters.map((adapter) => (
              <div
                key={`${adapter.kind}-${adapter.interfaceOrPort}-${adapter.name}`}
                className="rounded-lg border border-[#1E3B3E] bg-[#081115] px-3 py-2 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F8FAFC] truncate">{adapter.name}</span>
                  <span className="font-mono text-[10px] text-[#5EEAD4] uppercase shrink-0">
                    {adapter.kind}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-slate-400 truncate mt-0.5">
                  {adapter.interfaceOrPort}
                  {adapter.firmwareHint ? ` · ${adapter.firmwareHint}` : ''}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            data-testid="stryker-no-adapters-banner"
            className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-amber-100 space-y-2"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-200">
                  No external USB Wi-Fi, BLE sniffer, or SDR adapter detected on this host
                </p>
                <p className="text-amber-100/85 leading-relaxed">
                  Rootless Stryker tools (LAN, Nmap, Web, SearchSploit, Terminal) work right now.
                  Monitor-mode Wi-Fi, Handshake/WPS capture, HID, and raw BLE/SDR tools will alert
                  you before launching unless a compatible external adapter is attached.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 text-[10px] text-slate-200">
              <div className="rounded bg-[#0A1116]/80 border border-[#24323D] p-2 space-y-0.5">
                <div className="font-semibold text-[#5EEAD4] inline-flex items-center gap-1">
                  <Wifi className="w-3 h-3" aria-hidden="true" /> Wi-Fi Monitor USB
                </div>
                {RECOMMENDED_WIFI_ADAPTERS.slice(0, 2).map((item) => (
                  <div key={item} className="truncate text-slate-300">{item}</div>
                ))}
              </div>
              <div className="rounded bg-[#0A1116]/80 border border-[#24323D] p-2 space-y-0.5">
                <div className="font-semibold text-cyan-300 inline-flex items-center gap-1">
                  <Cable className="w-3 h-3" aria-hidden="true" /> BLE Sniffers
                </div>
                {RECOMMENDED_BLE_ADAPTERS.slice(0, 2).map((item) => (
                  <div key={item} className="truncate text-slate-300">{item}</div>
                ))}
              </div>
              <div className="rounded bg-[#0A1116]/80 border border-[#24323D] p-2 space-y-0.5">
                <div className="font-semibold text-emerald-300 inline-flex items-center gap-1">
                  <Usb className="w-3 h-3" aria-hidden="true" /> SDR / Sub-GHz
                </div>
                {RECOMMENDED_SDR_ADAPTERS.slice(0, 2).map((item) => (
                  <div key={item} className="truncate text-slate-300">{item}</div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Host Companion Binaries Row */}
      {hostBinaryEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#182B33] text-[10px] font-mono">
          <span className="text-slate-400 mr-1">Host CLI:</span>
          {hostBinaryEntries.map(([bin, found]) => (
            <span
              key={bin}
              className={`rounded border px-1.5 py-0.5 ${
                found
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-[#1E2F38] bg-[#081014] text-slate-500'
              }`}
            >
              {bin}: {found ? 'ready' : 'missing'}
            </span>
          ))}
        </div>
      )}

      {/* Expandable 18-Tool Link Integrity Matrix */}
      <div className="pt-2 border-t border-[#1A2E35] space-y-2">
        <button
          type="button"
          data-testid="stryker-matrix-toggle"
          onClick={() => setMatrixExpanded((prev) => !prev)}
          aria-expanded={matrixExpanded}
          className="w-full flex items-center justify-between text-left text-xs font-semibold text-slate-200 hover:text-[#5EEAD4] transition-colors"
        >
          <span>
            StrykerOSS Tool Integrity Matrix ({linkMatrix.length} tools)
          </span>
          {matrixExpanded ? (
            <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        {matrixExpanded && (
          <div
            data-testid="stryker-integrity-matrix"
            className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1"
          >
            {linkMatrix.map((item) => {
              const badge = getLinkBadge(item.status);
              return (
                <div
                  key={item.toolId}
                  data-testid={`stryker-matrix-row-${item.toolId}`}
                  className="rounded-lg border border-[#1B2F37] bg-[#081014] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {item.name}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {item.connectionPath}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`stryker-matrix-launch-${item.toolId}`}
                    onClick={() => onLaunchTool(item.toolId)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#243942] bg-[#0E1B22] hover:border-[#14B8A6] text-[10px] font-semibold text-[#5EEAD4] transition-colors shrink-0"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    Check &amp; Run
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
