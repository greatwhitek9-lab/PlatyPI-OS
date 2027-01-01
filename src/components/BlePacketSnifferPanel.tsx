/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Copy,
  Download,
  FileCode2,
  FolderPlus,
  Play,
  Radio,
  Search,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import { downloadBinaryFile, downloadTextFile } from '../utils/browserDownload';
import { encodeUint8ArrayToBase64 } from '../utils/capturesFolderEngine';
import { classifyRealSignalDevice } from '../utils/liveSignalEngine';
import { FusedGpsFix, FusedRfDetection, liveDetectionToFusedDetection } from '../utils/sensorFusionEngine';
import {
  type BlePacketCategory,
  type BleSnifferFilter,
  type BleSnifferPacket,
  buildSnifferPcapBytes,
  computeSnifferStats,
  createAdvertisementPacket,
  createGattReadPacket,
  createSigReferenceBurstPackets,
  filterSnifferPackets,
  formatBytesToSpacedHex,
  formatHexAsciiRows,
  formatSnifferExportCsv,
  formatSnifferExportJson,
  parseSnifferIngestText,
  serializeWebBleAdvertisementToAdBytes,
  type WebBleAdvLike,
} from '../utils/blePacketSnifferEngine';

interface BlePacketSnifferPanelProps {
  packets: BleSnifferPacket[];
  onAppendPackets: (incoming: BleSnifferPacket[]) => void;
  onClearPackets: () => void;
  nextSeqRef: React.MutableRefObject<number>;
  sessionStartRef: React.MutableRefObject<number>;
  onLoadHexPayload?: (hexPayload: string, sourceLabel: string) => void;
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
  activeFusedGps?: FusedGpsFix | null;
  onIngestFusedDetections?: (incoming: FusedRfDetection[]) => void;
  onEarnGuardedXp: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

interface WebBleScanHandle {
  active?: boolean;
  stop?: () => void;
}

interface WebBleCharacteristic {
  uuid: string;
  properties?: { read?: boolean; notify?: boolean; indicate?: boolean };
  readValue?: () => Promise<DataView>;
  startNotifications?: () => Promise<unknown>;
  addEventListener?: (event: string, cb: (ev: { target?: { value?: DataView } }) => void) => void;
}

interface WebBleService {
  uuid: string;
  getCharacteristics: () => Promise<WebBleCharacteristic[]>;
}

interface WebBleGattDevice {
  id: string;
  name?: string;
  gatt?: {
    connected?: boolean;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<WebBleService[]>;
    }>;
    disconnect?: () => void;
  };
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BlePacketSnifferPanel: React.FC<BlePacketSnifferPanelProps> = ({
  packets,
  onAppendPackets,
  onClearPackets,
  nextSeqRef,
  sessionStartRef,
  onLoadHexPayload,
  onCaptureCollected,
  activeFusedGps = null,
  onIngestFusedDetections,
  onEarnGuardedXp,
}) => {
  const [isCapturing, setIsCapturing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [snifferStatus, setSnifferStatus] = useState(
    'Sniffer standby. Start Live Sniffer for BLE advertisements, connect a GATT device to log characteristic reads, or ingest raw hex/btmon frames.'
  );
  const [connectedGattLabel, setConnectedGattLabel] = useState<string | null>(null);
  const [connectingGatt, setConnectingGatt] = useState(false);

  const [filter, setFilter] = useState<BleSnifferFilter>({
    category: 'all',
    channel: 'all',
    query: '',
  });
  const [selectedPacketId, setSelectedPacketId] = useState<string | null>(null);
  const [ingestText, setIngestText] = useState('');
  const [copiedHex, setCopiedHex] = useState(false);

  const scanHandleRef = useRef<WebBleScanHandle | null>(null);
  const advListenerRef = useRef<((ev: WebBleAdvLike) => void) | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const activeGattDeviceRef = useRef<WebBleGattDevice | null>(null);
  const hostSeenKeysRef = useRef<Set<string>>(new Set());

  const stats = useMemo(() => computeSnifferStats(packets), [packets]);
  const filteredPackets = useMemo(() => filterSnifferPackets(packets, filter), [packets, filter]);

  const selectedPacket = useMemo(() => {
    if (filteredPackets.length === 0) return packets[0] ?? null;
    if (selectedPacketId) {
      const found = packets.find((p) => p.id === selectedPacketId);
      if (found) return found;
    }
    return filteredPackets[0] ?? null;
  }, [packets, filteredPackets, selectedPacketId]);

  const hexDumpRows = useMemo(
    () => (selectedPacket ? formatHexAsciiRows(selectedPacket.decimalBytes, 8) : []),
    [selectedPacket]
  );

  const stopLiveSniffer = useCallback((reason?: string) => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    try {
      scanHandleRef.current?.stop?.();
    } catch {
      // Ignore stop error
    }
    scanHandleRef.current = null;

    const nav = navigator as Navigator & {
      bluetooth?: {
        removeEventListener?: (event: string, cb: (ev: WebBleAdvLike) => void) => void;
      };
    };
    if (advListenerRef.current && nav.bluetooth?.removeEventListener) {
      try {
        nav.bluetooth.removeEventListener('advertisementreceived', advListenerRef.current);
      } catch {
        // Ignore
      }
    }
    advListenerRef.current = null;

    setIsCapturing(false);
    if (reason) {
      setSnifferStatus(reason);
    }
  }, []);

  useEffect(() => {
    return () => {
      stopLiveSniffer();
      try {
        activeGattDeviceRef.current?.gatt?.disconnect?.();
      } catch {
        // Ignore cleanup disconnect error
      }
    };
  }, [stopLiveSniffer]);

  const pollHostBleOnce = useCallback(async (): Promise<{ count: number; note: string }> => {
    try {
      const res = await fetch('/api/live/ble-scan');
      if (!res.ok) return { count: 0, note: 'Host BLE controller probe unavailable.' };
      const data = (await res.json()) as {
        detections?: Array<{
          id: string;
          label: string;
          identifier: string;
          vendor: string;
          channelOrUuid: string;
          securityOrClass: string;
          rssiDbm: number;
          observedAtIso?: string;
        }>;
        note?: string;
      };
      const items = Array.isArray(data.detections) ? data.detections : [];
      const incoming: BleSnifferPacket[] = [];
      const nowMs = Date.now();

      for (const det of items) {
        const dedupeKey = `${det.identifier}|${det.rssiDbm}|${det.channelOrUuid}`;
        if (hostSeenKeysRef.current.has(dedupeKey)) continue;
        hostSeenKeysRef.current.add(dedupeKey);

        const nameBytes = Array.from(new TextEncoder().encode(det.label || 'BLE')).slice(0, 20);
        const adBytes = [0x02, 0x01, 0x06, ...(nameBytes.length > 0 ? [1 + nameBytes.length, 0x09, ...nameBytes] : [])];
        incoming.push(
          createAdvertisementPacket({
            seq: nextSeqRef.current++,
            timestampIso: det.observedAtIso || new Date(nowMs).toISOString(),
            relativeMs: Math.max(0, nowMs - sessionStartRef.current),
            deviceName: det.label || 'Host BLE Device',
            macOrDeviceId: det.identifier,
            channel: 37,
            rssiDbm: typeof det.rssiDbm === 'number' ? det.rssiDbm : -70,
            pduType: 'ADV_IND',
            rawHex: formatBytesToSpacedHex(adBytes),
            source: 'host-hci',
            notes: `${det.vendor} · ${det.channelOrUuid}`,
          })
        );
      }

      if (incoming.length > 0) {
        onAppendPackets(incoming);
      }
      return {
        count: incoming.length,
        note: typeof data.note === 'string' ? data.note : 'Host BLE poll complete.',
      };
    } catch {
      return { count: 0, note: 'Host BLE polling unavailable in this browser sandbox.' };
    }
  }, [nextSeqRef, onAppendPackets, sessionStartRef]);

  const handleToggleLiveSniffer = async () => {
    if (isCapturing) {
      stopLiveSniffer('Live BLE sniffer stopped. Captured packets remain ready for inspection and export.');
      return;
    }

    sessionStartRef.current = Date.now();
    hostSeenKeysRef.current.clear();
    setElapsedSec(0);
    setIsCapturing(true);

    clockTimerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    let webScanActive = false;
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestLEScan?: (opts: {
          acceptAllAdvertisements?: boolean;
          keepRepeatedDevices?: boolean;
        }) => Promise<WebBleScanHandle>;
        addEventListener?: (event: string, cb: (ev: WebBleAdvLike) => void) => void;
      };
    };

