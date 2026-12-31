/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Pi 5 OpenWrt & WiFi Pineapple Suite Panel
 * CassoGotchi Network Engineering, Rogue AP & Infrastructure Pentest Lab
 */

import React, { useState } from 'react';
import {
  Radio,
  ShieldCheck,
  ShieldAlert,
  Terminal,
  Copy,
  Check,
  Download,
  Flame,
  FileCode,
  Network,
  Cpu,
  BookOpen,
  Database,
  ExternalLink,
  Router,
} from 'lucide-react';
import {
  DEFAULT_PINEAPPLE_CONFIG,
  PineappleConfigOptions,
  PineappleMode,
  generateAllPineappleAssets,
} from '../utils/pi5PineappleEngine';
import { SEC_LISTS_DATABASE } from '../utils/wordlistsDatabase';
import { OpenWrtTravelRouterPanel } from './OpenWrtTravelRouterPanel';
import {
  buildWifiBandSweepPlan,
  WIFI_BAND_ORDER,
  WIFI_BAND_SPECS,
  type WifiBandId,
} from '../utils/continuousWifiLogic';

interface Pi5PineapplePanelProps {
  activeCompanionName?: string;
  onOpenKaliCli?: (command: string) => void;
}

export const Pi5PineapplePanel: React.FC<Pi5PineapplePanelProps> = ({
  activeCompanionName = 'CassoGotchi',
  onOpenKaliCli,
}) => {
  const [activeSection, setActiveSection] = useState<'ap-lab' | 'travel-router'>('ap-lab');
  const [config, setConfig] = useState<PineappleConfigOptions>(DEFAULT_PINEAPPLE_CONFIG);
  const [activeAssetTab, setActiveAssetTab] = useState<
    'setup' | 'sweep' | 'hostapd' | 'dnsmasq' | 'network' | 'firewall' | 'karma' | 'wordlists'
  >('setup');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedWordlistId, setSelectedWordlistId] = useState<string>('rockyou');

  const assets = generateAllPineappleAssets(config);
  const sweepPlan = buildWifiBandSweepPlan(config.sweepBands, {
    pscOnly6Ghz: config.pscOnly6Ghz,
    includeDfs5Ghz: config.includeDfs5Ghz,
    interfaceName: config.interfaceName,
  });

  const handleToggleSweepBand = (band: WifiBandId) => {
    setConfig((prev) => {
      const exists = prev.sweepBands.includes(band);
      if (exists && prev.sweepBands.length === 1) return prev;
      const next = exists
        ? prev.sweepBands.filter((b) => b !== band)
        : WIFI_BAND_ORDER.filter((b) => b === band || prev.sweepBands.includes(b));
      return { ...prev, sweepBands: next };
    });
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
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

  const activeWordlist = SEC_LISTS_DATABASE.find((w) => w.id === selectedWordlistId) || SEC_LISTS_DATABASE[0];

  return (
    <div className="space-y-6 text-[#F8FAFC]">
      {/* CassoGotchi Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0C2A4A] via-[#0F355D] to-[#0A1D33] border border-[#0284C7]/40 p-6 shadow-xl shadow-[#0284C7]/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3.5 rounded-xl bg-[#0284C7]/20 border border-[#0284C7]/50 text-[#38BDF8]">
              <Radio className="w-8 h-8 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#0284C7]/30 text-[#7DD3FC] border border-[#0284C7]/50 uppercase tracking-wider">
                  CassoGotchi Spec · OpenWrt Suite
                </span>
                <span className="px-2.5 py-0.5 text-xs rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Pi 5 Hardware Ready
                </span>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-[#F8FAFC] mt-1.5 flex items-center gap-2">
                OpenWrt AP & WiFi Pineapple Lab
              </h2>
              <p className="text-sm text-[#94A3B8] max-w-2xl mt-1">
                Engineered by <strong className="text-[#38BDF8]">{activeCompanionName}</strong> (Australian Cassowary Network Specialist).
                Empowers your Raspberry Pi 5 to emulate OpenWrt rogue AP, captive portal DNS redirection, and Karma 802.11 probe responses.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSection === 'ap-lab' && (
              <>
                <button
                  onClick={() => handleDownload('setup_platypi_openwrt.sh', assets.setupScriptSh)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold tracking-wide transition shadow-lg shadow-[#0284C7]/25"
                >
                  <Download className="w-4 h-4" />
                  Download All Scripts (.sh)
                </button>
                {onOpenKaliCli && (
                  <button
                    onClick={() => onOpenKaliCli('bash /tmp/setup_platypi_openwrt.sh')}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-[#334155] text-[#38BDF8] border border-[#0284C7]/40 text-xs font-semibold transition"
                  >
                    <Terminal className="w-4 h-4" />
                    Run in Kali CLI
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1E293B] pb-3">
        <button
          type="button"
          onClick={() => setActiveSection('ap-lab')}
          className={`min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition border ${
            activeSection === 'ap-lab'
              ? 'bg-[#0284C7]/20 border-[#0284C7] text-white'
              : 'bg-[#0B1320] border-[#1E293B] text-[#94A3B8] hover:text-white hover:border-[#334155]'
          }`}
        >
          <Radio className="w-4 h-4" />
          AP &amp; Pineapple Lab
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('travel-router')}
          className={`min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition border ${
            activeSection === 'travel-router'
              ? 'bg-[#0284C7]/20 border-[#0284C7] text-white'
              : 'bg-[#0B1320] border-[#1E293B] text-[#94A3B8] hover:text-white hover:border-[#334155]'
          }`}
        >
          <Router className="w-4 h-4" />
          Travel Router Setup
        </button>
      </div>

      {activeSection === 'travel-router' ? (
        <OpenWrtTravelRouterPanel onOpenKaliCli={onOpenKaliCli} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Parameters (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Mode Selector Card */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#0284C7]" />
              Select Operating Mode
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  id: 'captive-portal' as PineappleMode,
                  title: 'Captive Portal',
                  sub: 'DNS redirect & HTTP auth capture',
                  icon: ShieldAlert,
                },
                {
                  id: 'evil-twin' as PineappleMode,
                  title: 'Evil Twin',
                  sub: 'Clone target SSID & broadcast',
                  icon: Radio,
                },
                {
                  id: 'karma-probe' as PineappleMode,
                  title: 'Karma Responder',
                  sub: 'PineAP probe response daemon',
                  icon: Network,
                },
                {
                  id: 'hardened-ap' as PineappleMode,
                  title: 'Hardened AP',
                  sub: 'WPA3 / 802.11w secure gateway',
                  icon: ShieldCheck,
                },
              ].map((m) => {
                const isSelected = config.mode === m.id;
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => setConfig({ ...config, mode: m.id })}
                    className={`flex flex-col items-start p-3 rounded-lg text-left transition border ${
                      isSelected
                        ? 'bg-[#0284C7]/20 border-[#0284C7] text-white shadow-md shadow-[#0284C7]/15'
                        : 'bg-[#111A29] border-[#1E293B] text-[#94A3B8] hover:border-[#334155] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${isSelected ? 'text-[#38BDF8]' : 'text-[#64748B]'}`} />
                      <span className="text-xs font-bold">{m.title}</span>
                    </div>
                    <span className="text-[10px] text-[#64748B] mt-1 leading-tight">{m.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Network Parameters Card */}
          <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0284C7]" />
              Pi 5 Hardware & Network Config
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Broadcast SSID
                </label>
                <input
                  type="text"
                  value={config.ssid}
                  onChange={(e) => setConfig({ ...config, ssid: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
                  placeholder="e.g. Free-Public-WiFi or PlatyPi-OpenWrt-Lab"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    AP Interface
                  </label>
                  <select
                    value={config.interfaceName}
                    onChange={(e) => setConfig({ ...config, interfaceName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="wlan0">wlan0 (Built-in Pi 5)</option>
                    <option value="wlan1">wlan1 (Alfa USB MT7921u)</option>
                    <option value="wlan2">wlan2 (External RT8812AU)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Upstream Interface
                  </label>
                  <select
                    value={config.upstreamInterface}
                    onChange={(e) => setConfig({ ...config, upstreamInterface: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="eth0">eth0 (Gigabit RJ-45)</option>
                    <option value="wlan1">wlan1 (Secondary Wi-Fi)</option>
                    <option value="usb0">usb0 (USB Tethering)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Wi-Fi Channel (2.4 / 5 / 6 GHz)
                  </label>
                  <select
                    value={`${config.hwMode}:${config.channel}`}
                    onChange={(e) => {
                      const [modePart, chPart] = e.target.value.split(':');
                      setConfig({
                        ...config,
                        hwMode: modePart as PineappleConfigOptions['hwMode'],
                        channel: Number(chPart),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <optgroup label="2.4 GHz">
                      <option value="g:1">Ch 1 (2412 MHz)</option>
                      <option value="g:6">Ch 6 (2437 MHz)</option>
                      <option value="g:11">Ch 11 (2462 MHz)</option>
                    </optgroup>
                    <optgroup label="5 GHz (UNII-1 / UNII-3)">
                      <option value="a:36">Ch 36 (5180 MHz)</option>
                      <option value="a:40">Ch 40 (5200 MHz)</option>
                      <option value="a:44">Ch 44 (5220 MHz)</option>
                      <option value="a:48">Ch 48 (5240 MHz)</option>
                      <option value="a:149">Ch 149 (5745 MHz)</option>
                      <option value="a:153">Ch 153 (5765 MHz)</option>
                      <option value="a:157">Ch 157 (5785 MHz)</option>
                      <option value="a:161">Ch 161 (5805 MHz)</option>
                      <option value="a:165">Ch 165 (5825 MHz)</option>
                    </optgroup>
                    <optgroup label="6 GHz Wi-Fi 6E (PSC)">
                      <option value="ax6:5">Ch 5 (5975 MHz · PSC)</option>
                      <option value="ax6:21">Ch 21 (6055 MHz · PSC)</option>
                      <option value="ax6:37">Ch 37 (6135 MHz · PSC)</option>
                      <option value="ax6:53">Ch 53 (6215 MHz · PSC)</option>
                      <option value="ax6:69">Ch 69 (6295 MHz · PSC)</option>
                      <option value="ax6:101">Ch 101 (6455 MHz · PSC)</option>
                      <option value="ax6:149">Ch 149 (6695 MHz · PSC)</option>
                      <option value="ax6:197">Ch 197 (6935 MHz · PSC)</option>
                      <option value="ax6:229">Ch 229 (7095 MHz · PSC)</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Subnet IP Prefix
                  </label>
                  <input
                    type="text"
                    value={config.ipSubnet}
                    onChange={(e) => setConfig({ ...config, ipSubnet: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#111A29] border border-[#1E293B] text-sm text-white focus:outline-none focus:border-[#0284C7]"
                    placeholder="192.168.42"
                  />
                </div>
              </div>

              {/* OpenWrt Multi-Band Frequency Sweep Controls */}
              <div className="pt-2 border-t border-[#1E293B] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Continuous Sweep Bands (OpenWrt)
                  </span>
                  <span className="text-[10px] font-mono text-[#7DD3FC]">
                    {sweepPlan.frequenciesMhz.length} freq · ~{sweepPlan.estimatedDwellSec}s
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {WIFI_BAND_ORDER.map((bandId) => {
                    const active = config.sweepBands.includes(bandId);
                    return (
                      <button
                        key={bandId}
                        type="button"
                        aria-pressed={active}
                        data-testid={`openwrt-sweep-band-${bandId}`}
                        onClick={() => handleToggleSweepBand(bandId)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition ${
                          active
                            ? 'bg-[#0284C7]/25 border-[#0284C7] text-[#7DD3FC]'
                            : 'bg-[#111A29] border-[#1E293B] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {WIFI_BAND_SPECS[bandId].label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#CBD5E1]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeDfs5Ghz}
                      onChange={(e) => setConfig({ ...config, includeDfs5Ghz: e.target.checked })}
                      className="rounded accent-[#0284C7]"
                    />
                    5 GHz DFS (Ch 52–144)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.pscOnly6Ghz}
                      onChange={(e) => setConfig({ ...config, pscOnly6Ghz: e.target.checked })}
                      className="rounded accent-[#0284C7]"
                    />
                    6 GHz PSC Only
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.dnsSpoofAll}
                    onChange={(e) => setConfig({ ...config, dnsSpoofAll: e.target.checked })}
                    className="w-4 h-4 rounded text-[#0284C7] bg-[#111A29] border-[#1E293B] focus:ring-0"
                  />
                  <span>Wildcard DNS Redirection (address=/#/{config.ipSubnet}.1)</span>
                </label>
                <p className="text-[11px] text-[#64748B] mt-1 pl-6.5">
                  Forces all connected devices to trigger captive portal login screens by redirecting apple, android, and windows checks.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Code & Config Viewer (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Tab Navigation for Assets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#1E293B]">
            {[
              { id: 'setup', label: 'Deploy Script (.sh)', file: 'setup_pineapple_pi5.sh' },
              { id: 'sweep', label: 'Band Sweep (.sh)', file: 'openwrt_band_sweep.sh' },
              { id: 'hostapd', label: 'hostapd.conf', file: 'hostapd.conf' },
              { id: 'dnsmasq', label: 'dnsmasq.conf', file: 'dnsmasq.conf' },
              { id: 'network', label: 'OpenWrt UCI', file: 'network' },
              { id: 'firewall', label: 'Firewall / NAT', file: 'firewall.sh' },
              { id: 'karma', label: 'Karma Daemon (.py)', file: 'karma_daemon.py' },
              { id: 'wordlists', label: 'Wordlists DB', file: 'wordlists.txt' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveAssetTab(tab.id as typeof activeAssetTab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeAssetTab === tab.id
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'bg-[#111A29] text-[#94A3B8] hover:text-white hover:bg-[#1E293B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Active Code / Wordlist Display */}
          {activeAssetTab === 'wordlists' ? (
            <div className="rounded-xl bg-[#0B1320] border border-[#1E293B] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0284C7]" />
                  <span className="text-sm font-bold text-white">PlatyPi Built-in Wordlists Database</span>
                </div>
                <span className="text-xs text-[#64748B]">{SEC_LISTS_DATABASE.length} offline dictionaries</span>
              </div>

              {/* Wordlist Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SEC_LISTS_DATABASE.map((wl) => (
                  <button
                    key={wl.id}
                    onClick={() => setSelectedWordlistId(wl.id)}
                    className={`p-2.5 rounded-lg text-left border transition ${
                      selectedWordlistId === wl.id
                        ? 'bg-[#0284C7]/20 border-[#0284C7] text-white'
                        : 'bg-[#111A29] border-[#1E293B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{wl.name}</div>
                    <div className="text-[10px] text-[#64748B] mt-0.5">{wl.entryCount.toLocaleString()} entries · {wl.sizeKb} KB</div>
                  </button>
                ))}
              </div>

              {/* Selected Wordlist Details */}
              <div className="p-4 rounded-lg bg-[#0F172A] border border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white">{activeWordlist.name}</h4>
                    <p className="text-xs text-[#94A3B8]">{activeWordlist.description}</p>
                  </div>
                  <button
                    onClick={() => handleDownload(activeWordlist.filename, activeWordlist.fullContent.join('\n'))}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-xs font-semibold text-white transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download {activeWordlist.filename}
                  </button>
                </div>

                <div>
                  <div className="text-xs font-mono text-[#64748B] mb-1.5">Sample Dictionary Entries:</div>
                  <div className="p-3 rounded bg-[#090D16] border border-[#1E293B] font-mono text-xs text-[#38BDF8] grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activeWordlist.sampleEntries.map((entry, idx) => (
                      <div key={idx} className="truncate">
                        {entry}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#090D16] border border-[#1E293B] overflow-hidden flex flex-col">
              {/* Code Header Bar */}
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#0F172A] border-b border-[#1E293B]">
                <div className="flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-[#0284C7]" />
                  <span className="text-xs font-mono font-semibold text-[#94A3B8]">
                    {activeAssetTab === 'setup' && 'setup_platypi_openwrt.sh'}
                    {activeAssetTab === 'sweep' && 'openwrt_5g_6g_band_sweep.sh'}
                    {activeAssetTab === 'hostapd' && '/etc/hostapd/hostapd.conf'}
                    {activeAssetTab === 'dnsmasq' && '/etc/dnsmasq.d/platypi-pineapple.conf'}
                    {activeAssetTab === 'network' && '/etc/config/network (UCI)'}
                    {activeAssetTab === 'firewall' && 'firewall_routing.sh'}
                    {activeAssetTab === 'karma' && 'karma_daemon.py (Scapy)'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const code =
                        activeAssetTab === 'setup'
                          ? assets.setupScriptSh
                          : activeAssetTab === 'sweep'
                          ? assets.bandSweepSh
                          : activeAssetTab === 'hostapd'
                          ? assets.hostapdConf
                          : activeAssetTab === 'dnsmasq'
                          ? assets.dnsmasqConf
                          : activeAssetTab === 'network'
                          ? assets.networkUci
                          : activeAssetTab === 'firewall'
                          ? assets.firewallRulesSh
                          : assets.karmaDaemonPy;
                      handleCopy(code, activeAssetTab);
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E293B] hover:bg-[#334155] text-xs text-[#94A3B8] hover:text-white transition"
                  >
                    {copiedKey === activeAssetTab ? (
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
                    onClick={() => {
                      const filename =
                        activeAssetTab === 'setup'
                          ? 'setup_platypi_openwrt.sh'
                          : activeAssetTab === 'sweep'
                          ? 'openwrt_5g_6g_band_sweep.sh'
                          : activeAssetTab === 'hostapd'
                          ? 'hostapd.conf'
                          : activeAssetTab === 'dnsmasq'
                          ? 'dnsmasq.conf'
                          : activeAssetTab === 'network'
                          ? 'network.uci'
                          : activeAssetTab === 'firewall'
                          ? 'firewall.sh'
                          : 'karma_daemon.py';
                      const content =
                        activeAssetTab === 'setup'
                          ? assets.setupScriptSh
                          : activeAssetTab === 'sweep'
                          ? assets.bandSweepSh
                          : activeAssetTab === 'hostapd'
                          ? assets.hostapdConf
                          : activeAssetTab === 'dnsmasq'
                          ? assets.dnsmasqConf
                          : activeAssetTab === 'network'
                          ? assets.networkUci
                          : activeAssetTab === 'firewall'
                          ? assets.firewallRulesSh
                          : assets.karmaDaemonPy;
                      handleDownload(filename, content);
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0284C7]/20 hover:bg-[#0284C7]/30 text-xs text-[#38BDF8] border border-[#0284C7]/40 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              {/* Code Pre Area */}
              <div className="p-4 overflow-x-auto max-h-[500px] text-xs font-mono leading-relaxed text-[#CBD5E1]">
                <pre>
                  {activeAssetTab === 'setup' && assets.setupScriptSh}
                  {activeAssetTab === 'sweep' && assets.bandSweepSh}
                  {activeAssetTab === 'hostapd' && assets.hostapdConf}
                  {activeAssetTab === 'dnsmasq' && assets.dnsmasqConf}
                  {activeAssetTab === 'network' && assets.networkUci}
                  {activeAssetTab === 'firewall' && assets.firewallRulesSh}
                  {activeAssetTab === 'karma' && assets.karmaDaemonPy}
                </pre>
              </div>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
  );
};
