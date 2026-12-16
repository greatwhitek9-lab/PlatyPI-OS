import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Cpu,
  Download,
  MapPin,
  Play,
  Radio,
  Send,
  ShieldCheck,
  Square,
  Terminal,
  Usb,
} from 'lucide-react';
import { CaptureRecord } from '../data/seedData';
import { downloadBinaryFile } from '../utils/browserDownload';
import {
  BLE_CHANNEL_FREQ_MHZ,
  buildBlePcapBytes,
  buildHeltecControlCommand,
  buildHeltecSetupCommands,
  HELTEC_FIRMWARE_PROFILES,
  HELTEC_T114_BOARD_SPECS,
  HELTEC_USB_FILTERS,
  HeltecBleChannel,
  HeltecBleFrame,
  HeltecBlePhy,
  HeltecControlAction,
  HeltecFirmwareProfileId,
  HeltecGpsFix,
  HeltecHostOs,
  parseHeltecGpsTelemetryLine,
  parseHeltecSerialTelemetryLine,
  validateHeltecBleConfig,
} from '../utils/heltecT114Logic';
import { classifyRealSignalDevice } from '../utils/liveSignalEngine';
import {
  FusedGpsFix,
  FusedRfDetection,
  heltecFrameToFusedDetection,
  heltecGpsToFusedGps,
} from '../utils/sensorFusionEngine';
import {
  DEFAULT_T114_ADAPTER_STATE,
  normalizeT114AdapterState,
  PLATYPI_T114_ADAPTER_STORAGE_KEY,
  T114_UF2_FIRMWARE_CATALOG,
  type T114ExternalBleAdapterState,
} from '../utils/t114Uf2FlasherEngine';