    if (nav.bluetooth?.requestLEScan && nav.bluetooth.addEventListener) {
      try {
        const handleAdv = (ev: WebBleAdvLike) => {
          const nowMs = Date.now();
          const adBytes = serializeWebBleAdvertisementToAdBytes(ev);
          const pkt = createAdvertisementPacket({
            seq: nextSeqRef.current++,
            timestampIso: new Date(nowMs).toISOString(),
            relativeMs: Math.max(0, nowMs - sessionStartRef.current),
            deviceName: ev.device?.name,
            macOrDeviceId: ev.device?.id || 'WEB-BLE',
            channel: 37,
            rssiDbm: typeof ev.rssi === 'number' ? ev.rssi : null,
            txPowerDbm: typeof ev.txPower === 'number' ? ev.txPower : null,
            pduType: 'ADV_IND',
            rawHex: formatBytesToSpacedHex(adBytes),
            source: 'web-bluetooth-scan',
            notes: 'Captured via Web Bluetooth LE advertisementreceived',
          });
          onAppendPackets([pkt]);

          if (onIngestFusedDetections) {
            const classified = classifyRealSignalDevice({
              transport: 'BLE',
              nameOrSsid: pkt.deviceName,
              mac: pkt.macOrDeviceId,
              serviceUuid: pkt.serviceUuid ?? undefined,
            });
            onIngestFusedDetections([
              liveDetectionToFusedDetection(
                {
                  id: `sniffer-adv-${pkt.macOrDeviceId.replace(/[^A-Z0-9]/gi, '').toLowerCase()}`,
                  transport: 'BLE',
                  category: classified.category,
                  label: pkt.deviceName,
                  identifier: pkt.macOrDeviceId,
                  vendor: pkt.vendorHint || classified.vendorHint,
                  band: 'BLE 2.4 GHz',
                  channelOrUuid: pkt.serviceUuid || 'ADV CH 37',
                  securityOrClass: pkt.pduType,
                  rssiDbm: pkt.rssiDbm ?? -70,
                  matchedSignature: classified.matchedSignature,
                  source: 'web-bluetooth',
                  observedAtIso: pkt.timestampIso,
                },
                'host-internal-ble',
                'WebBLE Sniffer',
                activeFusedGps
              ),
            ]);
          }
        };

        nav.bluetooth.addEventListener('advertisementreceived', handleAdv);
        advListenerRef.current = handleAdv;
        scanHandleRef.current = await nav.bluetooth.requestLEScan({
          acceptAllAdvertisements: true,
          keepRepeatedDevices: true,
        });
        webScanActive = true;
      } catch {
        webScanActive = false;
      }
    }

