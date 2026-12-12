import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FolderPlus,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { CaptureRecord } from '../data/seedData';
import {
  INSTALL_WIRESHARK_NPCAP_WIN_BAT,
  INSTALL_WIRESHARK_PI5_SH,
  validateWiresharkDisplayFilter,
  WIRESHARK_FILTER_PRESETS,
  WiresharkCapturedPacket,
  WiresharkInterface,
  WiresharkStatusResponse,
} from '../utils/wiresharkNpcapLogic';
import { downloadFromEndpoint } from '../utils/browserDownload';

interface WiresharkNpcapPanelProps {
  onCaptureCollected: (capture: CaptureRecord, rewardKey: string) => number;
}

export const WiresharkNpcapPanel: React.FC<WiresharkNpcapPanelProps> = ({
  onCaptureCollected,
}) => {
  const [status, setStatus] = useState<WiresharkStatusResponse | null>(null);
  const [interfaces, setInterfaces] = useState<WiresharkInterface[]>([]);
  const [selectedIface, setSelectedIface] = useState('');
  const [displayFilter, setDisplayFilter] = useState('tls.handshake.type == 1');
  const [durationSec, setDurationSec] = useState(5);
  const [packetLimit, setPacketLimit] = useState(25);
  const [probing, setProbing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [packets, setPackets] = useState<WiresharkCapturedPacket[]>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showScripts, setShowScripts] = useState(false);
  const [activeScriptTab, setActiveScriptTab] = useState<'win' | 'pi5'>('win');

  const filterValidation = useMemo(
    () => validateWiresharkDisplayFilter(displayFilter),
    [displayFilter]
  );

  const probeHost = async () => {
    setProbing(true);
    setErrorMessage('');
    try {
      const [statusRes, ifaceRes] = await Promise.all([
        fetch('/api/live/wireshark/status'),
        fetch('/api/live/wireshark/interfaces'),
      ]);
      const statusData = (await statusRes.json()) as WiresharkStatusResponse;
      const ifaceData = (await ifaceRes.json()) as {
        interfaces?: WiresharkInterface[];
        note?: string;
      };
      setStatus(statusData);
      const list = Array.isArray(ifaceData.interfaces) ? ifaceData.interfaces : [];
      setInterfaces(list);
      if (list.length > 0 && !selectedIface) {
        const preferred = list.find((i) => !i.isLoopback) ?? list[0];
        setSelectedIface(preferred.index);
      }
      setStatusMessage(ifaceData.note || statusData.note);
    } catch {
      setErrorMessage('Could not reach PlatyPi OS backend to probe Wireshark and Npcap.');
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    void probeHost();
  }, []);

  const handleLaunchWireshark = async () => {
    if (!filterValidation.valid) {
      setErrorMessage(filterValidation.error || 'Invalid Wireshark display filter.');
      return;
    }
    setLaunching(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetch('/api/live/wireshark/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayFilter: filterValidation.sanitized }),
      });
      const data = (await res.json()) as { ok?: boolean; note?: string; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error || 'Wireshark GUI is not installed on this host yet.');
      } else {
        setStatusMessage(data.note || 'Launched Wireshark GUI.');
      }
    } catch {
      setErrorMessage('Failed to send Wireshark launch request to local host.');
    } finally {
      setLaunching(false);
    }
  };

  const handleLiveCapture = async () => {
    if (!filterValidation.valid) {
      setErrorMessage(filterValidation.error || 'Invalid Wireshark display filter.');
      return;
    }
    const ifaceToUse = selectedIface || interfaces[0]?.index || '1';
    setCapturing(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetch('/api/live/wireshark/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interfaceId: ifaceToUse,
          durationSec,
          packetLimit,
          displayFilter: filterValidation.sanitized,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        packets?: WiresharkCapturedPacket[];
        note?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPackets([]);
        setErrorMessage(data.error || 'Live tshark capture failed.');
      } else {
        setPackets(Array.isArray(data.packets) ? data.packets : []);
        setStatusMessage(data.note || 'Live capture finished.');
      }
    } catch {
      setErrorMessage('Failed to execute live tshark capture on host.');
    } finally {
      setCapturing(false);
    }
  };

  const handleSaveToCaptures = () => {
    if (packets.length === 0) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const ifaceLabel =
      interfaces.find((i) => i.index === selectedIface)?.friendlyName || `Interface ${selectedIface || '1'}`;
    const totalBytes = packets.reduce((sum, p) => sum + (p.lengthBytes || 0), 0);
    const previewLines = packets
      .slice(0, 6)
      .map((p) => `#${p.number} ${p.timeSec}s ${p.source} -> ${p.destination} [${p.protocol}] ${p.info}`)
      .join('\n');

    const record: CaptureRecord = {
      id: `ws-live-${Date.now()}`,
      filename: `wireshark_live_${now.getHours()}${pad(now.getMinutes())}${pad(now.getSeconds())}.pcap`,
      folder: '/captures/wifi',
      protocol: displayFilter.toLowerCase().includes('btatt') ? 'BLE' : 'Wi-Fi',
      timestamp: stamp,
      summary: `Live tshark + Npcap read-only capture (${packets.length} packets) on ${ifaceLabel}`,
      sizeBytes: Math.max(512, totalBytes),
      frequency: ifaceLabel,
      sourceLabel: `Wireshark/tshark (${status?.platform || 'host'})`,
      framePreview: previewLines,
      wiresharkFilter: filterValidation.sanitized || 'frame',
      educationalNotes:
        'Captured passively with read-only tshark/Npcap flags inside PlatyPi OS. Export as .pcap or Wireshark filter below.',
    };

    const xp = onCaptureCollected(record, `wireshark-live-${packets[0]?.protocol || 'capture'}`);
    setStatusMessage(
      xp > 0
        ? `Saved ${record.filename} to /captures (+${xp} XP Platygotchi bonus).`
        : `Saved ${record.filename} to /captures.`
    );
  };

  return (
    <section
      aria-label="Wireshark and Npcap OS Suite"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#14B8A6]">
            PlatyPi OS Programs · Wireshark GUI + tshark CLI + Npcap Kernel Driver
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            Wireshark & Npcap Live Packet Suite
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            Detect and launch Wireshark + Npcap directly from PlatyPi OS, install official signed drivers on Windows or Raspberry Pi 5 in one click, and run strictly read-only live tshark captures into /captures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void probeHost()}
            disabled={probing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#334155] bg-[#0D1218] hover:bg-[#18212C] text-[#EDF2F7] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#14B8A6] ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {probing ? 'Probing Host...' : 'Probe Host OS'}
          </button>

          <button
            type="button"
            onClick={() => void handleLaunchWireshark()}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            {launching ? 'Launching...' : 'Launch Wireshark'}
          </button>
        </div>
      </div>

      {/* 3-Column Live Program Detection Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-[#222D3A] bg-[#0D1218] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F8FAFC]">Wireshark GUI</span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                status?.wiresharkInstalled
                  ? 'border-[#14B8A6]/40 bg-[#14B8A6]/12 text-[#2DD4BF]'
                  : 'border-[#334155] bg-[#161E28] text-[#9FB0C3]'
              }`}
            >
              {status?.wiresharkInstalled ? 'Installed' : 'Setup Needed'}
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#8A9DB2] truncate">
            {status?.wiresharkPath || 'Wireshark.exe / wireshark not detected on host'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-[#222D3A] bg-[#0D1218] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F8FAFC]">tshark & dumpcap CLI</span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                status?.tsharkInstalled
                  ? 'border-[#14B8A6]/40 bg-[#14B8A6]/12 text-[#2DD4BF]'
                  : 'border-[#334155] bg-[#161E28] text-[#9FB0C3]'
              }`}
            >
              {status?.tsharkInstalled ? 'Ready' : 'Setup Needed'}
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#8A9DB2] truncate">
            {status?.tsharkVersion || status?.tsharkPath || 'tshark.exe / tshark not in bin/win-x64 or PATH'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-[#222D3A] bg-[#0D1218] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F8FAFC]">
              {status?.driverLabel || 'Npcap Kernel Driver'}
            </span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                status?.npcapInstalled
                  ? 'border-[#14B8A6]/40 bg-[#14B8A6]/12 text-[#2DD4BF]'
                  : 'border-[#E65C2E]/40 bg-[#E65C2E]/12 text-[#FB923C]'
              }`}
            >
              {status?.npcapInstalled ? 'Active' : 'Driver Required'}
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#8A9DB2] truncate">
            {status?.npcapServiceState || 'Checking System32\\Npcap\\wpcap.dll / libpcap'}
          </p>
        </div>
      </div>

      {/* One-Click Official Installers (Bundled in PlatyPi-USB.zip too) */}
      <div className="p-4 rounded-lg border border-[#24303D] bg-[#0B0F14] space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
              Official Wireshark & Npcap USB Installers (Pre-Packaged in PlatyPi-USB.zip)
            </p>
            <p className="text-[11px] text-[#8A9DB2]">
              Npcap is a signed Windows kernel driver distributed directly by the Nmap Project. Run the installer once on Windows or Raspberry Pi 5, then click Probe Host OS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void downloadFromEndpoint(
                  '/api/router/download?file=wireshark-win',
                  'install_wireshark_npcap_win.bat'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Windows Installer (.bat)
            </button>

            <button
              type="button"
              onClick={() =>
                void downloadFromEndpoint(
                  '/api/router/download?file=wireshark-pi5',
                  'install_wireshark_pi5.sh'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#334155] bg-[#141C25] hover:bg-[#1C2734] text-[#EDF2F7] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Pi 5 / Linux Installer (.sh)
            </button>

            <button
              type="button"
              onClick={() => setShowScripts((prev) => !prev)}
              aria-expanded={showScripts}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#2A3747] text-[#9FB0C3] hover:text-white hover:bg-[#161E28] transition-colors"
            >
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              Inspect Scripts
              {showScripts ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {showScripts && (
          <div className="pt-2 border-t border-[#1E2936] space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveScriptTab('win')}
                className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors ${
                  activeScriptTab === 'win'
                    ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'border-[#24303D] bg-[#11161D] text-[#8A9DB2] hover:text-white'
                }`}
              >
                install_wireshark_npcap_win.bat
              </button>
              <button
                type="button"
                onClick={() => setActiveScriptTab('pi5')}
                className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors ${
                  activeScriptTab === 'pi5'
                    ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'border-[#24303D] bg-[#11161D] text-[#8A9DB2] hover:text-white'
                }`}
              >
                install_wireshark_pi5.sh
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#070A0E] border border-[#222D3A] text-[#CBD5E1] font-mono text-[11px] max-h-56 overflow-auto leading-relaxed">
              {activeScriptTab === 'win'
                ? INSTALL_WIRESHARK_NPCAP_WIN_BAT
                : INSTALL_WIRESHARK_PI5_SH}
            </pre>
          </div>
        )}
      </div>

      {/* Live Read-Only tshark Capture Controls */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8A9DB2] mr-1">
            Defensive Display Filter Presets:
          </span>
          {WIRESHARK_FILTER_PRESETS.map((preset) => {
            const active = displayFilter.trim() === preset.filter;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDisplayFilter(preset.filter);
                  setErrorMessage('');
                }}
                title={preset.description}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                  active
                    ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'border-[#24303D] bg-[#0D1218] text-[#9FB0C3] hover:text-white hover:border-[#36475A]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1">
            <label htmlFor="ws-iface-select" className="block text-[11px] font-medium text-[#9FB0C3]">
              Capture Interface (tshark -D)
            </label>
            <select
              id="ws-iface-select"
              value={selectedIface}
              onChange={(e) => setSelectedIface(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            >
              {interfaces.length === 0 ? (
                <option value="">No live host interfaces detected (install Wireshark + Npcap)</option>
              ) : (
                interfaces.map((iface) => (
                  <option key={iface.index} value={iface.index}>
                    {iface.index}. {iface.friendlyName}
                    {iface.isWireless ? ' [Wi-Fi]' : iface.isLoopback ? ' [Loopback]' : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label htmlFor="ws-display-filter" className="block text-[11px] font-medium text-[#9FB0C3]">
              Wireshark Display Filter (-Y, read-only)
            </label>
            <input
              id="ws-display-filter"
              type="text"
              value={displayFilter}
              onChange={(e) => setDisplayFilter(e.target.value)}
              placeholder="e.g. dns && !mdns"
              className={`w-full px-3 py-2 text-xs font-mono rounded-lg border bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none ${
                filterValidation.valid
                  ? 'border-[#2C3A4B] focus:border-[#14B8A6]'
                  : 'border-[#EF4444] focus:border-[#EF4444]'
              }`}
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="ws-duration" className="block text-[11px] font-medium text-[#9FB0C3]">
              Duration / Cap
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                id="ws-duration"
                aria-label="Capture duration in seconds"
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="px-2 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={3}>3s</option>
                <option value={5}>5s</option>
                <option value={10}>10s</option>
                <option value={15}>15s</option>
              </select>
              <select
                aria-label="Maximum packet count"
                value={packetLimit}
                onChange={(e) => setPacketLimit(Number(e.target.value))}
                className="px-2 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => void handleLiveCapture()}
              disabled={capturing || !filterValidation.valid}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] transition-colors disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              {capturing ? 'Capturing...' : 'Capture Live'}
            </button>
          </div>
        </div>

        {!filterValidation.valid && filterValidation.error && (
          <p className="text-xs text-[#F87171] font-medium" role="alert">
            {filterValidation.error}
          </p>
        )}

        {errorMessage && (
          <p
            className="text-xs text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-3.5 py-2.5"
            role="alert"
          >
            {errorMessage}
          </p>
        )}

        {statusMessage && !errorMessage && (
          <p
            className="text-xs text-[#9FB0C3] bg-[#0D1218] border border-[#222D3A] rounded-lg px-3.5 py-2.5"
            role="status"
          >
            {statusMessage}
          </p>
        )}

        {/* Live Captured Packet Table (Zero Fake Data) */}
        {packets.length > 0 && (
          <div className="border border-[#24303D] rounded-lg overflow-hidden bg-[#0B0F14]">
            <div className="px-4 py-2.5 border-b border-[#222D3A] flex items-center justify-between gap-3">
              <span className="text-xs font-mono text-[#14B8A6]">
                Live tshark Packets ({packets.length})
              </span>
              <button
                type="button"
                onClick={handleSaveToCaptures}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                Save to /captures
              </button>
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse font-mono text-[11px]">
                <thead>
                  <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[#8A9DB2]">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Time</th>
                    <th className="py-2 px-3">Source</th>
                    <th className="py-2 px-3">Destination</th>
                    <th className="py-2 px-3">Proto</th>
                    <th className="py-2 px-3 text-right">Len</th>
                    <th className="py-2 px-3">Info</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A222D] text-[#E2E8F0]">
                  {packets.map((pkt) => (
                    <tr key={`${pkt.number}-${pkt.timeSec}`} className="hover:bg-[#141C25]">
                      <td className="py-1.5 px-3 text-[#8A9DB2] tabular-nums">{pkt.number}</td>
                      <td className="py-1.5 px-3 text-[#9FB0C3] tabular-nums">{pkt.timeSec}</td>
                      <td className="py-1.5 px-3 whitespace-nowrap">{pkt.source}</td>
                      <td className="py-1.5 px-3 whitespace-nowrap">{pkt.destination}</td>
                      <td className="py-1.5 px-3 text-[#14B8A6] font-semibold">{pkt.protocol}</td>
                      <td className="py-1.5 px-3 text-right tabular-nums">{pkt.lengthBytes}</td>
                      <td className="py-1.5 px-3 text-[#CBD5E1] max-w-md truncate">{pkt.info}</td>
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
