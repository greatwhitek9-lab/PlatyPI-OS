/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Wifi,
} from 'lucide-react';

export interface HostWirelessInterfaceItem {
  name: string;
  description: string;
  guid: string | null;
  currentMode: 'managed' | 'monitor' | 'promiscuous' | 'unknown';
  status: string;
  platform: string;
  phy?: string;
}

interface ModeSwitchResponse {
  ok: boolean;
  interfaceName: string;
  adapterGuid: string | null;
  requestedMode: 'managed' | 'monitor';
  verifiedMode: 'managed' | 'monitor' | 'promiscuous' | 'unknown';
  command: string | null;
  needsElevation: boolean;
  isElevated: boolean;
  platform: string;
  message: string;
  error?: string;
}

export const WifiInterfaceModeTogglePanel: React.FC = () => {
  const [interfaces, setInterfaces] = useState<HostWirelessInterfaceItem[]>([]);
  const [selectedName, setSelectedName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [switchingMode, setSwitchingMode] = useState<'managed' | 'monitor' | null>(null);
  const [isElevated, setIsElevated] = useState<boolean>(false);
  const [toolAvailable, setToolAvailable] = useState<boolean>(false);
  const [hostNote, setHostNote] = useState<string>('');
  const [result, setResult] = useState<ModeSwitchResponse | null>(null);
  const [fetchError, setFetchError] = useState<string>('');

  const refreshInterfaces = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const resp = await fetch('/api/wifi/interfaces');
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        const list = Array.isArray(data.interfaces)
          ? (data.interfaces as HostWirelessInterfaceItem[])
          : [];
        setInterfaces(list);
        setIsElevated(Boolean(data.isElevated));
        setToolAvailable(Boolean(data.toolAvailable));
        setHostNote(typeof data.note === 'string' ? data.note : '');
        setSelectedName((prev) =>
          list.some((i) => i.name === prev) ? prev : list[0]?.name ?? ''
        );
      } else {
        setFetchError(data?.note || data?.error || 'Could not enumerate wireless interfaces.');
      }
    } catch {
      setFetchError('Wireless interface endpoint did not respond.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInterfaces();
  }, [refreshInterfaces]);

  const selectedIface = interfaces.find((i) => i.name === selectedName) ?? interfaces[0] ?? null;

  const handleSwitchMode = async (targetMode: 'managed' | 'monitor') => {
    if (!selectedIface || switchingMode) return;
    setSwitchingMode(targetMode);
    setResult(null);
    setFetchError('');
    try {
      const resp = await fetch('/api/wifi/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interfaceName: selectedIface.name,
          adapterGuid: selectedIface.guid ?? undefined,
          chipset: selectedIface.description,
          targetMode,
        }),
      });
      const data = (await resp.json()) as ModeSwitchResponse;
      setResult(data);
      if (data.verifiedMode) {
        setInterfaces((prev) =>
          prev.map((item) =>
            item.name === selectedIface.name
              ? { ...item, currentMode: data.verifiedMode }
              : item
          )
        );
      }
    } catch (err: unknown) {
      setFetchError(
        err instanceof Error ? err.message : 'Mode switch request failed.'
      );
    } finally {
      setSwitchingMode(null);
    }
  };

  return (
    <section
      aria-label="Dedicated Wi-Fi Adapter Mode Toggle"
      data-testid="wifi-mode-toggle-panel"
      className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#F8FAFC]">
              Wi-Fi Adapter Mode Toggle (Managed &harr; Monitor)
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Explicitly switch a detected host wireless interface between standard Managed mode and
            receive-only Monitor mode with live OS verification and detailed driver diagnostics.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshInterfaces()}
          disabled={loading || Boolean(switchingMode)}
          data-testid="wifi-mode-refresh-btn"
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635] disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Scanning...' : 'Refresh Interfaces'}
        </button>
      </div>

      {interfaces.length === 0 ? (
        <div className="rounded-lg border border-[#1E2631] bg-[#070B10] px-4 py-3 text-xs text-slate-300 flex items-start gap-2.5">
          <Radio className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-slate-200">
              {loading ? 'Scanning host wireless interfaces...' : 'No host wireless interfaces detected'}
            </p>
            <p className="text-slate-400">
              {fetchError ||
                hostNote ||
                'Connect a supported USB Wi-Fi adapter (Linux iw or Windows Npcap) to toggle directly between managed and monitor mode.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-lg border border-[#1E2631] bg-[#070B10] p-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
            <label htmlFor="wifi-mode-iface-select" className="text-xs font-medium text-slate-400 shrink-0">
              Interface:
            </label>
            <select
              id="wifi-mode-iface-select"
              data-testid="wifi-mode-iface-select"
              value={selectedIface?.name ?? ''}
              onChange={(e) => {
                setSelectedName(e.target.value);
                setResult(null);
              }}
              className="w-full sm:w-auto min-w-[210px] rounded-lg border border-[#2B3748] bg-[#0F151D] px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {interfaces.map((iface) => (
                <option key={iface.name} value={iface.name}>
                  {iface.name} — {iface.currentMode}
                  {iface.phy ? ` (${iface.phy})` : ''}
                </option>
              ))}
            </select>

            {selectedIface && (
              <div className="text-[11px] font-mono text-slate-400 truncate">
                <span className="text-slate-300">{selectedIface.description}</span>
                {selectedIface.guid && (
                  <span className="ml-2 text-cyan-400/90">GUID: {selectedIface.guid}</span>
                )}
              </div>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-2 shrink-0"
            role="group"
            aria-label="Wireless interface mode toggle"
          >
            <button
              type="button"
              data-testid="wifi-mode-managed-btn"
              disabled={!selectedIface || Boolean(switchingMode)}
              aria-pressed={selectedIface?.currentMode === 'managed'}
              onClick={() => void handleSwitchMode('managed')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                selectedIface?.currentMode === 'managed'
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {switchingMode === 'managed' ? 'Switching...' : 'Managed Mode'}
            </button>

            <button
              type="button"
              data-testid="wifi-mode-monitor-btn"
              disabled={!selectedIface || Boolean(switchingMode)}
              aria-pressed={selectedIface?.currentMode === 'monitor'}
              onClick={() => void handleSwitchMode('monitor')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                selectedIface?.currentMode === 'monitor'
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              {switchingMode === 'monitor' ? 'Switching...' : 'Monitor Mode'}
            </button>
          </div>
        </div>
      )}

      {selectedIface && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400">
          <span>
            Verified mode:{' '}
            <strong
              className={
                selectedIface.currentMode === 'monitor'
                  ? 'text-amber-300'
                  : selectedIface.currentMode === 'managed'
                  ? 'text-emerald-300'
                  : 'text-slate-300'
              }
            >
              {selectedIface.currentMode}
            </strong>
          </span>
          <span>Privileges: {isElevated ? 'elevated' : 'standard user'}</span>
          <span>Driver CLI: {toolAvailable ? 'available' : 'missing'}</span>
        </div>
      )}

      {(result || fetchError) && (
        <div
          role="status"
          data-testid="wifi-mode-status-banner"
          className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
            result?.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-100'
          }`}
        >
          {result?.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div className="space-y-1.5 min-w-0">
            <p className="font-medium leading-relaxed">
              {result ? result.message : fetchError}
            </p>
            {result?.command && (
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300 bg-[#070B10] border border-[#24303D] rounded px-2 py-1 break-all">
                <Terminal className="w-3 h-3 shrink-0 text-cyan-400" aria-hidden="true" />
                {result.command}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