    const initialHost = await pollHostBleOnce();
    pollTimerRef.current = window.setInterval(() => {
      void pollHostBleOnce();
    }, 2800);

    if (webScanActive) {
      setSnifferStatus(
        'Live sniffer active: Web Bluetooth LE advertisement scan + host HCI polling running.'
      );
    } else {
      setSnifferStatus(
        `Live sniffer active (host HCI polling: ${initialHost.note}) — connect a GATT peripheral or paste raw hex/btmon frames to log packets.`
      );
    }

    onEarnGuardedXp(
      'ble:sniffer-start',
      12,
      'cooldown',
      'Started live BLE packet capture sniffer session (+12 XP).',
      60_000
    );
  };

  const handleConnectAndReadGatt = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (opts: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<WebBleGattDevice>;
      };
    };

    if (!nav.bluetooth || typeof nav.bluetooth.requestDevice !== 'function') {
      setSnifferStatus(
        'Web Bluetooth GATT is unavailable in this browser context. Use Chromium/Edge over HTTPS or localhost, or ingest GATT_READ lines below.'
      );
      return;
    }

    setConnectingGatt(true);
    setSnifferStatus('Select an authorized BLE peripheral to connect and log GATT characteristic reads...');
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          'generic_access',
          'battery_service',
          'device_information',
          'heart_rate',
          'environmental_sensing',
          'human_interface_device',
          '0000184e-0000-1000-8000-00805f9b34fb',
        ],
      });
      activeGattDeviceRef.current = device;
      const devName = device.name || device.id || 'BLE Peripheral';
      if (!device.gatt) {
        setSnifferStatus(`${devName} does not expose a GATT server.`);
        return;
      }

      const server = await device.gatt.connect();
      setConnectedGattLabel(devName);
      const services = await server.getPrimaryServices();
      const captured: BleSnifferPacket[] = [];

      for (const svc of services.slice(0, 6)) {
        const chars = await svc.getCharacteristics().catch(() => []);
        for (const ch of chars.slice(0, 8)) {
          const props: string[] = [];
          if (ch.properties?.read) props.push('Read');
          if (ch.properties?.notify) props.push('Notify');
          if (ch.properties?.indicate) props.push('Indicate');

          if (ch.properties?.read && typeof ch.readValue === 'function') {
            try {
              const dv = await ch.readValue();
              const bytes = Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
              const nowMs = Date.now();
              captured.push(
                createGattReadPacket({
                  seq: nextSeqRef.current++,
                  timestampIso: new Date(nowMs).toISOString(),
                  relativeMs: Math.max(0, nowMs - sessionStartRef.current),
                  deviceName: devName,
                  macOrDeviceId: device.id,
                  serviceUuid: svc.uuid,
                  characteristicUuid: ch.uuid,
                  properties: props,
                  bytes,
                  pduType: 'GATT_READ',
                  source: 'web-bluetooth-gatt',
                })
              );
            } catch {
              // Characteristic read protected by pairing/encryption
            }
          }

          if (
            (ch.properties?.notify || ch.properties?.indicate) &&
            typeof ch.startNotifications === 'function' &&
            typeof ch.addEventListener === 'function'
          ) {
            try {
              await ch.startNotifications();
              ch.addEventListener('characteristicvaluechanged', (ev) => {
                const dv = ev.target?.value;
                if (!dv) return;
                const bytes = Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
                const nowMs = Date.now();
                onAppendPackets([
                  createGattReadPacket({
                    seq: nextSeqRef.current++,
                    timestampIso: new Date(nowMs).toISOString(),
                    relativeMs: Math.max(0, nowMs - sessionStartRef.current),
                    deviceName: devName,
                    macOrDeviceId: device.id,
                    serviceUuid: svc.uuid,
                    characteristicUuid: ch.uuid,
                    properties: props,
                    bytes,
                    pduType: 'GATT_NOTIFY',
                    source: 'web-bluetooth-gatt',
                  }),
                ]);
              });
            } catch {
              // Notification subscription optional
            }
          }
        }
      }

      if (captured.length > 0) {
        onAppendPackets(captured);
        setSelectedPacketId(captured[0].id);
        setSnifferStatus(
          `Connected to ${devName}: logged ${captured.length} GATT characteristic read(s) and armed notifications.`
        );
      } else {
        setSnifferStatus(
          `Connected to ${devName}, but no unauthenticated readable characteristics were exposed.`
        );
      }

      onEarnGuardedXp(
        'ble:sniffer-gatt-read',
        18,
        'cooldown',
        `Captured ${captured.length} GATT characteristic read(s) from ${devName} (+18 XP).`,
        45_000
      );
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        setSnifferStatus('BLE GATT device picker cancelled.');
      } else {
        setSnifferStatus(
          err instanceof Error ? err.message : 'Unable to connect to GATT peripheral.'
        );
      }
    } finally {
      setConnectingGatt(false);
    }
  };

  const handleDisconnectGatt = () => {
    try {
      activeGattDeviceRef.current?.gatt?.disconnect?.();
    } catch {
      // Ignore disconnect error
    }
    activeGattDeviceRef.current = null;
    setConnectedGattLabel(null);
    setSnifferStatus('Disconnected active GATT peripheral.');
  };

  const handleInjectSigBurst = () => {
    const burst = createSigReferenceBurstPackets(nextSeqRef.current, sessionStartRef.current);
    nextSeqRef.current += burst.length;
    onAppendPackets(burst);
    setSelectedPacketId(burst[0].id);
    setSnifferStatus(
      'Logged 4 Bluetooth SIG reference frames (ADV_IND, SCAN_RSP, Battery 0x2A19 read, Manufacturer 0x2A29 read).'
    );
  };

  const handleIngestFrames = () => {
    const trimmed = ingestText.trim();
    if (!trimmed) {
      setSnifferStatus(
        'Paste raw AD hex (e.g. 02 01 06 ...), GATT_READ lines, or btmon/ubertooth-btle output first.'
      );
      return;
    }
    const parsed = parseSnifferIngestText(trimmed, nextSeqRef.current, sessionStartRef.current);
    if (parsed.length === 0) {
      setSnifferStatus(
        'Unrecognized frame format. Enter even hex bytes, GATT|Dev|MAC|Service|Char|Hex, or btmon output.'
      );
      return;
    }
    nextSeqRef.current += parsed.length;
    onAppendPackets(parsed);
    setSelectedPacketId(parsed[0].id);
    setIngestText('');
    setSnifferStatus(`Dissected and logged ${parsed.length} BLE packet(s) into the live stream.`);
  };

  const handleSaveToCaptures = () => {
    if (packets.length === 0) {
      setSnifferStatus('Capture at least 1 BLE packet before saving to /captures/ble.');
      return;
    }
    const bytes = buildSnifferPcapBytes(packets);
    const filename = `platypi_ble_sniffer_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.pcap`;
    const granted = onCaptureCollected?.(
      {
        id: `cap-ble-sniffer-${Date.now()}`,
        filename,
        folder: '/captures/ble',
        protocol: 'BLE',
        dataKind: 'packets',
        summary: `BLE Sniffer capture (${stats.advCount} adv, ${stats.gattReadCount} GATT reads across ${stats.uniqueDevices} device(s))`,
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        sizeBytes: bytes.length,
        frequency: '2.402–2.480 GHz BLE',
        sourceLabel: 'BleAudioLab Packet Sniffer',
        framePreview: packets
          .slice(0, 4)
          .map((p) => `#${p.seq} ${p.pduType} ${p.deviceName} · ${p.decodedSummary}`)
          .join('\n'),
        wiresharkFilter: 'btle || btatt',
        educationalNotes:
          'Captured in BleAudioLab real-time BLE packet sniffer (advertisements and GATT characteristic reads).',
        rawPcapBase64: encodeUint8ArrayToBase64(bytes),
      },
      `ble-sniffer-save:${filename}`
    ) ?? 0;

    setSnifferStatus(
      `Saved ${filename} (${bytes.length} B) into captures/ble/${granted > 0 ? ` (+${granted} XP)` : ''}.`
    );
  };

  const handleExportPcap = () => {
    if (packets.length === 0) {
      setSnifferStatus('Capture at least 1 packet before exporting a .pcap file.');
      return;
    }
    const bytes = buildSnifferPcapBytes(packets);
    const filename = `platypi_ble_sniffer_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.pcap`;
    downloadBinaryFile(bytes, filename, 'application/vnd.tcpdump.pcap');

    onCaptureCollected?.(
      {
        id: `cap-ble-sniffer-${Date.now()}`,
        filename,
        folder: '/captures/ble',
        protocol: 'BLE',
        dataKind: 'packets',
        summary: `BLE Sniffer capture (${stats.advCount} adv, ${stats.gattReadCount} GATT reads across ${stats.uniqueDevices} device(s))`,
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        sizeBytes: bytes.length,
        frequency: '2.402–2.480 GHz BLE',
        sourceLabel: 'BleAudioLab Packet Sniffer',
        framePreview: packets
          .slice(0, 4)
          .map((p) => `#${p.seq} ${p.pduType} ${p.deviceName} · ${p.decodedSummary}`)
          .join('\n'),
        wiresharkFilter: 'btle || btatt',
        educationalNotes:
          'Captured in BleAudioLab real-time BLE packet sniffer (advertisements and GATT characteristic reads).',
        rawPcapBase64: encodeUint8ArrayToBase64(bytes),
      },
      `ble-sniffer-pcap:${filename}`
    );

    setSnifferStatus(`Exported ${filename} (${bytes.length} B) and saved to Captures.`);
  };

  const handleExportJson = () => {
    if (packets.length === 0) {
      setSnifferStatus('Capture at least 1 packet before exporting JSON.');
      return;
    }
    const filename = `ble_sniffer_log_${Date.now()}.json`;
    downloadTextFile(formatSnifferExportJson(packets), filename, 'application/json');
    setSnifferStatus(`Exported ${packets.length} BLE packet(s) as JSON (${filename}).`);
  };

  const handleExportCsv = () => {
    if (packets.length === 0) {
      setSnifferStatus('Capture at least 1 packet before exporting CSV.');
      return;
    }
    const filename = `ble_sniffer_log_${Date.now()}.csv`;
    downloadTextFile(formatSnifferExportCsv(packets), filename, 'text/csv');
    setSnifferStatus(`Exported ${packets.length} BLE packet(s) as CSV (${filename}).`);
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(true);
      window.setTimeout(() => setCopiedHex(false), 1500);
    } catch {
      setCopiedHex(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="ble-packet-sniffer-panel">
      {/* Top Action Toolbar & Telemetry Strip */}
      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#14B8A6]">
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Real-Time BLE Packet Capture Sniffer</span>
              <span aria-hidden="true">·</span>
              <span className={isCapturing ? 'text-[#4ADE80]' : 'text-[#8A9DB2]'}>
                {isCapturing ? `Capturing ${formatDuration(elapsedSec)}` : 'Standby'}
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              Advertisement Payload &amp; GATT Characteristic Read Monitor
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ble-sniffer-toggle-btn"
              onClick={() => void handleToggleLiveSniffer()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isCapturing
                  ? 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
                  : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217]'
              }`}
            >
              {isCapturing ? (
                <>
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  Stop Sniffer
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Start Live Sniffer
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="ble-sniffer-gatt-btn"
              disabled={connectingGatt}
              onClick={() => void handleConnectAndReadGatt()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Bluetooth className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
              {connectingGatt ? 'Connecting...' : 'Connect & Read GATT'}
            </button>

            {connectedGattLabel && (
              <button
                type="button"
                onClick={handleDisconnectGatt}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#0B0F14] hover:bg-[#161E28] text-[#F59E0B] whitespace-nowrap shrink-0"
              >
                Disconnect {connectedGattLabel}
              </button>
            )}

            <button
              type="button"
              data-testid="ble-sniffer-sig-burst-btn"
              onClick={handleInjectSigBurst}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Load SIG Test Burst
            </button>
          </div>
        </div>

        {/* Metrics & Export Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums text-[#CBD5E1]">
            <span>
              Total: <strong className="text-[#F8FAFC]" data-testid="ble-sniffer-total-count">{stats.totalCount}</strong>
            </span>
            <span aria-hidden="true" className="text-[#334155]">·</span>
            <span>
              Advertisements: <strong className="text-[#14B8A6]" data-testid="ble-sniffer-adv-count">{stats.advCount}</strong>
            </span>
            <span aria-hidden="true" className="text-[#334155]">·</span>
            <span>
              GATT Reads: <strong className="text-[#38BDF8]" data-testid="ble-sniffer-gatt-count">{stats.gattReadCount}</strong>
            </span>
            <span aria-hidden="true" className="text-[#334155]">·</span>
            <span>
              Devices: <strong className="text-[#F8FAFC]">{stats.uniqueDevices}</strong>
            </span>
            <span aria-hidden="true" className="text-[#334155]">·</span>
            <span>
              Bytes: <strong className="text-[#F8FAFC]">{stats.totalBytes} B</strong>
            </span>
            {stats.avgRssiDbm !== null && (
              <>
                <span aria-hidden="true" className="text-[#334155]">·</span>
                <span>
                  Avg RSSI: <strong className="text-[#F59E0B]">{stats.avgRssiDbm} dBm</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ble-sniffer-save-captures-btn"
              onClick={handleSaveToCaptures}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Save to captures/
            </button>
            <button
              type="button"
              data-testid="ble-sniffer-export-pcap-btn"
              onClick={handleExportPcap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#161E28] text-[#14B8A6] whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export .pcap
            </button>
            <button
              type="button"
              data-testid="ble-sniffer-export-json-btn"
              onClick={handleExportJson}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] whitespace-nowrap shrink-0"
            >
              JSON
            </button>
            <button
              type="button"
              data-testid="ble-sniffer-export-csv-btn"
              onClick={handleExportCsv}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] whitespace-nowrap shrink-0"
            >
              CSV
            </button>
            <button
              type="button"
              data-testid="ble-sniffer-clear-btn"
              onClick={() => {
                onClearPackets();
                setSelectedPacketId(null);
                setSnifferStatus('Cleared BLE packet capture buffer.');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#1E2936] text-[#9FB0C3] hover:text-white whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        <p
          role="status"
          className="text-xs text-[#CBD5E1] bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3.5 py-2"
        >
          {snifferStatus}
        </p>

        {/* Filter & Search Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
              {(
                [
                  ['all', 'All Frames'],
                  ['advertisement', 'Advertisements'],
                  ['gatt-read', 'GATT Reads'],
                ] as Array<['all' | BlePacketCategory, string]>
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  data-testid={`ble-sniffer-filter-${cat}`}
                  onClick={() => setFilter((prev) => ({ ...prev, category: cat }))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter.category === cat
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by BLE channel"
              data-testid="ble-sniffer-channel-select"
              value={String(filter.channel)}
              onChange={(e) => {
                const v = e.target.value;
                setFilter((prev) => ({
                  ...prev,
                  channel:
                    v === '37' || v === '38' || v === '39'
                      ? (Number(v) as 37 | 38 | 39)
                      : v === 'gatt-link'
                        ? 'gatt-link'
                        : 'all',
                }));
              }}
              className="px-3 py-2 text-xs font-mono rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
            >
              <option value="all">All Channels</option>
              <option value="37">CH 37 (2402 MHz)</option>
              <option value="38">CH 38 (2426 MHz)</option>
              <option value="39">CH 39 (2480 MHz)</option>
              <option value="gatt-link">GATT ATT Link</option>
            </select>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-3.5 h-3.5 text-[#8A9DB2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search captured BLE packets"
              data-testid="ble-sniffer-search-input"
              value={filter.query}
              onChange={(e) => setFilter((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="Search MAC, name, UUID, hex..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Live Packet Stream Table (Left) + Dissector & Ingest (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live Packet Stream */}
        <div className="lg:col-span-7 rounded-xl border border-[#24303D] bg-[#11161D] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#222D3A] flex items-center justify-between gap-2">
            <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
              Live BLE Packet Capture Stream
            </h3>
            <span className="text-xs font-mono text-[#8A9DB2] tabular-nums">
              Showing {filteredPackets.length} of {packets.length}
            </span>
          </div>

          <div className="overflow-x-auto max-h-[470px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Device / Address</th>
                  <th className="py-2.5 px-3">UUID / Ch</th>
                  <th className="py-2.5 px-3">Decoded Summary</th>
                  <th className="py-2.5 px-3 text-right">RSSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D] tabular-nums">
                {filteredPackets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-5 text-center text-[#8A9DB2] space-y-3">
                      {packets.length === 0 ? (
                        <div className="space-y-2 max-w-md mx-auto">
                          <p className="text-[#CBD5E1] font-medium">
                            0 BLE packets captured yet.
                          </p>
                          <p className="text-xs leading-relaxed">
                            Click Start Live Sniffer to listen for nearby advertisements, use Connect &amp; Read GATT on an authorized peripheral, or load the Bluetooth SIG test burst to inspect AD TLV &amp; GATT read dissection.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-[#CBD5E1]">
                            No packets match the active category, channel, or search filter.
                          </p>
                          <button
                            type="button"
                            onClick={() => setFilter({ category: 'all', channel: 'all', query: '' })}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] text-[#14B8A6] hover:bg-[#1E2A38]"
                          >
                            Reset Filters
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredPackets.map((pkt) => {
                    const isSelected = selectedPacket?.id === pkt.id;
                    return (
                      <tr
                        key={pkt.id}
                        data-testid={`ble-sniffer-row-${pkt.seq}`}
                        onClick={() => setSelectedPacketId(pkt.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#17222D]' : 'hover:bg-[#141B24]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono text-[#8A9DB2]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPacketId(pkt.id);
                            }}
                            aria-label={`Inspect packet ${pkt.seq} ${pkt.pduType} from ${pkt.deviceName}`}
                            className="text-left font-mono text-[#F8FAFC] hover:text-[#14B8A6] focus:outline-none focus-visible:underline"
                          >
                            {pkt.seq}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          <span
                            className={
                              pkt.category === 'gatt-read'
                                ? 'text-[#38BDF8] font-semibold'
                                : 'text-[#14B8A6] font-semibold'
                            }
                          >
                            {pkt.pduType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#F8FAFC] truncate max-w-[150px]">
                            {pkt.deviceName}
                          </div>
                          <div className="font-mono text-[11px] text-[#8A9DB2]">
                            {pkt.macOrDeviceId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">
                          {pkt.category === 'gatt-read'
                            ? `${pkt.serviceUuid ?? '—'} / ${pkt.characteristicUuid ?? '—'}`
                            : pkt.channel
                              ? `CH ${pkt.channel} (${pkt.freqMhz})`
                              : pkt.serviceUuid ?? 'ADV'}
                        </td>
                        <td className="py-2.5 px-3 text-[#CBD5E1] max-w-[230px]">
                          <div className="truncate">{pkt.decodedSummary}</div>
                          <div className="font-mono text-[11px] text-[#8A9DB2] truncate">
                            {pkt.rawHex || '(no payload bytes)'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-right text-[#F59E0B] whitespace-nowrap">
                          {pkt.rssiDbm !== null ? `${pkt.rssiDbm} dBm` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Packet Dissector & Frame Ingest */}
        <div className="lg:col-span-5 space-y-5">
          {/* Packet Dissector */}
          <div
            data-testid="ble-sniffer-inspector"
            className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#222D3A] pb-3">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  Packet Payload Dissector
                </h3>
              </div>
              {selectedPacket && (
                <span className="font-mono text-xs text-[#9FB0C3] tabular-nums">
                  Frame #{selectedPacket.seq} · {selectedPacket.byteLength} B
                </span>
              )}
            </div>

            {!selectedPacket ? (
              <p className="text-xs text-[#8A9DB2] py-4">
                Select any captured advertisement or GATT characteristic read packet on the left to inspect its TLV fields, decoded values, and hex dump.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px] bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">PDU / Operation</span>
                    <span className="text-[#14B8A6] font-semibold">{selectedPacket.pduType}</span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">Device / Identifier</span>
                    <span className="text-[#F8FAFC] font-semibold truncate block">
                      {selectedPacket.deviceName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">MAC / Device ID</span>
                    <span className="text-[#CBD5E1] break-all">{selectedPacket.macOrDeviceId}</span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">
                      {selectedPacket.category === 'gatt-read' ? 'ATT Handle / Props' : 'RF Channel / Vendor'}
                    </span>
                    <span className="text-[#CBD5E1]">
                      {selectedPacket.category === 'gatt-read'
                        ? `${selectedPacket.attHandle ?? 'GATT'} · ${selectedPacket.properties.join(', ')}`
                        : `${selectedPacket.channel ? `CH ${selectedPacket.channel} (${selectedPacket.freqMhz} MHz)` : 'Host BLE'} · ${selectedPacket.vendorHint ?? 'Generic'}`}
                    </span>
                  </div>
                </div>

                {selectedPacket.category === 'advertisement' ? (
                  <div className="space-y-2">
                    <span className="font-semibold text-[#F8FAFC] block">
                      Parsed AD TLV Structures ({selectedPacket.adStructures.length})
                    </span>
                    {selectedPacket.adStructures.length === 0 ? (
                      <p className="text-[#8A9DB2]">{selectedPacket.decodedSummary}</p>
                    ) : (
                      <div className="divide-y divide-[#1E2936] border border-[#222D3A] rounded-lg bg-[#0B0F14]">
                        {selectedPacket.adStructures.map((ad, idx) => (
                          <div
                            key={`${ad.typeHex}-${idx}`}
                            className="px-3 py-2 flex items-start justify-between gap-2 font-mono text-[11px]"
                          >
                            <span className="text-[#38BDF8] shrink-0">
                              {ad.typeHex} {ad.typeName}
                            </span>
                            <span className="text-[#F8FAFC] text-right break-all">{ad.decoded}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <span className="font-semibold text-[#F8FAFC] block">
                      GATT Characteristic Read Decode
                    </span>
                    <div className="border border-[#222D3A] rounded-lg bg-[#0B0F14] divide-y divide-[#1E2936] font-mono text-[11px]">
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#8A9DB2]">Service UUID</span>
                        <span className="text-[#38BDF8]">{selectedPacket.serviceUuid}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#8A9DB2]">Characteristic UUID</span>
                        <span className="text-[#14B8A6]">{selectedPacket.characteristicUuid}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#8A9DB2]">Decoded Value</span>
                        <span className="text-[#F8FAFC] font-semibold">{selectedPacket.decodedSummary}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#8A9DB2]">UTF-8 / Decimal</span>
                        <span className="text-[#CBD5E1]">
                          {selectedPacket.utf8Preview} · [{selectedPacket.decimalBytes.join(', ')}]
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Hex + ASCII Dump */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F8FAFC]">Raw Payload Hex &amp; ASCII</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleCopyHex(selectedPacket.rawHex)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#9FB0C3] hover:text-white"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        {copiedHex ? 'Copied' : 'Copy Hex'}
                      </button>
                      {onLoadHexPayload && selectedPacket.rawHex && (
                        <button
                          type="button"
                          data-testid="ble-sniffer-send-to-decoder-btn"
                          onClick={() =>
                            onLoadHexPayload(
                              selectedPacket.rawHex,
                              `BLE Sniffer #${selectedPacket.seq} (${selectedPacket.deviceName})`
                            )
                          }
                          className="text-[11px] font-semibold text-[#14B8A6] hover:underline"
                        >
                          Load in GATT Decoder
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#090C10] border border-[#222D3A] p-3 font-mono text-[11px] space-y-1 overflow-x-auto tabular-nums">
                    {hexDumpRows.length === 0 ? (
                      <span className="text-[#8A9DB2]">(0 payload bytes)</span>
                    ) : (
                      hexDumpRows.map((row) => (
                        <div key={row.offsetHex} className="whitespace-pre text-[#CBD5E1]">
                          <span className="text-[#64748B]">{row.offsetHex}:</span>{' '}
                          <span className="text-[#5EEAD4]">{row.hexCols}</span>{' '}
                          <span className="text-[#8A9DB2]">| {row.ascii}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Raw Hex / btmon / GATT Ingest */}
          <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-3">
            <label htmlFor="ble-sniffer-ingest-input" className="block text-xs font-semibold text-[#F8FAFC]">
              Ingest Raw BLE Hex, GATT Read, or btmon / Heltec Stream
            </label>
            <textarea
              id="ble-sniffer-ingest-input"
              data-testid="ble-sniffer-ingest-input"
              rows={3}
              value={ingestText}
              onChange={(e) => setIngestText(e.target.value)}
              placeholder={`02 01 06 0A 09 4B 6F 61 6C 61 54 61 67 00\nGATT|KoalaTag|D8:3A:DD:10:44:9B|0x180F|0x2A19|54|0x0014`}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] font-mono text-xs placeholder:text-[#5B6E82] focus:outline-none focus:border-[#14B8A6]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#8A9DB2]">
                Supports AD TLV hex, GATT|..., GATT_READ, PLATYPUS|BLE, and ubertooth-btle logs
              </span>
              <button
                type="button"
                data-testid="ble-sniffer-ingest-btn"
                onClick={handleIngestFrames}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Ingest Frames
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
