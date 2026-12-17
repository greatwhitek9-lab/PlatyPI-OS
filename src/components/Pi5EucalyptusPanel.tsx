import React, { useState } from 'react';
import {
  EucalyptusConfig,
  DEFAULT_EUCALYPTUS_CONFIG,
  generateHostapdConf,
  generateDnsmasqConf,
  generateKarmaPythonScript,
} from '../utils/pi5EucalyptusEngine';
import { Shield, Radio, Terminal, Download, Cpu, Check, Copy, AlertTriangle } from 'lucide-react';

interface Pi5EucalyptusPanelProps {
  activeCompanionName?: string;
}

export const Pi5EucalyptusPanel: React.FC<Pi5EucalyptusPanelProps> = ({
  activeCompanionName = 'Netgotchi',
}) => {
  const [config, setConfig] = useState<EucalyptusConfig>(DEFAULT_EUCALYPTUS_CONFIG);
  const [activeTab, setActiveTab] = useState<'hostapd' | 'dnsmasq' | 'karma'>('hostapd');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const hostapdContent = generateHostapdConf(config);
  const dnsmasqContent = generateDnsmasqConf(config);
  const karmaContent = generateKarmaPythonScript(config);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleDownloadFile = (content: string, filename: string) => {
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

  return (
    <div className="space-y-6 text-[#F8FAFC]">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0284c7]/20 via-[#0f172a] to-[#1e293b] border border-[#0284c7]/40 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#0284c7]/20 border border-[#0284c7]/50 flex items-center justify-center text-[#38bdf8]">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-[#F8FAFC]">PlatyEucalyptus Pi 5 Rogue AP & Karma Suite</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0284c7]/30 text-[#38bdf8] border border-[#0284c7]/50">
                  OpenWrt / Pi 5 Native
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] mt-1">
                Managed by <span className="text-[#38bdf8] font-medium">{activeCompanionName}</span> — generating custom OpenWrt/hostapd rogue AP, Karma probe-response, and captive portal scripts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-[#0f172a] border border-[#334155] text-xs text-[#38bdf8] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#38bdf8]" /> Authorized Lab Use Only
            </span>
          </div>
        </div>
      </div>

      {/* Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#38bdf8]" /> Eucalyptus Node Parameters
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Rogue SSID Name</label>
              <input
                type="text"
                value={config.ssid}
                onChange={(e) => setConfig({ ...config, ssid: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0f17] border border-[#374151] text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">Wi-Fi Channel</label>
              <input
                type="number"
                min="1"
                max="14"
                value={config.channel}
                onChange={(e) => setConfig({ ...config, channel: parseInt(e.target.value) || 6 })}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0f17] border border-[#374151] text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">Wireless Interface (Monitor / AP)</label>
              <input
                type="text"
                value={config.interfaceName}
                onChange={(e) => setConfig({ ...config, interfaceName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0f17] border border-[#374151] text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">BSSID Spoof MAC</label>
              <input
                type="text"
                value={config.bssid}
                onChange={(e) => setConfig({ ...config, bssid: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0f17] border border-[#374151] text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">Captive Portal Gateway IP</label>
              <input
                type="text"
                value={config.captivePortalIp}
                onChange={(e) => setConfig({ ...config, captivePortalIp: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0f17] border border-[#374151] text-[#F8FAFC]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[#F8FAFC]">Enable Karma Probe Attack</span>
              <input
                type="checkbox"
                checked={config.karmaEnabled}
                onChange={(e) => setConfig({ ...config, karmaEnabled: e.target.checked })}
                className="accent-[#0284c7]"
              />
            </div>
          </div>
        </div>

        {/* Script Viewer & Exporter */}
        <div className="lg:col-span-2 bg-[#111827] border border-[#1f2937] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('hostapd')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'hostapd'
                    ? 'bg-[#0284c7] text-[#061217]'
                    : 'bg-[#1f2937] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                hostapd.conf (Rogue AP)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dnsmasq')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'dnsmasq'
                    ? 'bg-[#0284c7] text-[#061217]'
                    : 'bg-[#1f2937] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                dnsmasq.conf (Portal)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('karma')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'karma'
                    ? 'bg-[#0284c7] text-[#061217]'
                    : 'bg-[#1f2937] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                karma_daemon.py
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const content =
                    activeTab === 'hostapd'
                      ? hostapdContent
                      : activeTab === 'dnsmasq'
                      ? dnsmasqContent
                      : karmaContent;
                  handleCopy(content, activeTab);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1f2937] hover:bg-[#374151] text-xs font-medium text-[#F8FAFC] flex items-center gap-1.5 transition-colors"
              >
                {copiedKey === activeTab ? <Check className="w-3.5 h-3.5 text-[#4ade80]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === activeTab ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const content =
                    activeTab === 'hostapd'
                      ? hostapdContent
                      : activeTab === 'dnsmasq'
                      ? dnsmasqContent
                      : karmaContent;
                  const filename =
                    activeTab === 'hostapd'
                      ? 'hostapd_eucalyptus.conf'
                      : activeTab === 'dnsmasq'
                      ? 'dnsmasq_captive.conf'
                      : 'karma_daemon.py';
                  handleDownloadFile(content, filename);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0284c7]/80 text-xs font-semibold text-[#061217] flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Script
              </button>
            </div>
          </div>

          <div className="flex-1 bg-[#0b0f17] border border-[#374151] rounded-lg p-4 font-mono text-xs text-[#38bdf8] overflow-x-auto max-h-[340px] whitespace-pre">
            {activeTab === 'hostapd' && hostapdContent}
            {activeTab === 'dnsmasq' && dnsmasqContent}
            {activeTab === 'karma' && karmaContent}
          </div>

          <div className="mt-4 p-3 rounded-lg bg-[#0284c7]/10 border border-[#0284c7]/30 text-xs text-[#94A3B8] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#38bdf8] shrink-0 mt-0.5" />
            <span>
              <strong>OpenWrt / Pi 5 Deployment:</strong> Copy these configuration files to <code className="text-[#38bdf8]">/etc/hostapd/</code> and <code className="text-[#38bdf8]">/etc/dnsmasq.conf</code> on your Raspberry Pi 5 OpenWrt build to instantly replicate Wi-Fi Eucalyptus access point and captive portal sniffing capabilities.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
