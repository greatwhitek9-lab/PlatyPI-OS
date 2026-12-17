import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Copy,
  Cpu,
  Download,
  Radio,
  RefreshCw,
  Terminal,
  Usb,
  Waves,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import { downloadBinaryFile } from '../utils/browserDownload';
import { buildBlePcapBytes } from '../utils/heltecT114Logic';
import type { FusedGpsFix, FusedRfDetection } from '../utils/sensorFusionEngine';
import {
  buildUbertoothArgv,
  decodeBleLinkLayerHex,
  parseUbertoothBtleOutput,
  parseUbertoothRxOutput,
  parseUbertoothSpecanOutput,
  type UbertoothActionMode,
  type UbertoothAdvChannel,
  type UbertoothBlePacket,
  type UbertoothLapObservation,
  type UbertoothSpecanPoint,
  type UbertoothUtilInfo,
  UBERTOOTH_BOARD_SPECS,
  UBERTOOTH_UDEV_RULES,
  UBERTOOTH_USB_FILTERS,
  ubertoothPacketToFusedDetection,
  ubertoothPacketToHeltecFrame,
  validateSpecanBounds,
  validateUbertoothTargetMac,
} from '../utils/ubertoothEngine';

interface UbertoothOnePanelProps {
  onLoadHexPayload?: (hexPayload: string, sourceLabel: string) => void;
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
  onOpenDriversFlasher?: () => void;
  onOpenKaliCli?: (command?: string) => void;
  activeFusedGps?: FusedGpsFix | null;
  fusedDetectionCount?: number;
  onFusedBleDetection?: (detection: FusedRfDetection) => void;
  onEarnGuardedXp: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

type UbertoothPanelTab = 'ble-follow' | 'specan' | 'bt-lap' | 'll-dissector';

interface HostUbertoothStatus {
  hardwareAttached: boolean;
  binaries: Record<string, boolean>;
  utilInfo: UbertoothUtilInfo | null;
  note: string;
}

export const UbertoothOnePanel: React.FC<UbertoothOnePanelProps> = ({
  onLoadHexPayload,
  onCaptureCollected,
  onOpenDriversFlasher,
  onOpenKaliCli,
  activeFusedGps = null,
  fusedDetectionCount = 0,
  onFusedBleDetection,
  onEarnGuardedXp,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<UbertoothPanelTab>('ble-follow');
  const [advChannel, setAdvChannel] = useState<UbertoothAdvChannel>(37);
  const [bleCaptureMode, setBleCaptureMode] = useState<'ble-follow' | 'ble-promiscuous'>('ble-follow');
  const [targetMac, setTargetMac] = useState('');
  const [lowMhz, setLowMhz] = useState(2402);
  const [highMhz, setHighMhz] = useState(2480);
  const [webUsbDeviceLabel, setWebUsbDeviceLabel] = useState<string | null>(null);
  const [hostStatus, setHostStatus] = useState<HostUbertoothStatus>({
    hardwareAttached: false,
    binaries: {},
    utilInfo: null,
    note: 'Probing USB bus for Ubertooth One (1D50:6002)...',
  });
  const [statusMessage, setStatusMessage] = useState(
    'Ubertooth One (1D50:6002 / DFU 1D50:6003) accepted on PlatyPiOS. Attach via USB or WebUSB to run live BLE/BT/SpecAn actions.'
  );
  const [isRunning, setIsRunning] = useState(false);

  // Parsed real hardware or operator-ingested logs (zero emulation: starts empty)
  const [blePackets, setBlePackets] = useState<UbertoothBlePacket[]>([]);
  const [lapObservations, setLapObservations] = useState<UbertoothLapObservation[]>([]);
  const [specanPoints, setSpecanPoints] = useState<UbertoothSpecanPoint[]>([]);
  const [rawLogInput, setRawLogInput] = useState('');
  const [llHexInput, setLlHexInput] = useState('');
  const [copiedRule, setCopiedRule] = useState(false);

  const probeHostUbertooth = async (awardXp = false) => {
    try {
      const res = await fetch('/api/live/ubertooth/status');
      const data = (await res.json()) as {
        hardwareAttached?: boolean;
        binaries?: Record<string, boolean>;
        utilInfo?: UbertoothUtilInfo | null;
        note?: string;
      };
      setHostStatus({
        hardwareAttached: Boolean(data.hardwareAttached),
        binaries: data.binaries ?? {},
        utilInfo: data.utilInfo ?? null,
        note: data.note ?? 'Ubertooth status probe complete.',
      });
      if (data.note) setStatusMessage(data.note);
      if (awardXp) {
        onEarnGuardedXp(
          'ubertooth:probe',
          10,
          'cooldown',
          'Probed Ubertooth One USB & toolchain readiness with Koalagotchi (+10 XP).',
          45_000
        );
      }
    } catch {
      setHostStatus({
        hardwareAttached: false,
        binaries: {},
        utilInfo: null,
        note: 'Backend unreachable — WebUSB attachment & offline log dissection remain ready.',
      });
    }
  };

  useEffect(() => {
    void probeHostUbertooth(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAttachWebUsb = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (options: {
          filters: Array<{ vendorId: number; productId: number }>;
        }) => Promise<{
          vendorId: number;
          productId: number;
          productName?: string;
          manufacturerName?: string;
          serialNumber?: string;
        }>;
      };
    };

    if (!nav.usb) {
      setStatusMessage(
        'WebUSB unavailable in this browser/webview. Use Linux USB / Pi 5 / Kali CLI or Android APK USB OTG (1D50:6002).'
      );
      return;
    }

    try {
      const dev = await nav.usb.requestDevice({
        filters: UBERTOOTH_USB_FILTERS.map((f) => ({
          vendorId: f.vendorId,
          productId: f.productId,
        })),
      });
      const vidHex = dev.vendorId.toString(16).padStart(4, '0');
      const pidHex = dev.productId.toString(16).padStart(4, '0');
      const label = `${dev.productName || 'Ubertooth One'} (${vidHex}:${pidHex})`;
      setWebUsbDeviceLabel(label);
      setStatusMessage(
        `Attached Ubertooth USB device: ${label}${dev.serialNumber ? ` · SN ${dev.serialNumber}` : ''}.`
      );
      onEarnGuardedXp(
        'ubertooth:attach-usb',
        20,
        'one-time',
        'Attached Great Scott Gadgets Ubertooth One via WebUSB (+20 XP one-time).'
      );
    } catch {
      setStatusMessage('WebUSB picker cancelled or no Ubertooth One selected.');
    }
  };

  const activeCliPreview = useMemo(() => {
    const action: UbertoothActionMode =
      activeSubTab === 'specan'
        ? 'specan-sweep'
        : activeSubTab === 'bt-lap'
          ? 'bt-lap-survey'
          : bleCaptureMode;
    return buildUbertoothArgv({
      action,
      advChannel,
      targetMac,
      lowMhz,
      highMhz,
    }).commandLine;
  }, [activeSubTab, bleCaptureMode, advChannel, targetMac, lowMhz, highMhz]);

  const handleRunHostAction = async (action: UbertoothActionMode) => {
    if (action === 'ble-follow' || action === 'ble-promiscuous') {
      const macCheck = validateUbertoothTargetMac(targetMac);
      if (!macCheck.valid) {
        setStatusMessage(macCheck.error ?? 'Invalid MAC filter.');
        return;
      }
    }
    if (action === 'specan-sweep') {
      const bounds = validateSpecanBounds(lowMhz, highMhz);
      if (!bounds.valid) {
        setStatusMessage(bounds.error ?? 'Invalid SpecAn frequency bounds.');
        return;
      }
    }

    setIsRunning(true);
    try {
      const res = await fetch('/api/live/ubertooth/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          advChannel,
          targetMac,
          lowMhz,
          highMhz,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        commandLine?: string;
        stdout?: string;
        stderr?: string;
        utilInfo?: UbertoothUtilInfo | null;
        blePackets?: UbertoothBlePacket[];
        btObservations?: UbertoothLapObservation[];
        specanPoints?: UbertoothSpecanPoint[];
        error?: string;
      };

      if (data.utilInfo) {
        setHostStatus((prev) => ({ ...prev, utilInfo: data.utilInfo ?? null }));
      }

      if (!data.ok) {
        setStatusMessage(data.stderr || data.error || 'Ubertooth host command requires attached hardware.');
        return;
      }

      if (Array.isArray(data.blePackets) && data.blePackets.length > 0) {
        setBlePackets((prev) => [...data.blePackets!, ...prev].slice(0, 120));
        if (onFusedBleDetection) {
          for (const pkt of data.blePackets) {
            onFusedBleDetection(ubertoothPacketToFusedDetection(pkt, activeFusedGps));
          }
        }
      }
      if (Array.isArray(data.btObservations) && data.btObservations.length > 0) {
        setLapObservations((prev) => [...data.btObservations!, ...prev].slice(0, 120));
      }
      if (Array.isArray(data.specanPoints) && data.specanPoints.length > 0) {
        setSpecanPoints(data.specanPoints);
      }

      const rawCombined = [data.stdout, data.stderr].filter(Boolean).join('\n').trim();
      if (rawCombined) {
        setRawLogInput(rawCombined);
      }
      setStatusMessage(
        `Executed ${data.commandLine || action}: ${(data.blePackets?.length ?? 0) + (data.btObservations?.length ?? 0) + (data.specanPoints?.length ?? 0)} live record(s) parsed.`
      );
      onEarnGuardedXp(
        `ubertooth:run:${action}`,
        18,
        'cooldown',
        `Ran real Ubertooth One ${action} telemetry capture (+18 XP).`,
        45_000
      );
    } catch {
      setStatusMessage('Failed to reach Ubertooth host API.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleIngestOperatorLog = () => {
    const trimmed = rawLogInput.trim();
    if (!trimmed) {
      setStatusMessage('Paste real ubertooth-btle, ubertooth-rx, or ubertooth-specan output first.');
      return;
    }

    if (activeSubTab === 'specan') {
      const pts = parseUbertoothSpecanOutput(trimmed);
      if (pts.length === 0) {
        setStatusMessage('No frequency RSSI rows matched. Expected lines like "2402 MHz: -58 dBm".');
        return;
      }
      setSpecanPoints(pts);
      setStatusMessage(`Parsed ${pts.length} real 2.4 GHz SpecAn bins across ${pts[0].freqMhz}–${pts[pts.length - 1].freqMhz} MHz.`);
      return;
    }

    if (activeSubTab === 'bt-lap') {
      const obs = parseUbertoothRxOutput(trimmed);
      if (obs.length === 0) {
        setStatusMessage('No Classic BT LAP/UAP lines matched. Expected "systime=... ch=... LAP=... UAP=...".');
        return;
      }
      setLapObservations((prev) => [...obs, ...prev].slice(0, 120));
      setStatusMessage(`Parsed ${obs.length} Classic Bluetooth LAP/UAP observation(s).`);
      return;
    }

    const pkts = parseUbertoothBtleOutput(trimmed);
    if (pkts.length === 0) {
      setStatusMessage('No BLE packets parsed from pasted ubertooth-btle output.');
      return;
    }
    setBlePackets((prev) => [...pkts, ...prev].slice(0, 120));
    if (onFusedBleDetection) {
      for (const pkt of pkts) {
        onFusedBleDetection(ubertoothPacketToFusedDetection(pkt, activeFusedGps));
      }
    }
    setStatusMessage(`Parsed ${pkts.length} real BLE Link-Layer packet(s) and pushed into Sensor Fusion.`);
    onEarnGuardedXp(
      'ubertooth:ingest-log',
      14,
      'cooldown',
      `Decoded ${pkts.length} Ubertooth BLE LL capture(s) (+14 XP).`,
      45_000
    );
  };

  const handleExportBlePcap = () => {
    if (blePackets.length === 0) {
      setStatusMessage('0 BLE packets captured yet. Run ubertooth-btle or ingest real capture output first.');
      return;
    }
    const frames = blePackets.map(ubertoothPacketToHeltecFrame);
    const pcapBytes = buildBlePcapBytes(frames);
    downloadBinaryFile(pcapBytes, 'ubertooth_one_ble_ll.pcap', 'application/vnd.tcpdump.pcap');

    if (onCaptureCollected) {
      const lead = blePackets[0];
      onCaptureCollected(
        {
          id: `ubertooth-pcap-${Date.now()}`,
          filename: 'ubertooth_one_ble_ll.pcap',
          folder: '/captures/ble',
          protocol: 'BLE',
          summary: `Ubertooth One BLE Link-Layer DLT 256 capture (${blePackets.length} PDU(s), lead ${lead.mac}, ${lead.pduType}).`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          sizeBytes: pcapBytes.byteLength,
          frequency: `${lead.freqMhz} MHz (Adv CH ${lead.channel})`,
          sourceLabel: 'Ubertooth One 1D50:6002',
          framePreview: lead.payloadHex || `${lead.mac} · ${lead.pduType}`,
          wiresharkFilter: 'btle',
          educationalNotes:
            'Captured from Great Scott Gadgets Ubertooth One using DLT_BLUETOOTH_LE_LL_WITH_PHDR (DLT 256).',
        },
        'ubertooth-one-pcap'
      );
    }
    setStatusMessage(`Exported ${blePackets.length} BLE Link-Layer packet(s) as Wireshark DLT 256 (.pcap).`);
  };

  const decodedLinkLayer = useMemo(() => decodeBleLinkLayerHex(llHexInput), [llHexInput]);
  const binariesReadyCount = Object.values(hostStatus.binaries).filter(Boolean).length;

  return (
    <div
      data-testid="ubertooth-one-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Radio className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Ubertooth One (1D50:6002) · Accepted 2.4 GHz BLE &amp; Classic BT Lab
            </h2>
            <span className="font-mono text-[11px] text-[#5EEAD4]">
              CC2400 · DLT 256/255
            </span>
          </div>
          <p className="text-xs text-[#9FB0C3]">
            Hardware functions for Great Scott Gadgets Ubertooth One: BLE Ch 37/38/39 connection following, 2.4 GHz ISM spectrum analyzer, Classic BT LAP/UAP survey, and BLE LL hex dissection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="ubertooth-webusb-btn"
            onClick={handleAttachWebUsb}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] transition-colors"
          >
            <Usb className="w-3.5 h-3.5" aria-hidden="true" />
            Attach Ubertooth (WebUSB)
          </button>
          <button
            type="button"
            data-testid="ubertooth-probe-btn"
            onClick={() => void probeHostUbertooth(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
            Probe USB &amp; Firmware
          </button>
          {onOpenKaliCli && (
            <button
              type="button"
              onClick={() => onOpenKaliCli(activeCliPreview)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC] transition-colors"
            >
              <Terminal className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
              Open in Kali CLI
            </button>
          )}
        </div>
      </div>

      {/* 3 Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#8A9DB2]">Accepted USB Hardware</span>
            <span
              className={`font-mono text-[11px] font-semibold ${
                hostStatus.hardwareAttached || webUsbDeviceLabel ? 'text-[#4ADE80]' : 'text-[#F59E0B]'
              }`}
            >
              {hostStatus.hardwareAttached || webUsbDeviceLabel ? 'Attached' : 'Accepted / Standby'}
            </span>
          </div>
          <p className="font-mono text-[#F8FAFC] font-semibold truncate">
            {webUsbDeviceLabel || (hostStatus.hardwareAttached ? 'Ubertooth One (1D50:6002)' : 'VID 1D50 · PID 6002 / DFU 6003')}
          </p>
          <p className="text-[11px] text-[#9FB0C3]">
            Linux udev + Android OTG + WebUSB filter active
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#8A9DB2]">Host Tools &amp; Firmware</span>
            <span className="font-mono text-[11px] text-[#5EEAD4]">
              {binariesReadyCount}/4 CLI Bins
            </span>
          </div>
          <p className="font-mono text-[#F8FAFC] font-semibold truncate">
            {hostStatus.utilInfo?.firmwareVersion || UBERTOOTH_BOARD_SPECS.rfChip}
          </p>
          <p className="text-[11px] text-[#9FB0C3] truncate">
            {hostStatus.utilInfo?.serialNumber
              ? `Serial: ${hostStatus.utilInfo.serialNumber}`
              : 'Package: ubertooth + libbtbb1 (Pi 5 / Kali)'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#8A9DB2]">Captured Telemetry</span>
            <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums">
              {fusedDetectionCount} Fused Bus
            </span>
          </div>
          <p className="font-mono text-[#F8FAFC] font-semibold tabular-nums">
            {blePackets.length} BLE PDUs · {lapObservations.length} LAPs · {specanPoints.length} SpecAn
          </p>
          <p className="text-[11px] text-[#9FB0C3]">
            Wireshark DLT 256 Export &amp; GATT Hex Ready
          </p>
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div
        role="tablist"
        aria-label="Ubertooth One Specialty Modes"
        className="flex flex-wrap gap-1.5 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg"
      >
        {(
          [
            ['ble-follow', 'BLE Follow (ubertooth-btle)', Bluetooth],
            ['specan', '2.4 GHz SpecAn (ubertooth-specan)', Waves],
            ['bt-lap', 'Classic BT LAP/UAP (ubertooth-rx)', Activity],
            ['ll-dissector', 'BLE LL PDU Dissector & udev', Cpu],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeSubTab === id}
            data-testid={`ubertooth-tab-${id}`}
            onClick={() => setActiveSubTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === id
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Status Banner */}
      <p role="status" className="text-xs text-[#CBD5E1] bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3.5 py-2">
        {statusMessage}
      </p>

      {/* TAB 1: BLE Follow & Promiscuous */}
      {activeSubTab === 'ble-follow' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
              <label htmlFor="ut-adv-ch" className="text-[11px] text-[#8A9DB2] block">
                BLE Advertising Channel
              </label>
              <select
                id="ut-adv-ch"
                value={advChannel}
                onChange={(e) => setAdvChannel(Number(e.target.value) as UbertoothAdvChannel)}
                className="w-full px-2.5 py-1.5 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
              >
                <option value={37}>Channel 37 (2402 MHz)</option>
                <option value={38}>Channel 38 (2426 MHz)</option>
                <option value={39}>Channel 39 (2480 MHz)</option>
              </select>
            </div>

            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
              <label htmlFor="ut-ble-mode" className="text-[11px] text-[#8A9DB2] block">
                Capture Mode
              </label>
              <select
                id="ut-ble-mode"
                value={bleCaptureMode}
                onChange={(e) =>
                  setBleCaptureMode(e.target.value as 'ble-follow' | 'ble-promiscuous')
                }
                className="w-full px-2.5 py-1.5 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
              >
                <option value="ble-follow">Follow Connections (-f)</option>
                <option value="ble-promiscuous">Promiscuous Mode (-p)</option>
              </select>
            </div>

            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
              <label htmlFor="ut-target-mac" className="text-[11px] text-[#8A9DB2] block">
                Optional Target MAC Filter (-t)
              </label>
              <input
                id="ut-target-mac"
                type="text"
                value={targetMac}
                onChange={(e) => setTargetMac(e.target.value)}
                placeholder="AA:BB:CC:11:22:33"
                className="w-full px-2.5 py-1.5 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] font-mono text-xs"
              />
            </div>

            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex flex-col justify-between gap-2">
              <span className="text-[11px] text-[#8A9DB2]">Hardware Action</span>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void handleRunHostAction(bleCaptureMode)}
                className="w-full py-1.5 px-3 rounded-md bg-[#E65C2E] hover:bg-[#D14D20] text-white font-semibold disabled:opacity-60"
              >
                {isRunning ? 'Capturing...' : 'Run ubertooth-btle'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3.5 py-2 text-xs">
            <code className="font-mono text-[#5EEAD4]">{activeCliPreview}</code>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportBlePcap}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC] font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Export DLT 256 .pcap
              </button>
              <button
                type="button"
                onClick={() => void handleRunHostAction('reset')}
                className="px-2.5 py-1 rounded bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
              >
                Reset Radio (-r)
              </button>
            </div>
          </div>

          {/* Real Output / Capture Log Table */}
          <div className="overflow-x-auto border border-[#222D3A] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                  <th className="py-2 px-3">Ch / MHz</th>
                  <th className="py-2 px-3">PDU / AA</th>
                  <th className="py-2 px-3">Device &amp; MAC</th>
                  <th className="py-2 px-3">Service</th>
                  <th className="py-2 px-3">RSSI</th>
                  <th className="py-2 px-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D]">
                {blePackets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-5 px-4 text-center text-[#8A9DB2]">
                      0 BLE Link-Layer packets captured yet (zero emulation). Run <code className="font-mono text-[#CBD5E1]">ubertooth-btle</code> with hardware connected or paste captured CLI output below.
                    </td>
                  </tr>
                ) : (
                  blePackets.slice(0, 20).map((pkt) => (
                    <tr key={pkt.id} className="hover:bg-[#151D27]">
                      <td className="py-2 px-3 font-mono text-[#5EEAD4]">
                        CH {pkt.channel} ({pkt.freqMhz})
                      </td>
                      <td className="py-2 px-3 font-mono text-[#CBD5E1]">
                        {pkt.pduType} · {pkt.accessAddress}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-[#F8FAFC]">{pkt.deviceName}</div>
                        <div className="font-mono text-[11px] text-[#9FB0C3]">{pkt.mac}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[#CBD5E1]">{pkt.serviceUuid}</td>
                      <td className="py-2 px-3 font-mono text-[#F59E0B] tabular-nums">{pkt.rssiDbm} dBm</td>
                      <td className="py-2 px-3 space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setLlHexInput(pkt.payloadHex);
                            setActiveSubTab('ll-dissector');
                          }}
                          className="text-[#14B8A6] hover:underline font-medium"
                        >
                          Dissect LL
                        </button>
                        {onLoadHexPayload && pkt.payloadHex && (
                          <button
                            type="button"
                            onClick={() => onLoadHexPayload(pkt.payloadHex, `Ubertooth ${pkt.mac}`)}
                            className="text-[#38BDF8] hover:underline font-medium"
                          >
                            GATT Decoder
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: 2.4 GHz Spectrum Analyzer */}
      {activeSubTab === 'specan' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
              <label htmlFor="ut-low-mhz" className="text-[11px] text-[#8A9DB2] block">
                Low Frequency (MHz)
              </label>
              <input
                id="ut-low-mhz"
                type="number"
                min={2400}
                max={2484}
                value={lowMhz}
                onChange={(e) => setLowMhz(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] font-mono"
              />
            </div>
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
              <label htmlFor="ut-high-mhz" className="text-[11px] text-[#8A9DB2] block">
                High Frequency (MHz)
              </label>
              <input
                id="ut-high-mhz"
                type="number"
                min={2401}
                max={2485}
                value={highMhz}
                onChange={(e) => setHighMhz(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] font-mono"
              />
            </div>
            <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex flex-col justify-between gap-2">
              <span className="text-[11px] text-[#8A9DB2]">CC2400 Sweep</span>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void handleRunHostAction('specan-sweep')}
                className="w-full py-1.5 px-3 rounded-md bg-[#E65C2E] hover:bg-[#D14D20] text-white font-semibold disabled:opacity-60"
              >
                {isRunning ? 'Sweeping...' : 'Run ubertooth-specan'}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F8FAFC]">
                2.4 GHz ISM Energy vs. Wi-Fi &amp; BLE Channel Coexistence
              </span>
              <span className="font-mono text-[#8A9DB2]">{specanPoints.length} bins</span>
            </div>
            {specanPoints.length === 0 ? (
              <p className="text-xs text-[#8A9DB2] py-4 text-center">
                No spectrum bins captured yet. Connect Ubertooth One and run <code className="font-mono text-[#CBD5E1]">ubertooth-specan -l {lowMhz} -u {highMhz}</code> or paste sweep output below.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {specanPoints.map((pt) => {
                  const pct = Math.max(5, Math.min(100, Math.round(((pt.rssiDbm + 100) / 70) * 100)));
                  return (
                    <div key={pt.freqMhz} className="grid grid-cols-12 items-center gap-2 text-[11px] font-mono">
                      <span className="col-span-2 text-[#F8FAFC]">{pt.freqMhz} MHz</span>
                      <div className="col-span-5 h-2.5 rounded bg-[#161E28] overflow-hidden">
                        <div
                          className={`h-full ${pt.bleChannel?.includes('ADV') ? 'bg-[#14B8A6]' : 'bg-[#E65C2E]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="col-span-2 text-[#F59E0B] tabular-nums">{pt.rssiDbm} dBm</span>
                      <span className="col-span-3 text-[#9FB0C3] truncate">
                        {pt.bleChannel || pt.wifiOverlap}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Classic BT LAP/UAP Survey */}
      {activeSubTab === 'bt-lap' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 text-xs">
            <div>
              <p className="font-semibold text-[#F8FAFC]">Classic Bluetooth BR/EDR LAP &amp; UAP Recovery</p>
              <p className="text-[#9FB0C3]">
                Identifies lower/upper address parts from hopping Classic Bluetooth piconets using <code className="font-mono text-[#5EEAD4]">ubertooth-rx -z</code>.
              </p>
            </div>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handleRunHostAction('bt-lap-survey')}
              className="px-3.5 py-2 rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white font-semibold disabled:opacity-60"
            >
              {isRunning ? 'Surveying...' : 'Run ubertooth-rx -z'}
            </button>
          </div>

          <div className="overflow-x-auto border border-[#222D3A] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                  <th className="py-2 px-3">LAP (24-bit)</th>
                  <th className="py-2 px-3">UAP (8-bit)</th>
                  <th className="py-2 px-3">Channel</th>
                  <th className="py-2 px-3">SNR / Signal</th>
                  <th className="py-2 px-3">CLK Offset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D]">
                {lapObservations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-5 px-4 text-center text-[#8A9DB2]">
                      0 Classic BT LAPs observed yet (zero emulation).
                    </td>
                  </tr>
                ) : (
                  lapObservations.map((obs) => (
                    <tr key={obs.id} className="hover:bg-[#151D27] font-mono">
                      <td className="py-2 px-3 text-[#5EEAD4] font-semibold">{obs.lap}</td>
                      <td className="py-2 px-3 text-[#F8FAFC]">{obs.uap ?? 'Pending'}</td>
                      <td className="py-2 px-3 text-[#CBD5E1]">{obs.channel ?? '—'}</td>
                      <td className="py-2 px-3 text-[#F59E0B]">
                        {obs.snrDb !== null ? `${obs.snrDb} dB` : '—'}{' '}
                        {obs.signalDbm !== null ? `(${obs.signalDbm} dBm)` : ''}
                      </td>
                      <td className="py-2 px-3 text-[#9FB0C3]">{obs.clkOffset ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: BLE LL PDU Hex Dissector & udev Setup */}
      {activeSubTab === 'll-dissector' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-7 p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ut-ll-hex" className="font-semibold text-[#F8FAFC]">
                Raw BLE Link-Layer PDU Hex Dissector
              </label>
              <span className="font-mono text-[11px] text-[#8A9DB2]">
                AA {UBERTOOTH_BOARD_SPECS.bleAdvertisingAccessAddress}
              </span>
            </div>
            <input
              id="ut-ll-hex"
              type="text"
              value={llHexInput}
              onChange={(e) => setLlHexInput(e.target.value)}
              placeholder="Paste captured BLE LL hex bytes (e.g. from ubertooth-btle or Wireshark DLT 256)..."
              className="w-full px-3 py-2 rounded-lg bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] font-mono text-xs"
            />
            {!decodedLinkLayer.valid ? (
              <p className="text-[#9FB0C3]">
                {decodedLinkLayer.error || 'Enter raw BLE PDU hex bytes above or click "Dissect LL" on any captured packet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  <div className="p-2 rounded bg-[#11161D] border border-[#222D3A]">
                    <span className="text-[#8A9DB2] block">PDU Type</span>
                    <span className="text-[#5EEAD4] font-semibold">{decodedLinkLayer.pduTypeName}</span>
                  </div>
                  <div className="p-2 rounded bg-[#11161D] border border-[#222D3A]">
                    <span className="text-[#8A9DB2] block">Access Addr</span>
                    <span className="text-[#F8FAFC]">{decodedLinkLayer.accessAddressHex ?? 'PDU Only'}</span>
                  </div>
                  <div className="p-2 rounded bg-[#11161D] border border-[#222D3A]">
                    <span className="text-[#8A9DB2] block">AdvA MAC</span>
                    <span className="text-[#F8FAFC]">{decodedLinkLayer.advertiserMac ?? '—'}</span>
                  </div>
                  <div className="p-2 rounded bg-[#11161D] border border-[#222D3A]">
                    <span className="text-[#8A9DB2] block">Local Name</span>
                    <span className="text-[#4ADE80]">{decodedLinkLayer.localName ?? 'Unnamed'}</span>
                  </div>
                </div>
                {decodedLinkLayer.adStructures.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-[#8A9DB2]">AD TLV Structures</p>
                    {decodedLinkLayer.adStructures.map((ad, idx) => (
                      <div
                        key={`${ad.typeHex}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#11161D] border border-[#222D3A] font-mono text-[11px]"
                      >
                        <span className="text-[#38BDF8]">
                          {ad.typeHex} ({ad.typeName})
                        </span>
                        <span className="text-[#CBD5E1]">{ad.decoded}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#F8FAFC]">Linux / Pi 5 udev &amp; Package Setup</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(UBERTOOTH_UDEV_RULES);
                  setCopiedRule(true);
                  setTimeout(() => setCopiedRule(false), 1800);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[#5EEAD4] hover:underline"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                {copiedRule ? 'Copied Rules' : 'Copy udev Rules'}
              </button>
            </div>
            <pre className="p-2.5 rounded bg-[#11161D] border border-[#222D3A] font-mono text-[10px] text-[#CBD5E1] overflow-x-auto whitespace-pre-wrap">
              {UBERTOOTH_UDEV_RULES}
            </pre>
            {onOpenDriversFlasher && (
              <button
                type="button"
                onClick={onOpenDriversFlasher}
                className="w-full py-2 px-3 rounded-lg bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC] font-semibold"
              >
                Open Hardware Driver Center (Ubertooth &amp; Zadig/WinUSB)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Operator Capture / Log Ingest Box (Always accessible on live tabs) */}
      {activeSubTab !== 'll-dissector' && (
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ut-log-ingest" className="font-semibold text-[#F8FAFC]">
              Ingest Real Host Capture Output (<span className="font-mono text-[#5EEAD4]">ubertooth-btle / rx / specan</span>)
            </label>
            <button
              type="button"
              onClick={handleIngestOperatorLog}
              className="px-3 py-1 rounded bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#5EEAD4] font-semibold"
            >
              Parse &amp; Fuse Output
            </button>
          </div>
          <textarea
            id="ut-log-ingest"
            rows={3}
            value={rawLogInput}
            onChange={(e) => setRawLogInput(e.target.value)}
            placeholder="Paste real stdout from ubertooth-btle, ubertooth-rx -z, or ubertooth-specan..."
            className="w-full px-3 py-2 rounded bg-[#11161D] border border-[#2D3B4B] text-[#CBD5E1] font-mono text-[11px]"
          />
        </div>
      )}
    </div>
  );
};