interface HeltecT114BlePanelProps {
  onLoadHexPayload: (hexPayload: string, sourceLabel: string) => void;
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
  onOpenDriversFlasher?: () => void;
  activeFusedGps?: FusedGpsFix | null;
  fusedDetectionCount?: number;
  onFusedBleFrame?: (detection: FusedRfDetection) => void;
  onFusedGpsFix?: (fix: FusedGpsFix) => void;
  onEarnGuardedXp: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

interface ConsoleEntry {
  id: string;
  time: string;
  direction: 'TX' | 'RX' | 'SYS';
  text: string;
}

function nowStamp(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatSpacedHex(hex: string): string {
  return hex.replace(/(.{2})/g, '$1 ').trim();
}

export const HeltecT114BlePanel: React.FC<HeltecT114BlePanelProps> = ({
  onLoadHexPayload,
  onCaptureCollected,
  onOpenDriversFlasher,
  activeFusedGps = null,
  fusedDetectionCount = 0,
  onFusedBleFrame,
  onFusedGpsFix,
  onEarnGuardedXp,
}) => {
  const [profileId, setProfileId] = useState<HeltecFirmwareProfileId>('platypus-ble-adapter');
  const [channel, setChannel] = useState<HeltecBleChannel>('all');
  const [phy, setPhy] = useState<HeltecBlePhy>('1M');
  const [rssiFloorDbm, setRssiFloorDbm] = useState<number>(-92);
  const [hostOs, setHostOs] = useState<HeltecHostOs>('windows');
  const [portHint, setPortHint] = useState<string>('COM7');

  const [serialConnected, setSerialConnected] = useState(false);
  const [bleCompanionConnected, setBleCompanionConnected] = useState(false);
  const [connectedHardwareLabel, setConnectedHardwareLabel] = useState(
    'Disconnected · Plug in Heltec T114 v2 over USB-C / OTG or pair BLE Companion (Zero Emulation)'
  );
  const [isSweeping, setIsSweeping] = useState(false);
  // STRICT ZERO EMULATION: Only real USB-C serial / BLE Companion / operator-ingested lines appear here
  const [frames, setFrames] = useState<HeltecBleFrame[]>([]);
  const [lastT114Gps, setLastT114Gps] = useState<HeltecGpsFix | null>(null);
  const [rawTelemetryInput, setRawTelemetryInput] = useState('');
  const [consoleLog, setConsoleLog] = useState<ConsoleEntry[]>([
    {
      id: 'init-1',
      time: nowStamp(),
      direction: 'SYS',
      text: 'Heltec Mesh Node T114 v2 (nRF52840) ready for Platypus & NaughtyPlatypusCompanion firmware. Connect via USB-C/OTG or BLE Companion to stream passive BLE + L76K GPS into Multi-Source Sensor Fusion.',
    },
  ]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState('');
  const [boundAdapter, setBoundAdapter] = useState<T114ExternalBleAdapterState>(() => {
    if (typeof window === 'undefined') return { ...DEFAULT_T114_ADAPTER_STATE };
    try {
      const raw = window.localStorage.getItem(PLATYPI_T114_ADAPTER_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_T114_ADAPTER_STATE };
      return normalizeT114AdapterState(JSON.parse(raw) as Partial<T114ExternalBleAdapterState>);
    } catch {
      return { ...DEFAULT_T114_ADAPTER_STATE };
    }
  });

  useEffect(() => {
    if (boundAdapter.bound) {
      setProfileId(T114_UF2_FIRMWARE_CATALOG[boundAdapter.activeFlavor].linkedProfileId);
    }
  }, [boundAdapter.bound, boundAdapter.activeFlavor]);

  const serialPortRef = useRef<SerialPortLike | null>(null);
  const serialReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const profileIdRef = useRef<HeltecFirmwareProfileId>(profileId);
  profileIdRef.current = profileId;
  const activeFusedGpsRef = useRef<FusedGpsFix | null>(activeFusedGps);
  activeFusedGpsRef.current = activeFusedGps;

  const profile = HELTEC_FIRMWARE_PROFILES[profileId];

  const validation = useMemo(
    () =>
      validateHeltecBleConfig({
        profileId,
        channel,
        phy,
        hostInternalBtIsolated: true,
        policyMode: 'receive-only',
        captureRssiFloorDbm: rssiFloorDbm,
      }),
    [profileId, channel, phy, rssiFloorDbm]
  );

  const setupCommands = useMemo(
    () =>
      buildHeltecSetupCommands(
        profileId,
        channel,
        phy,
        hostOs,
        hostOs === 'windows'
          ? portHint
          : hostOs === 'android-termux'
            ? '/dev/ttyACM0'
            : '/dev/platypi-t114'
      ),
    [profileId, channel, phy, hostOs, portHint]
  );

  const visibleFrames = useMemo(
    () =>
      frames.filter((f) => {
        const chOk = channel === 'all' || f.channel === channel;
        const rssiOk = f.rssiDbm >= rssiFloorDbm;
        return chOk && rssiOk;
      }),
    [frames, channel, rssiFloorDbm]
  );

  const appendConsole = (direction: 'TX' | 'RX' | 'SYS', text: string) => {
    setConsoleLog((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: nowStamp(),
          direction,
          text,
        },
        ...prev,
      ].slice(0, 18)
    );
  };

  const processIncomingTelemetryLine = (rawLine: string): 'ble' | 'gps' | 'none' => {
    const trimmed = rawLine.trim();
    if (!trimmed) return 'none';
    appendConsole('RX', trimmed.slice(0, 140));

    const parsedGps = parseHeltecGpsTelemetryLine(trimmed);
    if (parsedGps) {
      setLastT114Gps(parsedGps);
      const fusedGps = heltecGpsToFusedGps(parsedGps, profileIdRef.current);
      activeFusedGpsRef.current = fusedGps;
      onFusedGpsFix?.(fusedGps);
      setStatusNotice(
        `Fused Heltec T114 v2 L76K GPS fix (${parsedGps.lat.toFixed(4)}, ${parsedGps.lon.toFixed(4)}${
          parsedGps.satellites !== null ? `, ${parsedGps.satellites} sats` : ''
        }) with Radar & Wardrive.`
      );
      return 'gps';
    }

    const parsedBle = parseHeltecSerialTelemetryLine(trimmed);
    if (parsedBle) {
      const classified = classifyRealSignalDevice({
        transport: 'BLE',
        nameOrSsid: parsedBle.deviceName,
        mac: parsedBle.mac,
        serviceUuid: parsedBle.serviceUuid,
      });
      const enriched: HeltecBleFrame = {
        ...parsedBle,
        companyHint: classified.matchedSignature
          ? `${classified.vendorHint} · ${classified.matchedSignature}`
          : classified.vendorHint,
      };
      setFrames((prev) => {
        const withoutDup = prev.filter((item) => item.mac !== enriched.mac);
        return [enriched, ...withoutDup].slice(0, 40);
      });
      const fusedDetection = heltecFrameToFusedDetection(
        enriched,
        profileIdRef.current,
        activeFusedGpsRef.current
      );
      onFusedBleFrame?.(fusedDetection);
      setStatusNotice(
        `Fused ${enriched.deviceName} (${enriched.mac}, ${enriched.rssiDbm} dBm) from Heltec T114 v2 into Multi-Source Sensor Fusion.`
      );
      return 'ble';
    }

    return 'none';
  };

  const disconnectSerial = async () => {
    try {
      await serialReaderRef.current?.cancel();
    } catch {
      // Ignore cancel error
    }
    serialReaderRef.current = null;
    try {
      await serialPortRef.current?.close();
    } catch {
      // Ignore close error
    }
    serialPortRef.current = null;
    setSerialConnected(false);
    setConnectedHardwareLabel('Disconnected · Plug in Heltec T114 over USB-C (Zero Emulation)');
    appendConsole('SYS', 'Closed USB-C serial link cleanly.');
  };

  useEffect(() => {
    return () => {
      void disconnectSerial();
    };
  }, []);

  const writeSerialCommand = async (cmd: string) => {
    appendConsole('TX', cmd);
    const port = serialPortRef.current;
    if (!serialConnected || !port?.writable) {
      return false;
    }
    try {
      const writer = port.writable.getWriter();
      const encoded = new TextEncoder().encode(`${cmd}\r\n`);
      await writer.write(encoded);
      writer.releaseLock();
      return true;
    } catch {
      appendConsole('SYS', 'Serial write failed; verify USB-C cable and T114 firmware.');
      return false;
    }
  };

  const handleConnectWebSerial = async () => {
    if (serialConnected) {
      await disconnectSerial();
      return;
    }

    const nav = navigator as Navigator & {
      serial?: {
        requestPort: (options?: {
          filters?: Array<{ usbVendorId?: number; usbProductId?: number }>;
        }) => Promise<SerialPortLike>;
      };
    };

    if (!nav.serial) {
      setStatusNotice(
        'Web Serial requires desktop Chrome/Edge outside an embedded iframe. Use the local portable USB launch (http://localhost:3000) to connect a physical Heltec T114 over USB-C.'
      );
      appendConsole(
        'SYS',
        'Web Serial API unavailable in this embedded preview; lab sweep and .pcap tools remain active.'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort({
        filters: HELTEC_USB_FILTERS.map((f) => ({ usbVendorId: f.usbVendorId })),
      });
      await port.open({ baudRate: profile.baudRate });
      serialPortRef.current = port;

      const info = port.getInfo?.();
      const vidHex = info?.usbVendorId
        ? `0x${info.usbVendorId.toString(16).toUpperCase().padStart(4, '0')}`
        : 'USB-C';
      const pidHex = info?.usbProductId
        ? `0x${info.usbProductId.toString(16).toUpperCase().padStart(4, '0')}`
        : 'CDC';

      setSerialConnected(true);
      setConnectedHardwareLabel(
        `Connected · Heltec T114 (${vidHex}:${pidHex} @ ${profile.baudRate} baud)`
      );
      setStatusNotice(
        `Heltec T114 connected over USB-C (${vidHex}:${pidHex}). Host internal Bluetooth remains isolated.`
      );
      appendConsole('SYS', `Opened Heltec T114 USB-C port at ${profile.baudRate} baud.`);

      onEarnGuardedXp(
        'ble:heltec-t114-connect',
        20,
        'one-time',
        'Connected Heltec Mesh Node T114 external BLE adapter (+20 XP one-time).'
      );

      // Start background streaming line reader
      if (port.readable) {
        const reader = port.readable.getReader();
        serialReaderRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = '';

        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              if (!value) continue;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? '';
              for (const rawLine of lines) {
                processIncomingTelemetryLine(rawLine);
              }
            }
          } catch {
            // Stream closed on disconnect
          }
        })();
      }
    } catch {
      setStatusNotice(
        'Heltec T114 serial picker closed or blocked in preview. Launch locally on http://localhost:3000 for direct USB-C access.'
      );
    }
  };

  const handleProbeWebUsb = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (options: {
          filters: Array<{ vendorId: number }>;
        }) => Promise<{ productName?: string; vendorId: number; productId: number }>;
      };
    };

    if (!nav.usb) {
      setStatusNotice(
        'WebUSB is not exposed in this browser context. On Windows/Linux, verify the T114 with the setup commands below.'
      );
      return;
    }

    try {
      const device = await nav.usb.requestDevice({
        filters: HELTEC_USB_FILTERS.map((f) => ({ vendorId: f.usbVendorId })),
      });
      const vid = `0x${device.vendorId.toString(16).toUpperCase().padStart(4, '0')}`;
      const pid = `0x${device.productId.toString(16).toUpperCase().padStart(4, '0')}`;
      const label = `${device.productName || 'Heltec T114 nRF52840'} (${vid}:${pid})`;
      setStatusNotice(`WebUSB detected ${label}. Ready for UF2 flash or serial/HCI binding.`);
      appendConsole('SYS', `WebUSB verified ${label}.`);
    } catch {
      setStatusNotice(
        'WebUSB device prompt cancelled or unavailable in embedded preview. Commands below remain ready.'
      );
    }
  };

  const handleConnectBleCompanion = async () => {
    const NUS_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
    const NUS_TX_CHAR = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (options: {
          filters?: Array<{ namePrefix?: string; services?: string[] }>;
          acceptAllDevices?: boolean;
          optionalServices?: string[];
        }) => Promise<{
          name?: string;
          id: string;
          gatt?: {
            connect: () => Promise<{
              getPrimaryService: (uuid: string) => Promise<{
                getCharacteristic: (uuid: string) => Promise<{
                  startNotifications: () => Promise<void>;
                  addEventListener: (
                    event: string,
                    cb: (ev: { target?: { value?: DataView } }) => void
                  ) => void;
                }>;
              }>;
            }>;
          };
        }>;
      };
    };

    if (!nav.bluetooth) {
      setStatusNotice(
        'Web Bluetooth BLE Companion pairing requires Chrome/Edge/Android Chrome outside an embedded preview. Use USB-C Serial or paste captured T114 lines below.'
      );
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [
          { namePrefix: 'Platypus' },
          { namePrefix: 'NaughtyPlatypus' },
          { namePrefix: 'T114' },
          { services: [NUS_SERVICE] },
        ],
        optionalServices: [NUS_SERVICE],
      });
      const server = await device.gatt?.connect();
      if (!server) {
        setStatusNotice('Connected to T114 device, but GATT server was unavailable.');
        return;
      }
      const service = await server.getPrimaryService(NUS_SERVICE);
      const txChar = await service.getCharacteristic(NUS_TX_CHAR);
      await txChar.startNotifications();
      const decoder = new TextDecoder();
      let bleBuf = '';
      txChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target?.value;
        if (!dv) return;
        bleBuf += decoder.decode(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength), {
          stream: true,
        });
        const lines = bleBuf.split(/\r?\n/);
        bleBuf = lines.pop() ?? '';
        for (const l of lines) {
          processIncomingTelemetryLine(l);
        }
      });
      setBleCompanionConnected(true);
      setConnectedHardwareLabel(
        `BLE Companion Live · ${device.name || 'Heltec T114 v2'} (Nordic UART Service)`
      );
      setStatusNotice(
        `Paired with ${device.name || 'Heltec T114 v2'} over BLE Companion NUS. Incoming BLE & L76K GPS lines fuse automatically.`
      );
      appendConsole('SYS', `Paired BLE Companion (${device.name || device.id}) via Nordic UART Service.`);
      onEarnGuardedXp(
        'ble:t114-companion-pair',
        20,
        'one-time',
        'Paired Heltec T114 v2 over NaughtyPlatypusCompanion / Platypus BLE link (+20 XP one-time).'
      );
    } catch {
      setStatusNotice(
        'BLE Companion pairing cancelled or no Platypus/NaughtyPlatypusCompanion T114 advertising nearby.'
      );
    }
  };

  const handleIngestRawTelemetry = () => {
    const trimmed = rawTelemetryInput.trim();
    if (!trimmed) return;
    const lines = trimmed.split(/\r?\n/);
    let bleCount = 0;
    let gpsCount = 0;
    for (const line of lines) {
      const res = processIncomingTelemetryLine(line);
      if (res === 'ble') bleCount += 1;
      if (res === 'gps') gpsCount += 1;
    }
    if (bleCount === 0 && gpsCount === 0) {
      setStatusNotice(
        'Unrecognized T114 line format. Use PLATYPUS|BLE|MAC|RSSI|CH|PHY|NAME|UUID|HEX, NPC_BLE|..., GPS|lat|lon|alt|sats|acc, or $GPRMC/$GPGGA NMEA.'
      );
    } else {
      setRawTelemetryInput('');
    }
  };

  const handleControlAction = async (
    action: HeltecControlAction,
    targetFrame?: HeltecBleFrame
  ) => {
    const cmd = buildHeltecControlCommand(
      action,
      { channel, phy, captureRssiFloorDbm: rssiFloorDbm },
      targetFrame?.mac,
      targetFrame?.serviceUuid
    );
    const sentLive = await writeSerialCommand(cmd);

    if (action === 'SCAN_START') {
      if (!sentLive) {
        setIsSweeping(false);
        appendConsole(
          'SYS',
          'No physical Heltec T114 connected over USB-C. Zero simulated BLE frames generated.'
        );
        setStatusNotice(
          'Connect a physical Heltec T114 over USB-C (on http://localhost:3000) to run a live BLE sweep. Zero emulation active.'
        );
        return;
      }
      setIsSweeping(true);
      setStatusNotice(
        `Live USB-C BLE sweep active on ${channel === 'all' ? 'CH 37/38/39' : `CH ${channel}`} (${phy} PHY).`
      );
      onEarnGuardedXp(
        `ble:t114-sweep:${profileId}:${phy}`,
        14,
        'one-time',
        `Ran live Heltec T114 BLE sweep (${profile.shortLabel} · ${phy} PHY) (+14 XP one-time).`
      );
    } else if (action === 'SCAN_STOP') {
      setIsSweeping(false);
      appendConsole('SYS', 'Sent SCAN=STOP to Heltec T114.');
      setStatusNotice('Passive BLE sweep stopped.');
    } else if (action === 'BOARD_STATUS') {
      if (!sentLive) {
        appendConsole('SYS', 'Board status requires an active USB-C Heltec T114 serial link.');
        setStatusNotice('Plug in your Heltec T114 over USB-C to query live nRF52840 & SX1262 telemetry.');
      } else {
        setStatusNotice('Sent live SYS=STATUS query to Heltec T114 over USB-C.');
      }
    } else if (action === 'GATT_READ' && targetFrame) {
      const spaced = formatSpacedHex(targetFrame.payloadHex);
      onLoadHexPayload(spaced, `${targetFrame.deviceName} (${targetFrame.mac})`);
      setStatusNotice(
        `Loaded live BLE payload for ${targetFrame.deviceName} (${targetFrame.serviceUuid}) into Koalagotchi Hex Decoder.`
      );
      onEarnGuardedXp(
        'ble:t114-gatt-read',
        12,
        'cooldown',
        `Inspected live BLE payload from ${targetFrame.deviceName} via Heltec T114 (+12 XP).`,
        30_000
      );
    }
  };

  const handleCollectBlePcap = () => {
    if (visibleFrames.length === 0) {
      setStatusNotice(
        '0 live BLE frames captured yet. Connect your Heltec T114 over USB-C to capture real packets before exporting .pcap.'
      );
      return;
    }
    const activeFrames = visibleFrames;
    const bytes = buildBlePcapBytes(activeFrames);
    const chLabel = channel === 'all' ? 'ch37-39' : `ch${channel}`;
    const filename = `heltec_t114_ble_${chLabel}_${phy.toLowerCase()}.pcap`;

    downloadBinaryFile(bytes, filename, 'application/vnd.tcpdump.pcap');

    if (onCaptureCollected) {
      const record: CaptureRecord = {
        id: `cap-t114-${Date.now()}`,
        filename,
        folder: '/captures/ble',
        protocol: 'BLE',
        summary: `Heltec T114 (${profile.shortLabel}) passive BLE ${phy} capture — ${activeFrames.length} advertising frames`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
        sizeBytes: bytes.length,
        frequency:
          channel === 'all'
            ? '2402 / 2426 / 2480 MHz (CH 37-39)'
            : `${BLE_CHANNEL_FREQ_MHZ[channel]} MHz (CH ${channel})`,
        sourceLabel: `Heltec Mesh Node T114 (nRF52840 · ${profile.shortLabel})`,
        framePreview: activeFrames
          .slice(0, 3)
          .map(
            (f) =>
              `${f.pduType} ${f.mac} RSSI ${f.rssiDbm} dBm CH${f.channel} ${f.phy} (${f.deviceName}) UUID ${f.serviceUuid}`
          )
          .join('\n'),
        wiresharkFilter: 'btle.advertising_header.pdu_type == 0x00 || btle.advertising_address',
        educationalNotes:
          'Captured using dedicated external Heltec Mesh Node T114 (DLT 256 LINKTYPE_BLUETOOTH_LE_LL_WITH_PHDR) while keeping host internal Bluetooth strictly isolated.',
      };
      onCaptureCollected(record, `heltec-t114-${profileId}-${chLabel}`);
    }

    onEarnGuardedXp(
      `ble:t114-pcap:${profileId}`,
      18,
      'one-time',
      `Exported Heltec T114 BLE DLT 256 capture (${filename}) (+18 XP one-time).`
    );
    appendConsole(
      'SYS',
      `Saved ${filename} (${bytes.length} bytes, DLT 256, ${activeFrames.length} frames) to /captures/ble.`
    );
    setStatusNotice(
      `Downloaded ${filename} (${bytes.length} B, Wireshark DLT 256) and logged it into /captures/ble.`
    );
  };

  const handleCopyCommand = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      setCopiedIdx(null);
    }
  };

  return (
    <section
      aria-label="Naughty Platypus Heltec T114 External BLE Adapter"
      data-testid="heltec-t114-ble-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
    >
      {/* Top Header & Direct USB-C Connection Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#14B8A6] inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            Dedicated External BLE Hardware · Naughty Platypus Integration
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            {HELTEC_T114_BOARD_SPECS.model}
          </h2>
          <p className="text-xs text-[#9FB0C3]">
            {HELTEC_T114_BOARD_SPECS.soc} · {HELTEC_T114_BOARD_SPECS.bleRadio}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleConnectWebSerial()}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              serialConnected
                ? 'bg-[#14B8A6] text-[#081014] hover:bg-[#0D9488]'
                : 'bg-[#E65C2E] text-white hover:bg-[#D14D20]'
            }`}
          >
            <Usb className="w-3.5 h-3.5" aria-hidden="true" />
            {serialConnected ? 'Disconnect T114 USB-C' : 'Connect T114 v2 (USB-C / OTG)'}
          </button>

          <button
            type="button"
            data-testid="t114-connect-ble-companion"
            onClick={() => void handleConnectBleCompanion()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              bleCompanionConnected
                ? 'border-[#14B8A6] bg-[#0B1C1B] text-[#5EEAD4]'
                : 'border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7]'
            }`}
          >
            <Bluetooth className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
            {bleCompanionConnected ? 'BLE Companion Paired' : 'Pair BLE Companion'}
          </button>

          <button
            type="button"
            onClick={() => void handleProbeWebUsb()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
          >
            <Cpu className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Probe USB
          </button>
          {onOpenDriversFlasher && (
            <button
              type="button"
              data-testid="t114-open-drivers-uf2-btn"
              onClick={onOpenDriversFlasher}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:border-[#14B8A6] text-[#5EEAD4] whitespace-nowrap"
            >
              <span>UF2 Flasher (Drivers)</span>
            </button>
          )}
        </div>
      </div>

      {/* Host/Phone Sensor Fusion vs External T114 Hardware Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Phone / Host Internal Radios
            </span>
            <span className="font-mono text-[11px] text-[#4ADE80]">FUSED</span>
          </div>
          <p className="text-[#9FB0C3]">
            Internal Wi-Fi, BLE, and phone GPS combine seamlessly with external adapters without hijacking OS audio/HID.
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#14B8A6]/40 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
              Heltec T114 v2 External BLE
            </span>
            <span className="font-mono text-[11px] text-[#5EEAD4]">
              {serialConnected
                ? 'USB-C LIVE'
                : bleCompanionConnected
                  ? 'BLE COMPANION'
                  : boundAdapter?.bound
                    ? `OS BOUND (${boundAdapter.activeFlavor === 'naughty-platypus' ? 'NP' : 'PLATYPUS'})`
                    : isSweeping
                      ? 'LAB SWEEP'
                      : 'READY'}
            </span>
          </div>
          <p className="text-[#CBD5E1] font-mono text-[11px] truncate">
            {boundAdapter?.bound && !serialConnected && !bleCompanionConnected
              ? `External BLE Adapter Bound · ${boundAdapter.devicePath} (${boundAdapter.transport})`
              : connectedHardwareLabel}
          </p>
        </div>

        <div
          data-testid="t114-fusion-sync-card"
          className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              Sensor Fusion &amp; L76K GPS
            </span>
            <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
              {fusedDetectionCount} fused
            </span>
          </div>
          <p className="text-[#CBD5E1] font-mono text-[11px] truncate">
            {lastT114Gps
              ? `L76K Fix: ${lastT114Gps.lat.toFixed(4)}, ${lastT114Gps.lon.toFixed(4)}${
                  lastT114Gps.satellites !== null ? ` (${lastT114Gps.satellites} sats)` : ''
                }`
              : activeFusedGps
                ? `Active GPS: ${activeFusedGps.lat.toFixed(4)}, ${activeFusedGps.lon.toFixed(4)} (${activeFusedGps.label})`
                : 'Awaiting T114 L76K GNSS or Phone GPS fix'}
          </p>
        </div>
      </div>

      {statusNotice && (
        <p
          role="status"
          className="text-xs font-mono text-[#CCFBF1] bg-[#0B1C1B]/70 border border-[#14B8A6]/40 rounded-lg px-3.5 py-2"
        >
          {statusNotice}
        </p>
      )}

      {/* Firmware Profile Selector & RF Control Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F8FAFC]">
              1. T114 v2 BLE Firmware Profile
            </span>
            <span className="text-[11px] font-mono text-[#8A9DB2]">
              {profile.baudRate.toLocaleString()} baud · DLT {profile.wiresharkDlt}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
            {(Object.keys(HELTEC_FIRMWARE_PROFILES) as HeltecFirmwareProfileId[]).map((id) => {
              const item = HELTEC_FIRMWARE_PROFILES[id];
              const active = profileId === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`t114-profile-${id}`}
                  onClick={() => setProfileId(id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors text-center whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white hover:bg-[#161E28]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2 text-xs">
            <p className="font-semibold text-[#F8FAFC]">{profile.name}</p>
            <p className="text-[#9FB0C3]">{profile.subtitle}</p>
            <p className="text-[11px] font-mono text-[#14B8A6]">{profile.hostIsolationNote}</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 text-[11px] text-[#CBD5E1]">
              {profile.capabilities.map((cap) => (
                <li key={cap}>• {cap}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* RF Tuning & Technical BLE Controls */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F8FAFC]">
              2. Technical BLE Channel, PHY & Board Controls
            </span>
            <span className="text-[11px] font-mono text-[#14B8A6]">Receive-Only / Read-Only GATT</span>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#8A9DB2] mb-1">
                  Advertising Channel
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(['all', 37, 38, 39] as HeltecBleChannel[]).map((ch) => (
                    <button
                      key={String(ch)}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`py-1.5 text-[11px] font-mono rounded border transition-colors ${
                        channel === ch
                          ? 'bg-[#14B8A6] border-[#14B8A6] text-[#081014] font-bold'
                          : 'bg-[#161E28] border-[#2B394A] text-[#CBD5E1] hover:border-[#475569]'
                      }`}
                    >
                      {ch === 'all' ? 'All' : `CH${ch}`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#8A9DB2] mb-1">
                  Bluetooth 5.0 PHY Mode
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['1M', '2M', 'Coded-LR'] as HeltecBlePhy[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPhy(mode)}
                      className={`py-1.5 text-[11px] font-mono rounded border transition-colors ${
                        phy === mode
                          ? 'bg-[#E65C2E] border-[#E65C2E] text-white font-bold'
                          : 'bg-[#161E28] border-[#2B394A] text-[#CBD5E1] hover:border-[#475569]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="t114-rssi-floor" className="text-[#CBD5E1]">
                  RSSI Detection Floor
                </label>
                <span className="font-mono text-[#14B8A6] tabular-nums">{rssiFloorDbm} dBm</span>
              </div>
              <input
                id="t114-rssi-floor"
                type="range"
                min={-100}
                max={-40}
                step={2}
                value={rssiFloorDbm}
                onChange={(e) => setRssiFloorDbm(Number(e.target.value))}
                className="w-full accent-[#14B8A6]"
              />
            </div>

            {validation.warnings.length > 0 && (
              <p className="text-[11px] font-mono text-[#F59E0B]">{validation.warnings[0]}</p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleControlAction(isSweeping ? 'SCAN_STOP' : 'SCAN_START')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  isSweeping
                    ? 'bg-[#E65C2E] text-white hover:bg-[#D14D20]'
                    : 'bg-[#14B8A6] text-[#081014] hover:bg-[#0D9488]'
                }`}
              >
                {isSweeping ? (
                  <>
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    Stop Sweep
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Start Passive BLE Sweep
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleControlAction('BOARD_STATUS')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
              >
                <Terminal className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Query T114 Status
              </button>

              <button
                type="button"
                onClick={handleCollectBlePcap}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#14B8A6]/50 bg-[#0B1C1B] hover:bg-[#102B29] text-[#CCFBF1] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Collect Passive BLE .pcap
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Detected BLE Peripherals & Authorized GATT Interaction Table */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
            Detected BLE Advertising Stream ({visibleFrames.length})
          </h3>
          <span className="text-[11px] font-mono text-[#8A9DB2]">
            Click Load Payload or GATT Read to inspect directly in Koalagotchi’s Hex Decoder below
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#222D3A] bg-[#0B0F14]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#222D3A] text-[11px] text-[#8A9DB2] bg-[#0D1218]">
                <th className="py-2.5 px-3">Device / Vendor</th>
                <th className="py-2.5 px-3">MAC Address</th>
                <th className="py-2.5 px-3">CH / PHY</th>
                <th className="py-2.5 px-3">RSSI</th>
                <th className="py-2.5 px-3">UUID / PDU</th>
                <th className="py-2.5 px-3 text-right">Interaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A222D] font-mono tabular-nums">
              {visibleFrames.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 px-4 text-center font-sans text-[#8A9DB2]">
                    {frames.length === 0
                      ? '0 live BLE frames received yet (zero emulation). Connect your Heltec T114 over USB-C on http://localhost:3000 to stream live BLE, Remote ID drone, Flock, and body-cam advertisements.'
                      : `No captured BLE frames match the current channel and RSSI floor (${rssiFloorDbm} dBm). Lower the floor or switch to All channels.`}
                  </td>
                </tr>
              ) : (
                visibleFrames.map((frame) => (
                  <tr key={frame.id} className="hover:bg-[#131A23]">
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-semibold text-[#F8FAFC]">{frame.deviceName}</div>
                      <div className="text-[11px] text-[#8A9DB2]">{frame.companyHint}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[#CBD5E1]">{frame.mac}</td>
                    <td className="py-2.5 px-3 text-[#14B8A6]">
                      CH{frame.channel} · {frame.phy}
                    </td>
                    <td className="py-2.5 px-3 text-[#F59E0B]">{frame.rssiDbm} dBm</td>
                    <td className="py-2.5 px-3 text-[#CBD5E1]">
                      {frame.serviceUuid} · <span className="text-[#8A9DB2]">{frame.pduType}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-2 font-sans">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadHexPayload(
                              formatSpacedHex(frame.payloadHex),
                              `${frame.deviceName} (${frame.mac})`
                            );
                            setStatusNotice(
                              `Loaded advertising hex from ${frame.deviceName} into GATT Hex Decoder.`
                            );
                          }}
                          className="text-xs font-medium text-[#14B8A6] hover:underline whitespace-nowrap"
                        >
                          Load Payload
                        </button>
                        <span className="text-[#334155]" aria-hidden="true">
                          |
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleControlAction('GATT_READ', frame)}
                          className="text-xs font-medium text-[#E65C2E] hover:underline whitespace-nowrap"
                        >
                          GATT Read
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: Live USB-C Serial Console + OS Setup / Wireshark Extcap Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[#222D3A]">
        {/* Serial & Control Log */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F8FAFC]">
              T114 Serial & Control Console
            </span>
            <button
              type="button"
              onClick={() => setConsoleLog([])}
              className="text-[11px] text-[#9FB0C3] hover:text-white"
            >
              Clear Log
            </button>
          </div>
          <div className="h-44 overflow-y-auto rounded-lg bg-[#090C10] border border-[#222D3A] p-3 space-y-1.5 font-mono text-[11px]">
            {consoleLog.length === 0 ? (
              <p className="text-[#64748B]">Console cleared. Trigger a sweep or board status query.</p>
            ) : (
              consoleLog.map((entry) => (
                <div key={entry.id} className="leading-relaxed break-all">
                  <span className="text-[#64748B]">[{entry.time}]</span>{' '}
                  <span
                    className={
                      entry.direction === 'TX'
                        ? 'text-[#E65C2E] font-bold'
                        : entry.direction === 'RX'
                          ? 'text-[#14B8A6] font-bold'
                          : 'text-[#F59E0B] font-bold'
                    }
                  >
                    {entry.direction}
                  </span>{' '}
                  <span className="text-[#E2E8F0]">{entry.text}</span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <label htmlFor="t114-raw-ingest" className="block text-[11px] font-semibold text-[#CBD5E1]">
              Ingest T114 Serial / Termux / NMEA Line into Sensor Fusion
            </label>
            <div className="flex items-center gap-2">
              <input
                id="t114-raw-ingest"
                data-testid="t114-raw-ingest-input"
                type="text"
                value={rawTelemetryInput}
                onChange={(e) => setRawTelemetryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleIngestRawTelemetry();
                  }
                }}
                placeholder="PLATYPUS|BLE|MAC|-55|37|2M|Name|0x181A|020106 or GPS|lat|lon|alt|sats|acc"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-mono rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#5B6E82] focus:outline-none focus:border-[#14B8A6]"
              />
              <button
                type="button"
                data-testid="t114-raw-ingest-btn"
                onClick={handleIngestRawTelemetry}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#081014] shrink-0"
              >
                <Send className="w-3 h-3" aria-hidden="true" />
                Ingest
              </button>
            </div>
          </div>
        </div>

        {/* UF2 Flashing & OS / Wireshark Setup Commands */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F8FAFC]">
              UF2 Flash, External OS Adapter &amp; Fusion Setup ({profile.shortLabel})
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {hostOs === 'windows' && (
                <input
                  type="text"
                  aria-label="Windows COM port hint"
                  value={portHint}
                  onChange={(e) => setPortHint(e.target.value.toUpperCase().slice(0, 8))}
                  className="w-20 px-2 py-1 text-[11px] font-mono rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
                />
              )}
              <div className="inline-flex flex-wrap p-0.5 rounded-md bg-[#0B0F14] border border-[#222D3A]">
                <button
                  type="button"
                  data-testid="t114-os-windows"
                  onClick={() => setHostOs('windows')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors ${
                    hostOs === 'windows' ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  Windows
                </button>
                <button
                  type="button"
                  data-testid="t114-os-linux"
                  onClick={() => setHostOs('linux-wsl2')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors ${
                    hostOs === 'linux-wsl2'
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  Linux / Pi 4 &amp; Pi 5 (hci1)
                </button>
                <button
                  type="button"
                  data-testid="t114-os-android"
                  onClick={() => setHostOs('android-termux')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors ${
                    hostOs === 'android-termux'
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  Android / Termux OTG
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {setupCommands.map((block, idx) => (
              <div
                key={`${profileId}-${hostOs}-${block.step}`}
                className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC]">
                    <span className="font-mono text-[#E65C2E] mr-1.5">0{block.step}.</span>
                    {block.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand(block.command, idx)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] shrink-0"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-[#9FB0C3]">{block.description}</p>
                <pre className="text-[11px] font-mono text-[#5EEAD4] bg-[#0B0F14] px-2.5 py-1.5 rounded border border-[#1E293B] overflow-x-auto">
                  <code>{block.command}</code>
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
