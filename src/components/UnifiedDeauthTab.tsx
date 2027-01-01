/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FolderOpen,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type {
  DeauthAlertLogEntry,
  DeauthRatePoint,
  RealDeauthAssessment,
  RealDeauthBssidTally,
  RealDeauthFrameEvent,
} from '../utils/deauthRealtimeEngine.ts';

interface UnifiedDeauthTabProps {
  assessment: RealDeauthAssessment;
  events: RealDeauthFrameEvent[];
  bssidTallies: RealDeauthBssidTally[];
  rateHistory: DeauthRatePoint[];
  alerts: DeauthAlertLogEntry[];
  totalFramesScanned: number;
  thresholdPerSec: number;
  onChangeThreshold: (v: number) => void;
  cooldownSec: number;
  onChangeCooldown: (v: number) => void;
  autoCaptureSnippet: boolean;
  onChangeAutoSnippet: (v: boolean) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  tsharkInstalled: boolean | null;
  hostSyncAvailable: boolean | null;
  storageDir: string | null;
  onSaveManualSnippet: () => void;
  onClearFeed: () => void;
  onInspectAlert: (alert: DeauthAlertLogEntry) => void;
  onDownloadAlertSnippet: (alert: DeauthAlertLogEntry) => void;
  onDeleteAlert: (id: string) => void;
  onClearAlerts: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 19) || '—';
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const UnifiedDeauthTab: React.FC<UnifiedDeauthTabProps> = ({
  assessment,
  events,
  bssidTallies,
  rateHistory,
  alerts,
  totalFramesScanned,
  thresholdPerSec,
  onChangeThreshold,
  cooldownSec,
  onChangeCooldown,
  autoCaptureSnippet,
  onChangeAutoSnippet,
  soundEnabled,
  onToggleSound,
  tsharkInstalled,
  hostSyncAvailable,
  storageDir,
  onSaveManualSnippet,
  onClearFeed,
  onInspectAlert,
  onDownloadAlertSnippet,
  onDeleteAlert,
  onClearAlerts,
  onExportJson,
  onExportCsv,
}) => {
  const [activeFeedTab, setActiveFeedTab] = useState<'frames' | 'bssids'>('frames');

  const deauthTotal = events.filter((e) => e.subtype === 'deauth').length;
  const disassocTotal = events.filter((e) => e.subtype === 'disassoc').length;
  const broadcastTotal = events.filter((e) => e.isBroadcast).length;
  const targetedTotal = events.filter((e) => !e.isBroadcast).length;

  const sparkMax = Math.max(thresholdPerSec * 2.5, ...rateHistory.map((p) => p.ratePerSec), 4);
  const thresholdY = Math.max(2, Math.min(46, 48 - (thresholdPerSec / sparkMax) * 44));
  const sparkPoints = rateHistory
    .map((pt, i) => {
      const x = rateHistory.length <= 1 ? 140 : (i / (rateHistory.length - 1)) * 280;
      const y = Math.max(2, Math.min(46, 48 - (pt.ratePerSec / sparkMax) * 44));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const bannerClasses =
    assessment.level === 'critical'
      ? 'border-rose-500/70 bg-rose-500/12 text-rose-100'
      : assessment.level === 'elevated'
      ? 'border-amber-500/70 bg-amber-500/12 text-amber-100'
      : 'border-emerald-500/40 bg-[#0B1418] text-emerald-100';

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-[#060A0F]" data-testid="unified-deauth-panel">
      {/* Deauth Detector Config Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B121B] border border-[#1E2837] text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Alert threshold frames per second"
            data-testid="deauth-realtime-threshold-select"
            value={thresholdPerSec}
            onChange={(e) => onChangeThreshold(Number(e.target.value))}
            className="rounded-md border border-[#2B3748] bg-[#070B10] px-2 py-1 text-xs text-slate-200 font-mono focus:border-cyan-400 focus:outline-none"
          >
            {[1, 2, 4, 6, 10, 20].map((v) => (
              <option key={v} value={v}>
                Alert ≥ {v}/s
              </option>
            ))}
          </select>

          <select
            aria-label="Alert cooldown seconds"
            value={cooldownSec}
            onChange={(e) => onChangeCooldown(Number(e.target.value))}
            className="rounded-md border border-[#2B3748] bg-[#070B10] px-2 py-1 text-xs text-slate-200 font-mono focus:border-cyan-400 focus:outline-none"
          >
            <option value={5}>5s cooldown</option>
            <option value={10}>10s cooldown</option>
            <option value={30}>30s cooldown</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={autoCaptureSnippet}
              onChange={(e) => onChangeAutoSnippet(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
            />
            <span>Auto .pcap snippet</span>
          </label>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute alert chimes' : 'Enable alert chimes'}
            aria-label={soundEnabled ? 'Mute alert chimes' : 'Enable alert chimes'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2B3748] bg-[#070B10] text-slate-300 hover:text-white text-[11px]"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-300" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'Chime ON' : 'Muted'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400 hidden md:inline">
            {hostSyncAvailable ? `Host synced${storageDir ? ` (${storageDir})` : ''}` : 'Local alert storage'}
          </span>
          <button
            type="button"
            data-testid="deauth-manual-snippet-btn"
            disabled={events.length === 0}
            onClick={onSaveManualSnippet}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/45 disabled:opacity-40 text-amber-200 font-semibold text-xs whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Snippet</span>
          </button>
        </div>
      </div>

      {/* Active Threat Assessment Banner + Rate Sparkline */}
      <div className={`rounded-lg border p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center ${bannerClasses}`}>
        <div className="lg:col-span-8 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {assessment.level === 'critical' ? (
              <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
            ) : assessment.level === 'elevated' ? (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            )}
            <span className="text-xs font-mono font-bold tracking-wide" data-testid="deauth-realtime-headline">
              {assessment.headline}
            </span>
            {tsharkInstalled === false && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/35 border border-white/15 text-amber-200">
                Offline .pcap mode
              </span>
            )}
          </div>
          <p className="text-xs opacity-90">{assessment.detail}</p>
          <p className="text-[11px] font-mono opacity-80">
            Defense: {assessment.recommendedActions[0]}
          </p>
        </div>

        <div className="lg:col-span-4 bg-black/30 border border-white/10 rounded-md p-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-300 mb-1">
            <span>Live Rate vs Threshold ({thresholdPerSec}/s)</span>
            <span className="tabular-nums">{assessment.ratePerSec.toFixed(1)}/s</span>
          </div>
          <svg viewBox="0 0 280 50" className="w-full h-11 overflow-visible" aria-label="Deauthentication frame rate chart">
            <line x1="0" x2="280" y1="48" y2="48" stroke="#334155" strokeWidth="1" opacity="0.6" />
            <line
              x1="0"
              x2="280"
              y1={thresholdY}
              y2={thresholdY}
              stroke="#f59e0b"
              strokeWidth="1"
              strokeDasharray="4 3"
              opacity="0.7"
            />
            {rateHistory.length > 1 && (
              <polyline
                fill="none"
                stroke={
                  assessment.level === 'critical'
                    ? '#f43f5e'
                    : assessment.level === 'elevated'
                    ? '#fbbf24'
                    : '#2dd4bf'
                }
                strokeWidth="2"
                strokeLinejoin="round"
                points={sparkPoints}
              />
            )}
            {rateHistory.map((pt, i) => {
              const cx = rateHistory.length <= 1 ? 140 : (i / (rateHistory.length - 1)) * 280;
              const cy = Math.max(4, Math.min(46, 48 - (pt.ratePerSec / sparkMax) * 44));
              const fill =
                pt.level === 'critical'
                  ? '#f43f5e'
                  : pt.level === 'elevated'
                  ? '#fbbf24'
                  : '#2dd4bf';
              return (
                <circle
                  key={`${pt.tsMs}-${i}`}
                  cx={cx.toFixed(1)}
                  cy={cy.toFixed(1)}
                  r={rateHistory.length === 1 ? '4' : '2.5'}
                  fill={fill}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* 6-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Frames Scanned</p>
          <p className="text-base font-mono font-bold text-white tabular-nums mt-0.5">{totalFramesScanned}</p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Deauth (0x0C)</p>
          <p className="text-base font-mono font-bold text-rose-300 tabular-nums mt-0.5" data-testid="deauth-realtime-count">
            {deauthTotal}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Disassoc (0x0A)</p>
          <p className="text-base font-mono font-bold text-amber-300 tabular-nums mt-0.5">
            {disassocTotal}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Bcast / Targeted</p>
          <p className="text-base font-mono font-bold text-sky-300 tabular-nums mt-0.5">
            {broadcastTotal} / {targetedTotal}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Current Rate</p>
          <p className="text-base font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
            {assessment.ratePerSec.toFixed(1)}/s
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Logged Alerts</p>
          <p className="text-base font-mono font-bold text-cyan-200 tabular-nums mt-0.5" data-testid="deauth-alert-count">
            {alerts.length}
          </p>
        </div>
      </div>

      {/* Main Split: Live Frames/BSSIDs + Automated Alert Log & PCAP Snippets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* Left Panel: Detected Frames / BSSIDs */}
        <div className="xl:col-span-6 rounded-lg border border-[#223042] bg-[#0A1018] overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-[#1E2A3A] bg-[#0E1622] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveFeedTab('frames')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                  activeFeedTab === 'frames' ? 'bg-rose-500/25 text-rose-200 border border-rose-500/40' : 'text-slate-400 hover:text-white'
                }`}
              >
                Deauth / Disassoc Frames ({events.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveFeedTab('bssids')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                  activeFeedTab === 'bssids' ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
                }`}
              >
                Affected BSSIDs ({bssidTallies.length})
              </button>
            </div>
            {events.length > 0 && (
              <button
                type="button"
                onClick={onClearFeed}
                className="text-[10px] font-mono text-slate-400 hover:text-rose-200"
              >
                Clear feed
              </button>
            )}
          </div>

          {activeFeedTab === 'frames' ? (
            events.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <Wifi className="w-6 h-6 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-300">No real deauth/disassoc frames observed yet.</p>
                <p className="max-w-sm mx-auto">
                  Start <span className="text-emerald-300 font-semibold">Capture Live</span> with channel hopping above, or click <span className="text-cyan-300 font-semibold">Open .pcap</span> to inspect a real capture file.
                </p>
              </div>
            ) : (
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                  <thead className="sticky top-0 bg-[#0E1622] border-b border-[#1E2A3A] text-[#8A9DB2]">
                    <tr>
                      <th className="py-1.5 px-2">Time</th>
                      <th className="py-1.5 px-2">Type</th>
                      <th className="py-1.5 px-2">BSSID / Src</th>
                      <th className="py-1.5 px-2">Target</th>
                      <th className="py-1.5 px-2 text-right">Ch</th>
                      <th className="py-1.5 px-2">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17212E]">
                    {events.slice(0, 120).map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#141F2E]">
                        <td className="py-1.5 px-2 text-slate-400 whitespace-nowrap">{formatShortTime(ev.timestampIso)}</td>
                        <td className={`py-1.5 px-2 font-bold whitespace-nowrap ${ev.subtype === 'deauth' ? 'text-rose-300' : 'text-amber-300'}`}>
                          {ev.subtype === 'deauth' ? 'Deauth 0x0C' : 'Disassoc 0x0A'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-100 whitespace-nowrap">{ev.bssid}</td>
                        <td className={`py-1.5 px-2 whitespace-nowrap ${ev.isBroadcast ? 'text-rose-200 font-semibold' : 'text-slate-300'}`}>
                          {ev.isBroadcast ? 'BROADCAST' : ev.destination}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-300 whitespace-nowrap">{ev.channel ?? '—'}</td>
                        <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap" title={ev.reasonLabel}>
                          {ev.reasonCode !== null ? `R${ev.reasonCode}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : bssidTallies.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No targeted BSSIDs logged yet.</div>
          ) : (
            <div className="divide-y divide-[#17212E] max-h-72 overflow-auto">
              {bssidTallies.map((t) => (
                <div key={t.bssid} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">
                      {t.ssidHint ? `${t.ssidHint} (${t.bssid})` : t.bssid}
                    </span>
                    <span className="font-mono font-bold text-rose-300 tabular-nums shrink-0">
                      {t.totalCount} hits
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Deauth {t.deauthCount} · Disassoc {t.disassocCount} · Bcast {t.broadcastCount} / STA {t.targetedCount}
                    {t.channel ? ` · Ch ${t.channel}` : ''}
                    {t.avgRssiDbm !== null ? ` · ${t.avgRssiDbm} dBm` : ''}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">{t.dominantReasonLabel}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Panel: Automated Alert Log & PCAP Snippets */}
        <div className="xl:col-span-6 rounded-lg border border-[#223042] bg-[#0A1018] overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-[#1E2A3A] bg-[#0E1622] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
              Automated Alert Log &amp; PCAP Snippets ({alerts.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={alerts.length === 0}
                onClick={onExportJson}
                className="px-2 py-0.5 rounded border border-[#2B3748] bg-[#131C28] hover:bg-[#1D2A3C] disabled:opacity-40 text-[10px] font-mono text-slate-200"
              >
                JSON
              </button>
              <button
                type="button"
                disabled={alerts.length === 0}
                onClick={onExportCsv}
                className="px-2 py-0.5 rounded border border-[#2B3748] bg-[#131C28] hover:bg-[#1D2A3C] disabled:opacity-40 text-[10px] font-mono text-slate-200"
              >
                CSV
              </button>
              <button
                type="button"
                disabled={alerts.length === 0}
                onClick={onClearAlerts}
                title="Clear all alerts"
                aria-label="Clear all alerts"
                className="p-1 rounded border border-[#2B3748] bg-[#131C28] hover:bg-rose-950/50 disabled:opacity-40 text-slate-400 hover:text-rose-200"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {alerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-1.5">
              <p className="font-semibold text-slate-300">No alerts logged yet.</p>
              <p>
                Whenever real 0x0C/0x0A frames exceed your {thresholdPerSec}/s threshold, an incident entry and binary <code className="font-mono">.pcap</code> snippet are automatically saved here (and to host disk when connected).
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#17212E] max-h-72 overflow-auto" data-testid="deauth-alert-log-list">
              {alerts.map((alert) => {
                const hasSnippet = Boolean(alert.pcapSnippetBase64 || alert.serverDownloadUrl);
                return (
                  <div key={alert.id} className="p-3 space-y-1.5 text-xs hover:bg-[#111926]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                            alert.severity === 'critical'
                              ? 'bg-rose-500/25 text-rose-200 border border-rose-500/40'
                              : alert.severity === 'elevated'
                              ? 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                              : 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {formatShortTime(alert.timestampIso)}
                        </span>
                        <span className="font-mono text-[10px] text-cyan-300 truncate">
                          {alert.interfaceName}
                        </span>
                        {alert.savedToHost && (
                          <span className="font-mono text-[9px] text-emerald-300/90">
                            host-saved
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(alert.id)}
                        aria-label={`Delete alert ${alert.id}`}
                        className="p-1 rounded text-slate-500 hover:text-rose-300 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <p className="text-slate-100 leading-snug">{alert.summary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                        {alert.pcapSnippetFilename} · {alert.pcapSnippetPacketCount} pkts · {alert.pcapSnippetBytes.toLocaleString()} B
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!hasSnippet}
                          onClick={() => onInspectAlert(alert)}
                          className="px-2 py-0.5 rounded border border-cyan-500/40 bg-cyan-950/35 hover:bg-cyan-900/50 disabled:opacity-40 text-[10px] font-semibold text-cyan-200"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          disabled={!hasSnippet}
                          onClick={() => onDownloadAlertSnippet(alert)}
                          className="px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-950/35 hover:bg-emerald-900/50 disabled:opacity-40 text-[10px] font-semibold text-emerald-200 inline-flex items-center gap-1"
                        >
                          <Download className="w-2.5 h-2.5" />
                          .pcap
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
