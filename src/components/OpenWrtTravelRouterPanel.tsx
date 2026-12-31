/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  Globe,
  Lock,
  Router,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
} from 'lucide-react';
import {
  DEFAULT_TRAVEL_ROUTER_CONFIG,
  OPENWRT_TRAVEL_ROUTER_PRESETS,
  type TravelDnsProvider,
  type TravelRouterConfig,
  type TravelUplinkMode,
  type TravelWifiSecurity,
  generateTravelRouterAssets,
  getTravelRouterPreset,
  validateTravelRouterConfig,
} from '../utils/openWrtTravelRouterEngine';

interface OpenWrtTravelRouterPanelProps {
  onOpenKaliCli?: (command: string) => void;
}

type AssetTabId =
  | 'setup'
  | 'network'
  | 'wireless'
  | 'firewall'
  | 'dhcp'
  | 'travelmate'
  | 'checklist';

const UPLINK_MODES: Array<{
  id: TravelUplinkMode;
  title: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'wwan-repeater',
    title: 'Wi-Fi Repeater',
    sub: 'Hotel/cafe STA + Travelmate',
    icon: Wifi,
  },
  {
    id: 'eth-wan',
    title: 'Wired Ethernet',
    sub: 'Hotel RJ-45 WAN drop',
    icon: Globe,
  },
  {
    id: 'usb-tether',
    title: 'Phone USB Tether',
    sub: 'Android RNDIS / iOS ipheth',
    icon: Smartphone,
  },
  {
    id: 'wireguard-only',
    title: 'WireGuard Lock',
    sub: 'Strict VPN kill-switch only',
    icon: Lock,
  },
];

