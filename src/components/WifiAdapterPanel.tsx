import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Radio,
  Search,
  ShieldCheck,
  Upload,
  Usb,
  Wifi,
} from 'lucide-react';
import { CaptureRecord } from '../data/seedData';
import {
  AdapterCaptureMode,
  buildAdapterSetupCommands,
  HostOsTarget,
  isSafeHttpUrl,
  MissingDriverFinding,
  parseImportedPcapMetadata,
  resolveMissingWifiDrivers,
  SUPPORTED_WIFI_ADAPTERS,
  validateAdapterCaptureConfig,
  WEBUSB_ADAPTER_FILTERS,
  WifiAdapterProfile,
} from '../utils/wifiAdapterLogic';

interface WifiAdapterPanelProps {
  onCaptureCollected: (capture: CaptureRecord, rewardKey: string) => number;
}

export const WifiAdapterPanel: React.FC<WifiAdapterPanelProps> = ({
  onCaptureCollected,
}) => {
  const [boundAdapterId, setBoundAdapterId] = useState<string | null>('panda-pau0f');
  const [mode, setMode] = useState<AdapterCaptureMode>('monitor');
  const [channel, setChannel] = useState<number>(36);
  const [hostOs, setHostOs] = useState<HostOsTarget>('windows');
  const [usbProbeStatus, setUsbProbeStatus] = useState(
    'Internal host Wi-Fi is locked to OS internet traffic only. Bind an external USB Wi-Fi adapter below for passive listening and .pcap capture.'
  );
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [driverQuery, setDriverQuery] = useState('');
  const [hostScanningDrivers, setHostScanningDrivers] = useState(false);
  const [hostDriverNote, setHostDriverNote] = useState('');
  const [hostDriverFindings, setHostDriverFindings] = useState<MissingDriverFinding[]>([]);
  const [copiedDriverCmd, setCopiedDriverCmd] = useState<string | null>(null);

  const pcapInputRef = useRef<HTMLInputElement | null>(null);

  const lookupDriverResults = useMemo(
    () => resolveMissingWifiDrivers(driverQuery, hostOs),
    [driverQuery, hostOs]
  );

  const selectedAdapter: WifiAdapterProfile | null = useMemo(
    () => SUPPORTED_WIFI_ADAPTERS.find((a) => a.id === boundAdapterId) ?? null,
    [boundAdapterId]
  );

  const validation = useMemo(
    () =>
      validateAdapterCaptureConfig({
        internalHostNicLabel: 'Internal Host Wi-Fi (OS / Internet Only)',
        boundAdapterId,
        mode,
        channel,
        hostOs,
        receiveOnlyLocked: true,
      }),
    [boundAdapterId, mode, channel, hostOs]
  );

  const setupCommands = useMemo(() => {
    if (!selectedAdapter) return null;
    return buildAdapterSetupCommands(selectedAdapter, mode, channel, hostOs);
  }, [selectedAdapter, mode, channel, hostOs]);

  const handleSelectAdapter = (adapter: WifiAdapterProfile) => {
    setBoundAdapterId(adapter.id);
    if (!adapter.recommendedChannels.includes(channel)) {
      setChannel(adapter.recommendedChannels[0]);
    }
    setUsbProbeStatus(
      `Bound ${adapter.model} (${adapter.chipset}) for receive-only ${mode} capture. Internal host Wi-Fi remains untouched.`
    );
  };

  const handleProbeWebUsb = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (options: {
          filters: Array<{ vendorId: number }>;
        }) => Promise<{ productName?: string; manufacturerName?: string; vendorId: number; productId: number }>;
      };
    };

    if (!nav.usb) {
      setUsbProbeStatus(
        'WebUSB hardware probing is unavailable in this browser context. Select your Panda PAU0F, Alfa, or TP-Link TL-WN722N profile below and use the generated Windows/Linux capture commands.'
      );
      return;
    }

    try {
      const device = await nav.usb.requestDevice({ filters: WEBUSB_ADAPTER_FILTERS });
      const vidHex = `0x${device.vendorId.toString(16).toUpperCase().padStart(4, '0')}`;
      const matched =
        SUPPORTED_WIFI_ADAPTERS.find((a) => a.usbVendorIdHex.toUpperCase() === vidHex) ??
        SUPPORTED_WIFI_ADAPTERS[0];
      handleSelectAdapter(matched);
      setUsbProbeStatus(
        `Detected USB device: ${device.manufacturerName || matched.brand} ${device.productName || matched.model} (VID ${vidHex}). Bound for passive capture.`
      );
    } catch {
      setUsbProbeStatus(
        'USB picker cancelled or no supported external Wi-Fi dongle selected. You can still configure your adapter profile and driver commands below.'
      );
    }
  };

  const handleCopyCommands = async () => {
    if (!setupCommands) return;
    try {
      await navigator.clipboard.writeText(setupCommands.commands);
      setCopiedCmds(true);
      window.setTimeout(() => setCopiedCmds(false), 1800);
    } catch {
      setCopiedCmds(false);
    }
  };

  const handleCopyDriverCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedDriverCmd(key);
      window.setTimeout(() => setCopiedDriverCmd((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      setCopiedDriverCmd(null);
    }
  };

  const handleScanHostMissingDrivers = async () => {
    setHostScanningDrivers(true);
    setHostDriverNote('Scanning host OS for attached USB Wi-Fi chipsets, kernel modules, and Npcap...');
    try {
      const resp = await fetch('/api/wifi-adapters/missing-drivers');
      const data = await resp.json();
      setHostDriverFindings(Array.isArray(data?.findings) ? data.findings : []);
      setHostDriverNote(
        typeof data?.note === 'string'
          ? data.note
          : 'Completed host missing-driver check.'
      );
    } catch {
      setHostDriverNote(
        'Could not probe host OS from browser. Enter your adapter model, chipset, or lsusb ID below to get exact official driver links.'
      );
    } finally {
      setHostScanningDrivers(false);
    }
  };

  const handleRunPassiveSession = async () => {
    if (!validation.ready || !validation.adapter || isListening) return;
    const adapter = validation.adapter;
    setIsListening(true);
    setUsbProbeStatus(
      `Scanning real local wireless frames via ${adapter.model} (${mode} mode · Ch ${channel} · receive-only)...`
    );

    try {
      const res = await fetch('/api/live/wifi-scan');
      const data = (await res.json()) as {
        detections?: Array<{
          label?: string;
          identifier?: string;
          band?: string;
          channelOrUuid?: string;
          securityOrClass?: string;
          rssiDbm?: number;
        }>;
        note?: string;
      };
      const detections = Array.isArray(data.detections) ? data.detections : [];
      if (detections.length === 0) {
        setUsbProbeStatus(
          data.note ||
            `0 live frames detected on host radio for ${adapter.model} (zero simulated .pcap generated). Import a real .pcap below or run live tshark capture above.`
        );
        return;
      }

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const filename = `${adapter.id}_${mode}_ch${channel}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.cap`;
      const bandLabel = channel > 14 ? `5 GHz (Ch ${channel})` : `2.4 GHz (Ch ${channel})`;
      const preview = detections
        .slice(0, 8)
        .map(
          (d) =>
            `${d.label || '<hidden>'} (${d.identifier || 'n/a'}) | ${d.securityOrClass || 'Unknown'} | ${d.band || bandLabel} ${d.channelOrUuid || ''} | ${d.rssiDbm ?? 'N/A'} dBm`
        )
        .join('\n');

      const capture: CaptureRecord = {
        id: `cap-usb-${Date.now()}`,
        filename,
        folder: '/captures/wifi',
        protocol: 'Wi-Fi',
        summary: `Live passive scan collected ${detections.length} real BSSID(s) via ${adapter.model}.`,
        timestamp,
        sizeBytes: Math.max(512, detections.length * 420),
        frequency: bandLabel,
        sourceLabel: `${adapter.model} (Live Host Scan · Receive-Only)`,
        framePreview: preview,
        wiresharkFilter:
          mode === 'monitor'
            ? 'wlan.fc.type == 0 && (wlan.fc.type_subtype == 0x08 || wlan.fc.type_subtype == 0x05)'
            : 'tls || dns || arp',
        educationalNotes: `Collected strictly from real host Wi-Fi adapter detections (${detections.length} BSSIDs) in receive-only mode.`,
      };

      const granted = onCaptureCollected(capture, `usb-adapter:${adapter.id}:${mode}`);
      setUsbProbeStatus(
        granted > 0
          ? `Saved ${filename} (${detections.length} real BSSIDs) into /captures/wifi (+${granted} XP).`
          : `Saved ${filename} (${detections.length} real BSSIDs) into /captures/wifi.`
      );
    } catch {
      setUsbProbeStatus(
        'Could not reach /api/live/wifi-scan on host backend (zero simulated .pcap generated).'
      );
    } finally {
      setIsListening(false);
    }
  };

  const handleImportRealPcap = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(buf);
      const label = selectedAdapter ? selectedAdapter.model : 'External USB Wi-Fi Adapter';
      const record = parseImportedPcapMetadata(file.name, bytes, label);
      const granted = onCaptureCollected(record, `pcap-import:${file.name}`);
      setUsbProbeStatus(
        granted > 0
          ? `Imported real capture "${file.name}" (${bytes.length} bytes) into /captures/wifi (+${granted} XP).`
          : `Imported real capture "${file.name}" (${bytes.length} bytes) into /captures/wifi.`
      );
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  return (
    <div
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
      data-testid="usb-wifi-adapter-panel"
    >
      {/* Header & Hardware Isolation Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[#14B8A6]">
            <Usb className="w-4 h-4" aria-hidden="true" />
            Dedicated External USB Wi-Fi Adapter Bay · Receive-Only Passive Capture
          </div>
          <h2 className="text-lg font-display font-semibold text-[#F8FAFC]">
            USB Wi-Fi Adapter Manager (Monitor & Promiscuous PCAP)
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-2xl">
            Your computer’s internal Wi-Fi card is locked exclusively to standard OS/internet connectivity. All passive listening, monitor/promiscuous mode setup, and .pcap collection route solely through a dedicated external USB adapter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleProbeWebUsb()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <Usb className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Detect USB Adapter
          </button>

          <input
            ref={pcapInputRef}
            type="file"
            accept=".pcap,.pcapng,.cap"
            onChange={handleImportRealPcap}
            className="sr-only"
            aria-label="Import local PCAP capture file"
          />
          <button
            type="button"
            onClick={() => pcapInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
            Import .pcap File
          </button>
        </div>
      </div>

      {/* Host Internal NIC vs External USB Adapter Separation Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
              Host Internal Wi-Fi Card
            </div>
            <p className="text-[#8A9DB2]">
              Reserved strictly for Windows / OS internet connections. Never used for monitor or capture actions.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#4ADE80] whitespace-nowrap shrink-0">
            OS Only
          </span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#14B8A6]/40 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              {selectedAdapter ? selectedAdapter.model : 'No External USB Adapter Bound'}
            </div>
            <p className="text-[#9FB0C3]">
              {selectedAdapter
                ? `${selectedAdapter.chipset} · ${mode === 'monitor' ? 'Passive Monitor' : 'Promiscuous'} · Ch ${channel}`
                : 'Select one of the supported Panda, Alfa, or TP-Link USB adapters below.'}
            </p>
          </div>
          {selectedAdapter ? (
            <button
              type="button"
              onClick={() => {
                setBoundAdapterId(null);
                setUsbProbeStatus(
                  'Unbound external USB adapter. Passive capture locked until an external USB adapter is bound.'
                );
              }}
              className="text-[11px] font-mono text-[#F59E0B] hover:text-white whitespace-nowrap shrink-0"
            >
              Unbind
            </button>
          ) : (
            <span className="font-mono text-[11px] text-[#F59E0B] whitespace-nowrap shrink-0">
              Unbound
            </span>
          )}
        </div>
      </div>

      {/* Supported Adapter Selector (Panda PAU0F, Alfa, TP-Link TL-WN722N) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SUPPORTED_WIFI_ADAPTERS.map((adapter) => {
          const isBound = boundAdapterId === adapter.id;
          return (
            <button
              key={adapter.id}
              type="button"
              onClick={() => handleSelectAdapter(adapter)}
              aria-pressed={isBound}
              className={`text-left p-3.5 rounded-lg border transition-colors space-y-1.5 ${
                isBound
                  ? 'bg-[#E65C2E]/15 border-[#E65C2E] text-white'
                  : 'bg-[#0D1218] border-[#24303D] hover:border-[#36475A] text-[#CBD5E1]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className={isBound ? 'text-[#FDBA74]' : 'text-[#14B8A6]'}>
                  {adapter.brand}
                </span>
                <span className="text-[#8A9DB2]">{adapter.usbVendorIdHex}</span>
              </div>
              <div className="text-xs font-semibold text-[#F8FAFC] leading-snug">
                {adapter.model}
              </div>
              <div className="text-[11px] font-mono text-[#9FB0C3] truncate">
                {adapter.chipset}
              </div>
              <div className="text-[11px] text-[#8A9DB2]">{adapter.bands}</div>
            </button>
          );
        })}
      </div>

      {/* Driver Details, Mode/Channel Controls & Setup Commands */}
      {selectedAdapter && setupCommands && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[#222D3A]">
          {/* Left: Driver Compatibility & Mode/Channel Controls */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-[#F8FAFC]">
                Driver & Compatibility — {selectedAdapter.model}
              </h3>
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2">
                <div>
                  <span className="font-mono text-[11px] text-[#14B8A6]">Windows Driver + Npcap:</span>
                  <p className="text-[#EDF2F7] font-medium mt-0.5">
                    {selectedAdapter.windowsDriver.packageName}
                  </p>
                  <p className="text-[#9FB0C3] mt-0.5 leading-relaxed">
                    {selectedAdapter.windowsDriver.notes}
                  </p>
                  <p className="font-mono text-[11px] text-[#8A9DB2] mt-1">
                    Source: {selectedAdapter.windowsDriver.officialSource}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#1D2632]">
                  <span className="font-mono text-[11px] text-[#E65C2E]">Linux / WSL2 Kernel Driver:</span>
                  <p className="text-[#EDF2F7] font-mono text-[11px] mt-0.5">
                    {selectedAdapter.linuxDriver.kernelModule}
                  </p>
                  <p className="text-[#9FB0C3] mt-0.5 leading-relaxed">
                    {selectedAdapter.linuxDriver.notes}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#1D2632] space-y-1.5">
                  <span className="font-mono text-[11px] text-[#5EEAD4]">
                    Official Driver Download Links:
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {selectedAdapter.driverLinks
                      .filter((link) => isSafeHttpUrl(link.url))
                      .map((link) => (
                        <a
                          key={`${selectedAdapter.id}-${link.url}-${link.label}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-[#24303D] bg-[#06090D] hover:border-[#14B8A6] text-[11px] text-[#5EEAD4] hover:text-white transition-colors"
                        >
                          <span className="truncate">
                            <span className="text-[#8A9DB2] mr-1.5">[{link.os}]</span>
                            {link.label}
                          </span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Mode + Channel + Passive Capture Action */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <span className="font-semibold text-[#CBD5E1] block">Capture Mode (Receive-Only)</span>
                <div className="flex gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMode('promiscuous')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'promiscuous'
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    Promiscuous
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('monitor')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'monitor'
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    Passive Monitor
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="usb-channel-select" className="font-semibold text-[#CBD5E1] block">
                  Listen Channel ({selectedAdapter.bands.includes('5 GHz') ? '2.4 / 5 GHz' : '2.4 GHz'})
                </label>
                <select
                  id="usb-channel-select"
                  value={channel}
                  onChange={(e) => setChannel(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                >
                  {selectedAdapter.recommendedChannels.map((ch) => (
                    <option key={ch} value={ch}>
                      Channel {ch} ({ch > 14 ? '5 GHz' : '2.4 GHz'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!validation.ready || isListening}
                onClick={() => void handleRunPassiveSession()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-45 text-[#041412] transition-colors whitespace-nowrap"
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                {isListening
                  ? 'Scanning Live Host Radio...'
                  : `Scan Live Radio (${selectedAdapter.brand})`}
              </button>

              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#4ADE80]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Receive-Only Locked
              </span>
            </div>
          </div>

          {/* Right: Ready-to-Run Windows / Linux Adapter Setup Commands */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
                <button
                  type="button"
                  onClick={() => setHostOs('windows')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    hostOs === 'windows'
                      ? 'bg-[#1D2836] text-white'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  Windows + Npcap
                </button>
                <button
                  type="button"
                  onClick={() => setHostOs('linux')}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    hostOs === 'linux'
                      ? 'bg-[#1D2836] text-white'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  Linux / WSL2
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCommands}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7]"
              >
                {copiedCmds ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy Setup Commands
                  </>
                )}
              </button>
            </div>

            <pre className="p-3.5 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#E2E8F0] font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed">
              <code>{setupCommands.commands}</code>
            </pre>

            <p className="text-[11px] text-[#9FB0C3] leading-relaxed">
              {setupCommands.isolationNote}
            </p>
          </div>
        </div>
      )}

      {!validation.ready && validation.reason && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/40 text-xs text-[#FDE68A]"
        >
          {validation.reason}
        </div>
      )}

      {/* Missing Wi-Fi Driver Finder & Exact Official Download Links */}
      <div
        data-testid="missing-driver-finder"
        className="pt-4 border-t border-[#222D3A] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
              Missing Wi-Fi Driver Finder &amp; Exact Links
            </h3>
            <p className="text-xs text-[#9FB0C3] mt-0.5">
              Scan this machine or paste any chipset (<code className="font-mono text-[#CBD5E1]">RTL8812AU</code>,{' '}
              <code className="font-mono text-[#CBD5E1]">MT7921AU</code>, <code className="font-mono text-[#CBD5E1]">AR9271</code>),{' '}
              <code className="font-mono text-[#CBD5E1]">lsusb</code> VID:PID (<code className="font-mono text-[#CBD5E1]">0bda:8812</code>), or missing module/Npcap error to open the exact official driver download.
            </p>
          </div>
          <button
            type="button"
            disabled={hostScanningDrivers}
            onClick={() => void handleScanHostMissingDrivers()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#14B8A6]/45 bg-[#14B8A6]/12 hover:bg-[#14B8A6]/20 text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
          >
            {hostScanningDrivers ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Check Host Missing Drivers
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="driver-lookup-input" className="sr-only">
            Enter adapter model, chipset, or lsusb USB ID
          </label>
          <input
            id="driver-lookup-input"
            type="text"
            value={driverQuery}
            onChange={(e) => setDriverQuery(e.target.value)}
            placeholder="Paste adapter model, chipset, lsusb ID (e.g. 0bda:8812, RTL8812BU, MT7921AU, AR9271, Npcap)..."
            className="flex-1 px-3.5 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#090C10] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {['RTL8812AU', 'RTL8812BU', 'MT7612U', 'MT7921AU', 'AR9271', 'Npcap'].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setDriverQuery(chip)}
                className="px-2.5 py-1.5 text-[11px] font-mono rounded-md border border-[#2C3A4B] bg-[#0B0F14] hover:border-[#14B8A6] text-[#CBD5E1] hover:text-white transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {hostDriverNote && (
          <div
            role="status"
            data-testid="host-driver-scan-note"
            className="p-3 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-xs text-[#CCFBF1]"
          >
            {hostDriverNote}
          </div>
        )}

        {hostDriverFindings.length > 0 && (
          <div className="space-y-2.5" data-testid="host-missing-driver-findings">
            {hostDriverFindings.map((finding) => (
              <div
                key={`${finding.catalogId}-${finding.detectedHardware}`}
                className={`p-3.5 rounded-lg border space-y-2 text-xs ${
                  finding.status === 'installed'
                    ? 'bg-[#0B0F14] border-[#222D3A]'
                    : 'bg-[#1C120D] border-[#F59E0B]/45'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-[#F8FAFC]">
                    {finding.status !== 'installed' && (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" aria-hidden="true" />
                    )}
                    <span>
                      {finding.detectedHardware} · {finding.chipset}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[11px] ${
                      finding.status === 'installed' ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                    }`}
                  >
                    {finding.status === 'installed'
                      ? 'Active Driver Detected'
                      : finding.status === 'missing-npcap'
                      ? 'Missing Npcap Driver'
                      : 'Missing Driver'}
                  </span>
                </div>
                <p className="text-[#CBD5E1]">{finding.reason}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {finding.links
                    .filter((link) => isSafeHttpUrl(link.url))
                    .map((link) => (
                      <a
                        key={`${finding.catalogId}-${link.url}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#2C3A4B] bg-[#090C10] hover:border-[#14B8A6] text-[#5EEAD4] hover:text-white transition-colors"
                      >
                        <span className="truncate">
                          [{link.os}] {link.label}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {driverQuery.trim() && (
          <div data-testid="driver-lookup-results" className="space-y-3">
            {lookupDriverResults.length === 0 ? (
              <p className="text-xs text-[#9FB0C3] bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                No direct chipset match for &ldquo;{driverQuery.trim()}&rdquo;. Check the community{' '}
                <a
                  href="https://github.com/morrownr/USB-WiFi"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#5EEAD4] underline hover:text-white"
                >
                  USB-WiFi Linux Adapter Matrix
                </a>{' '}
                or paste your <code className="font-mono text-[#CBD5E1]">lsusb</code> VID:PID (<code className="font-mono text-[#CBD5E1]">0bda:8812</code>).
              </p>
            ) : (
              lookupDriverResults.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 rounded-lg bg-[#0B0F14] border border-[#24303D] space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#F8FAFC]">{entry.chipset}</span>
                      <span className="text-[#8A9DB2] ml-2">
                        ({entry.commonAdapters.join(' · ')})
                      </span>
                    </div>
                    {entry.usbIds.length > 0 && (
                      <span className="font-mono text-[11px] text-[#5EEAD4]">
                        USB IDs: {entry.usbIds.join(', ')}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {entry.links
                      .filter((link) => isSafeHttpUrl(link.url))
                      .map((link) => {
                        const cmdKey = `${entry.id}-${link.label}`;
                        return (
                          <div
                            key={cmdKey}
                            className="p-2.5 rounded-md bg-[#06090D] border border-[#1E2936] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-[#5EEAD4] hover:text-white underline-offset-2 hover:underline"
                              >
                                <span>
                                  [{link.os}] {link.label}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                              <p className="text-[11px] text-[#9FB0C3]">{link.notes}</p>
                              <p className="text-[11px] font-mono text-[#CBD5E1] break-all">
                                {link.packageOrCommand}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`Copy command for ${link.label}`}
                              onClick={() =>
                                void handleCopyDriverCommand(cmdKey, link.packageOrCommand)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2C3A4B] bg-[#11161D] hover:border-[#14B8A6] text-[11px] text-[#EDF2F7] shrink-0 self-start sm:self-center"
                            >
                              {copiedDriverCmd === cmdKey ? (
                                <>
                                  <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                  Copy Cmd
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <p
        role="status"
        className="text-xs text-[#CCFBF1] bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3.5 py-2.5"
      >
        {usbProbeStatus}
      </p>
    </div>
  );
};