export const OpenWrtTravelRouterPanel: React.FC<OpenWrtTravelRouterPanelProps> = ({
  onOpenKaliCli,
}) => {
  const [config, setConfig] = useState<TravelRouterConfig>(DEFAULT_TRAVEL_ROUTER_CONFIG);
  const [activeTab, setActiveTab] = useState<AssetTabId>('setup');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});

  const preset = useMemo(() => getTravelRouterPreset(config.presetId), [config.presetId]);
  const validation = useMemo(() => validateTravelRouterConfig(config), [config]);
  const assets = useMemo(() => generateTravelRouterAssets(config), [config]);

  const activeContent =
    activeTab === 'setup'
      ? assets.setupScriptSh
      : activeTab === 'network'
      ? assets.networkUci
      : activeTab === 'wireless'
      ? assets.wirelessUci
      : activeTab === 'firewall'
      ? assets.firewallUci
      : activeTab === 'dhcp'
      ? assets.dhcpUci
      : assets.travelmateUci;

  const activeFilename =
    activeTab === 'setup'
      ? 'setup_travel_router.sh'
      : `${activeTab}.uci`;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const toggleStep = (id: string) => {
    setCompletedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5 text-[#F8FAFC]">
      {/* Top Action Strip */}
      <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#0284C7]/20 border border-[#0284C7]/40 text-[#38BDF8] shrink-0">
            <Router className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white">
              OpenWrt Travel Router Setup Builder
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
              Generate hardened UCI configs, WireGuard kill-switch firewall rules, DNS-over-HTTPS, and captive-portal friendly repeater scripts for pocket OpenWrt routers.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={preset.officialFirmwareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111A29] hover:bg-[#1E293B] border border-[#334155] text-xs font-semibold text-[#CBD5E1] transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8]" />
            Firmware Selector
          </a>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => handleDownload('setup_travel_router.sh', assets.setupScriptSh)}
            className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download Setup (.sh)
          </button>
          {onOpenKaliCli && (
            <button
              type="button"
              onClick={() =>
                onOpenKaliCli(
                  'scp setup_travel_router.sh root@192.168.1.1:/tmp/ && ssh root@192.168.1.1 "sh /tmp/setup_travel_router.sh"'
                )
              }
              className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#38BDF8] border border-[#0284C7]/40 text-xs font-semibold transition"
            >
              <Terminal className="w-3.5 h-3.5" />
              SSH Deploy CLI
            </button>
          )}
        </div>
      </div>

      {/* Validation & Safety Warnings */}
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="space-y-2">
          {validation.errors.length > 0 && (
            <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Fix configuration issues before downloading
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {validation.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}
          {validation.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-950/40 border border-amber-500/35 px-4 py-2.5 text-xs text-amber-200 space-y-0.5">
              {validation.warnings.map((w) => (
                <div key={w} className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span className="break-words">{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Hardware Preset */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              1. Travel Router Hardware
            </label>
            <select
              aria-label="Travel router hardware preset"
              value={config.presetId}
              onChange={(e) => {
                const nextPreset = getTravelRouterPreset(
                  e.target.value as TravelRouterConfig['presetId']
                );
                setConfig((prev) => ({
                  ...prev,
                  presetId: nextPreset.id,
                  apBand: nextPreset.defaultApBand,
                  uplinkMode:
                    !nextPreset.hasWifi && prev.uplinkMode === 'wwan-repeater'
                      ? 'eth-wan'
                      : prev.uplinkMode,
                }));
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
            >
              {OPENWRT_TRAVEL_ROUTER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.formFactor}
                </option>
              ))}
            </select>
            <div className="text-[11px] text-[#94A3B8] space-y-0.5">
              <div className="font-mono text-[#7DD3FC]">
                {preset.chipset} · {preset.ports}
              </div>
              <p>{preset.notes}</p>
            </div>
          </div>

          {/* Uplink Mode */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              2. Upstream Connection Mode
            </div>
            <div className="grid grid-cols-2 gap-2">
              {UPLINK_MODES.map((m) => {
                const Icon = m.icon;
                const active = config.uplinkMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        uplinkMode: m.id,
                        enableWireguard:
                          m.id === 'wireguard-only' ? true : prev.enableWireguard,
                        wgKillSwitch:
                          m.id === 'wireguard-only' ? true : prev.wgKillSwitch,
                      }))
                    }
                    className={`min-h-[58px] p-2.5 rounded-lg text-left border transition ${
                      active
                        ? 'bg-[#0284C7]/20 border-[#0284C7] text-white'
                        : 'bg-[#111A29] border-[#1E293B] text-[#94A3B8] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#38BDF8]' : 'text-[#64748B]'
                        }`}
                      />
                      <span className="text-xs font-bold leading-tight">{m.title}</span>
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-1 leading-tight">
                      {m.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Private LAN & Wi-Fi */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              3. Private Travel Network
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">Hostname</label>
                <input
                  type="text"
                  value={config.hostname}
                  onChange={(e) => setConfig({ ...config, hostname: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  LAN Subnet (/24)
                </label>
                <input
                  type="text"
                  value={config.lanSubnetPrefix}
                  onChange={(e) =>
                    setConfig({ ...config, lanSubnetPrefix: e.target.value })
                  }
                  placeholder="192.168.88"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono text-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            {preset.hasWifi && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Private SSID
                    </label>
                    <input
                      type="text"
                      value={config.privateSsid}
                      onChange={(e) =>
                        setConfig({ ...config, privateSsid: e.target.value })
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Radio Band
                    </label>
                    <select
                      aria-label="Private AP radio band"
                      value={config.apBand}
                      onChange={(e) => {
                        const nextBand = e.target.value as '2g' | '5g' | '6g';
                        setConfig({
                          ...config,
                          apBand: nextBand,
                          wifiSecurity: nextBand === '6g' ? 'sae' : config.wifiSecurity,
                        });
                      }}
                      className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="2g">2.4 GHz (HT20)</option>
                      <option value="5g">5 GHz (HE80)</option>
                      <option value="6g">6 GHz Wi-Fi 6E (HE160)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Security {config.apBand === '6g' ? '(WPA3-SAE mandatory on 6 GHz)' : ''}
                  </label>
                  <select
                    value={config.apBand === '6g' ? 'sae' : config.wifiSecurity}
                    disabled={config.apBand === '6g'}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        wifiSecurity: e.target.value as TravelWifiSecurity,
                      })
                    }
                    className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white disabled:opacity-70 focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="sae-mixed">WPA2/WPA3 Mixed</option>
                    <option value="sae">WPA3-SAE Only</option>
                    <option value="psk2">WPA2-PSK</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Wi-Fi Passphrase
                    </label>
                    <input
                      type="text"
                      value={config.privatePassphrase}
                      onChange={(e) =>
                        setConfig({ ...config, privatePassphrase: e.target.value })
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono text-white focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={config.countryCode}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          countryCode: e.target.value.toUpperCase(),
                        })
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono uppercase text-white focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                </div>
              </>
            )}

            {config.uplinkMode === 'wwan-repeater' && (
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#1E293B]">
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Hotel/Cafe SSID
                  </label>
                  <input
                    type="text"
                    value={config.upstreamSsid}
                    onChange={(e) =>
                      setConfig({ ...config, upstreamSsid: e.target.value })
                    }
                    placeholder="Optional (or set in Travelmate)"
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Hotel Passphrase
                  </label>
                  <input
                    type="text"
                    value={config.upstreamPassphrase}
                    onChange={(e) =>
                      setConfig({ ...config, upstreamPassphrase: e.target.value })
                    }
                    placeholder="Blank if open portal"
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-[#CBD5E1]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.macRandomize}
                  onChange={(e) =>
                    setConfig({ ...config, macRandomize: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[#0284C7]"
                />
                <span>Randomize WAN MAC</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.isolateClients}
                  onChange={(e) =>
                    setConfig({ ...config, isolateClients: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[#0284C7]"
                />
                <span>AP Client Isolation</span>
              </label>
            </div>
          </div>

          {/* WireGuard & DNS Hardening */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              4. WireGuard VPN &amp; DNS Privacy
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#CBD5E1]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enableWireguard || config.uplinkMode === 'wireguard-only'}
                  disabled={config.uplinkMode === 'wireguard-only'}
                  onChange={(e) =>
                    setConfig({ ...config, enableWireguard: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[#0284C7]"
                />
                <span>Enable WireGuard</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.wgKillSwitch || config.uplinkMode === 'wireguard-only'}
                  disabled={
                    !config.enableWireguard || config.uplinkMode === 'wireguard-only'
                  }
                  onChange={(e) =>
                    setConfig({ ...config, wgKillSwitch: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[#0284C7]"
                />
                <span>Block non-VPN leaks</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enableDoh}
                  onChange={(e) => setConfig({ ...config, enableDoh: e.target.checked })}
                  className="w-4 h-4 rounded accent-[#0284C7]"
                />
                <span>DNS-over-HTTPS</span>
              </label>
            </div>

            {(config.enableWireguard || config.uplinkMode === 'wireguard-only') && (
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Endpoint Host
                  </label>
                  <input
                    type="text"
                    value={config.wgEndpointHost}
                    onChange={(e) =>
                      setConfig({ ...config, wgEndpointHost: e.target.value })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono text-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Port</label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={config.wgEndpointPort}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        wgEndpointPort: Number(e.target.value) || 51820,
                      })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono text-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  DNS Provider
                </label>
                <select
                  value={config.dnsProvider}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      dnsProvider: e.target.value as TravelDnsProvider,
                    })
                  }
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs text-white focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="quad9">Quad9 (DNSSEC)</option>
                  <option value="cloudflare">Cloudflare (1.1.1.1)</option>
                  <option value="mullvad">Mullvad (No-Log)</option>
                  <option value="custom">Custom IPv4</option>
                </select>
              </div>
              {config.dnsProvider === 'custom' && (
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Custom DNS IP
                  </label>
                  <input
                    type="text"
                    value={config.customDnsIp}
                    onChange={(e) =>
                      setConfig({ ...config, customDnsIp: e.target.value })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111A29] border border-[#1E293B] text-xs font-mono text-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Generated UCI / Script / Checklist (7 cols) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#1E293B]">
            {(
              [
                { id: 'setup', label: 'Setup Script (.sh)' },
                { id: 'network', label: 'network' },
                { id: 'wireless', label: 'wireless' },
                { id: 'firewall', label: 'firewall' },
                { id: 'dhcp', label: 'dhcp / DNS' },
                { id: 'travelmate', label: 'travelmate' },
                { id: 'checklist', label: 'Checklist' },
              ] as Array<{ id: AssetTabId; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === tab.id
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-[#111A29] text-[#94A3B8] hover:text-white hover:bg-[#1E293B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'checklist' ? (
            <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-4 space-y-3">
              {assets.checklist.map((step) => {
                const done = Boolean(completedSteps[step.id]);
                return (
                  <div
                    key={step.id}
                    className={`rounded-lg border p-3.5 transition ${
                      done
                        ? 'bg-emerald-950/25 border-emerald-500/40'
                        : 'bg-[#111A29] border-[#1E293B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleStep(step.id)}
                      className="w-full flex items-start gap-2.5 text-left"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          done ? 'text-emerald-400' : 'text-[#64748B]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white">{step.title}</div>
                        <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">
                          {step.detail}
                        </p>
                      </div>
                    </button>
                    {step.command && (
                      <div className="mt-2.5 ml-6 flex items-center justify-between gap-2 rounded bg-[#090D16] border border-[#1E293B] px-2.5 py-1.5">
                        <code className="text-[11px] font-mono text-[#7DD3FC] break-words">
                          {step.command}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopy(step.command!, step.id)}
                          className="shrink-0 p-1 rounded hover:bg-[#1E293B] text-[#94A3B8] hover:text-white"
                          aria-label={`Copy command for ${step.title}`}
                        >
                          {copiedKey === step.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-[#090D16] border border-[#1E293B] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#0F172A] border-b border-[#1E293B]">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span className="text-xs font-mono font-semibold text-[#94A3B8] truncate">
                    {activeTab === 'setup'
                      ? 'setup_travel_router.sh'
                      : `/etc/config/${activeTab}`}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeContent, activeTab)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1E293B] hover:bg-[#334155] text-xs text-[#94A3B8] hover:text-white transition"
                  >
                    {copiedKey === activeTab ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!validation.valid}
                    onClick={() => handleDownload(activeFilename, activeContent)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0284C7]/20 hover:bg-[#0284C7]/30 disabled:opacity-50 text-xs text-[#38BDF8] border border-[#0284C7]/40 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
              <div className="p-4 overflow-x-auto max-h-[540px] text-xs font-mono leading-relaxed text-[#CBD5E1]">
                <pre>{activeContent}</pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
