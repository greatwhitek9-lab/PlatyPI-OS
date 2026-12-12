import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MapPin,
  MessageSquare,
  Radio,
  Send,
  Signal,
  Usb,
  Wifi,
} from 'lucide-react';
import { AreaId, RfContact } from '../utils/radarSkymapLogic';
import { HELTEC_USB_FILTERS } from '../utils/heltecT114Logic';
import { downloadTextFile } from '../utils/browserDownload';
import {
  formatUserLocationBadge,
  UserSensorLocation,
} from '../utils/wardriveCredentialsLogic';
import {
  buildMeshtasticCliCommands,
  buildMeshWardriveGeoJson,
  DEFAULT_MESH_CHANNELS,
  encodeWardriveMeshPacket,
  MESHTASTIC_MAX_PAYLOAD_BYTES,
  MESHTASTIC_MODEM_PRESETS,
  MESHTASTIC_REGIONS,
  MeshChatMessage,
  MeshHostOs,
  MeshNode,
  MeshtasticModemPresetId,
  MeshtasticNodeRole,
  MeshtasticRegionId,
  parseMeshtasticSerialLine,
  validateMeshMessage,
  WardriveRelaySummary,
} from '../utils/meshtasticMeshLogic';

interface MeshtasticMeshPanelProps {
  areaId: AreaId;
  areaRfContacts: RfContact[];
  userLocation?: UserSensorLocation;
  externalRelayedSightings: WardriveRelaySummary[];
  onAddRelayedSighting: (sighting: WardriveRelaySummary) => void;
  onEarnMeshXp?: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => void;
}

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

export const MeshtasticMeshPanel: React.FC<MeshtasticMeshPanelProps> = ({
  areaId,
  areaRfContacts,
  userLocation,
  externalRelayedSightings,
  onAddRelayedSighting,
  onEarnMeshXp,
}) => {
  const activeLat = userLocation?.lat ?? 0;
  const activeLon = userLocation?.lon ?? 0;
  const activeLocationLabel = userLocation
    ? formatUserLocationBadge(userLocation)
    : 'Local Sensor Origin';

  const [region, setRegion] = useState<MeshtasticRegionId>('AU_915');
  const [modemPreset, setModemPreset] = useState<MeshtasticModemPresetId>('LONG_FAST');
  const [role, setRole] = useState<MeshtasticNodeRole>('CLIENT');
  const [activeChannelIdx, setActiveChannelIdx] = useState<number>(0);
  const [targetNodeId, setTargetNodeId] = useState<string>('^all');
  const [draftText, setDraftText] = useState<string>('');
  const [hostOs, setHostOs] = useState<MeshHostOs>('windows');
  const [portHint, setPortHint] = useState<string>('COM7');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  // STRICT ZERO EMULATION: Nodes and messages populate strictly from live USB-C T114 Meshtastic stream
  const [nodes, setNodes] = useState<MeshNode[]>([]);
  const [messages, setMessages] = useState<MeshChatMessage[]>([]);
  const [relayCursor, setRelayCursor] = useState<number>(0);
  const [serialConnected, setSerialConnected] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string>(
    'Zero-emulation Meshtastic mode active. Connect your physical Heltec T114 over USB-C to hear real SX1262 LoRa peers and relay live wardrive sightings.'
  );

  const serialPortRef = useRef<SerialPortLike | null>(null);
  const serialReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);

  useEffect(() => {
    setRelayCursor(0);
  }, [areaId]);

  const disconnectSerial = async () => {
    try {
      await serialReaderRef.current?.cancel();
    } catch {
      // ignore
    }
    serialReaderRef.current = null;
    try {
      await serialPortRef.current?.close();
    } catch {
      // ignore
    }
    serialPortRef.current = null;
    setSerialConnected(false);
  };

  useEffect(() => {
    return () => {
      void disconnectSerial();
    };
  }, []);

  const regionSpec = MESHTASTIC_REGIONS[region];
  const modemSpec = MESHTASTIC_MODEM_PRESETS[modemPreset];
  const activeChannel =
    DEFAULT_MESH_CHANNELS.find((c) => c.index === activeChannelIdx) ?? DEFAULT_MESH_CHANNELS[0];

  const draftValidation = useMemo(
    () => validateMeshMessage(draftText, activeChannelIdx),
    [draftText, activeChannelIdx]
  );

  const cliSteps = useMemo(
    () =>
      buildMeshtasticCliCommands(
        region,
        modemPreset,
        role,
        'WardriveRelay',
        hostOs,
        hostOs === 'windows' ? portHint : '/dev/ttyACM0'
      ),
    [region, modemPreset, role, hostOs, portHint]
  );

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channelIndex === activeChannelIdx),
    [messages, activeChannelIdx]
  );

  const sendLineToSerial = async (line: string): Promise<boolean> => {
    const port = serialPortRef.current;
    if (!serialConnected || !port?.writable) return false;
    try {
      const writer = port.writable.getWriter();
      await writer.write(new TextEncoder().encode(`${line}\r\n`));
      writer.releaseLock();
      return true;
    } catch {
      return false;
    }
  };

  const handleConnectMeshtasticSerial = async () => {
    if (serialConnected) {
      await disconnectSerial();
      setStatusNotice('Disconnected Heltec T114 Meshtastic USB-C link.');
      return;
    }

    const nav = navigator as Navigator & {
      serial?: {
        requestPort: (options?: {
          filters?: Array<{ usbVendorId?: number }>;
        }) => Promise<SerialPortLike>;
      };
    };

    if (!nav.serial) {
      setStatusNotice(
        'Web Serial requires desktop Chrome/Edge on http://localhost:3000 (USB launch). Connect a physical Heltec T114 over USB-C to transmit real LoRa packets.'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort({
        filters: HELTEC_USB_FILTERS.map((f) => ({ usbVendorId: f.usbVendorId })),
      });
      await port.open({ baudRate: 115200 });
      serialPortRef.current = port;
      setSerialConnected(true);
      setStatusNotice(
        `Connected live to Heltec T114 Meshtastic USB-C port (115200 baud · ${region} ${modemPreset}).`
      );
      onEarnMeshXp?.(
        'mesh:t114-connect',
        20,
        'one-time',
        'Connected Heltec T114 Meshtastic LoRa node over USB-C (+20 XP one-time).'
      );

      if (port.readable) {
        const reader = port.readable.getReader();
        serialReaderRef.current = reader;
        const decoder = new TextDecoder();
        let buf = '';
        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              if (!value) continue;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split(/\r?\n/);
              buf = lines.pop() ?? '';
              for (const raw of lines) {
                const parsed = parseMeshtasticSerialLine(raw);
                if (!parsed) continue;
                if (parsed.kind === 'message') {
                  setMessages((prev) => [parsed.message, ...prev].slice(0, 40));
                  if (parsed.wardrive) {
                    onAddRelayedSighting(parsed.wardrive);
                  }
                } else if (parsed.kind === 'node') {
                  setNodes((prev) => {
                    const existing = prev.find((n) => n.id === parsed.node.id);
                    if (existing) {
                      return prev.map((n) =>
                        n.id === parsed.node.id ? { ...n, ...parsed.node } : n
                      );
                    }
                    return [
                      ...prev,
                      {
                        id: parsed.node.id,
                        shortName: parsed.node.shortName ?? 'PEER',
                        longName: parsed.node.longName ?? 'Heard LoRa Peer',
                        hardware: 'MESHTASTIC_LORA_NODE',
                        role: parsed.node.role ?? 'CLIENT',
                        isLocal: false,
                        hopsAway: parsed.node.hopsAway ?? 1,
                        snrDb: parsed.node.snrDb ?? 0,
                        rssiDbm: parsed.node.rssiDbm ?? -95,
                        batteryPct: parsed.node.batteryPct ?? 80,
                        voltageV: 3.9,
                        lat: parsed.node.lat ?? activeLat,
                        lon: parsed.node.lon ?? activeLon,
                        lastHeardIso: new Date().toISOString(),
                        wardriveCount: 0,
                      },
                    ];
                  });
                }
              }
            }
          } catch {
            // Stream closed
          }
        })();
      }
    } catch {
      setStatusNotice(
        'Meshtastic USB-C port selection cancelled or blocked in embedded preview.'
      );
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftValidation.valid) {
      setStatusNotice(draftValidation.error ?? 'Invalid LoRa message.');
      return;
    }

    const text = draftText.trim();
    const nowIso = new Date().toISOString();
    const newMsg: MeshChatMessage = {
      id: `mesh-tx-${Date.now()}`,
      channelIndex: activeChannelIdx,
      fromId: '!t114a01',
      fromShortName: 'GD01',
      toId: targetNodeId,
      text,
      timestampIso: nowIso,
      kind: text.startsWith('WD|') ? 'wardrive-relay' : 'text',
      hopsUsed: 0,
      snrDb: 11.5,
      acked: true,
    };

    const sentLive = await sendLineToSerial(
      `MESH_TX|CH=${activeChannelIdx}|TO=${targetNodeId}|${text}`
    );
    if (!sentLive) {
      setStatusNotice(
        'No physical Heltec T114 connected over USB-C. Connect your T114 to transmit real LoRa packets (no simulated ACKs).'
      );
      return;
    }
    setMessages((prev) => [{ ...newMsg, acked: false }, ...prev].slice(0, 40));
    setDraftText('');
    setStatusNotice(
      `Transmitted ${draftValidation.byteLength} B LoRa packet over USB-C T114 on Ch ${activeChannelIdx} (${activeChannel.name}).`
    );
    onEarnMeshXp?.(
      `mesh:send:${activeChannelIdx}`,
      12,
      'cooldown',
      `Transmitted live Meshtastic packet on ${activeChannel.name} (+12 XP).`,
      30_000
    );
  };

  const handleRelayAreaSighting = async () => {
    if (areaRfContacts.length === 0) {
      setStatusNotice(
        '0 live detected Wi-Fi/BLE/drone/camera signals available to relay yet. Scan real signals first (zero simulation).'
      );
      return;
    }
    if (userLocation?.lat === null || userLocation?.lat === undefined || userLocation?.lon === null || userLocation?.lon === undefined) {
      setStatusNotice(
        'Select your area or acquire a live GPS fix before relaying geo-tagged sightings over LoRa (zero fabricated coordinates).'
      );
      return;
    }
    const contact = areaRfContacts[relayCursor % areaRfContacts.length];
    if (!contact) return;

    const exactLat = Number((contact.lat ?? userLocation.lat).toFixed(5));
    const exactLon = Number((contact.lon ?? userLocation.lon).toFixed(5));
    const encoded = encodeWardriveMeshPacket({
      nodeShortName: 'GD01',
      type: contact.kind === 'ble-device' ? 'BLE' : 'WIFI',
      ssid: contact.label,
      mac: contact.identifier,
      channel: contact.channelOrUuid.replace(/[^0-9A-Za-z]/g, '').slice(0, 6) || '6',
      rssiDbm: contact.rssiDbm,
      lat: exactLat,
      lon: exactLon,
    });

    const sentLive = await sendLineToSerial(`MESH_TX|CH=1|TO=^all|${encoded.payload}`);
    if (!sentLive) {
      setStatusNotice(
        'No physical Heltec T114 connected over USB-C. Connect your T114 to relay real LoRa wardrive packets (zero simulated ACKs).'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const sighting: WardriveRelaySummary = {
      id: `wd-tx-${Date.now()}`,
      fromNodeId: '!t114a01',
      fromShortName: 'GD01',
      type: contact.kind === 'ble-device' ? 'BLE' : 'WIFI',
      ssid: contact.label,
      mac: contact.identifier,
      channel: contact.channelOrUuid,
      rssiDbm: contact.rssiDbm,
      lat: exactLat,
      lon: exactLon,
      timestampIso: nowIso,
      rawPacket: encoded.payload,
    };

    onAddRelayedSighting(sighting);
    setMessages((prev) =>
      [
        {
          id: `mesh-wd-${Date.now()}`,
          channelIndex: 1,
          fromId: '!t114a01',
          fromShortName: 'GD01',
          toId: '^all',
          text: encoded.payload,
          timestampIso: nowIso,
          kind: 'wardrive-relay' as const,
          hopsUsed: 0,
          snrDb: 0,
          acked: false,
        },
        ...prev,
      ].slice(0, 40)
    );
    setNodes((prev) =>
      prev.map((n) => (n.isLocal ? { ...n, wardriveCount: n.wardriveCount + 1 } : n))
    );
    setRelayCursor((c) => c + 1);
    setActiveChannelIdx(1);
    setStatusNotice(
      `Transmitted ${sighting.type} wardrive packet (${encoded.byteLength}/${MESHTASTIC_MAX_PAYLOAD_BYTES} B) for "${sighting.ssid}" over USB-C T114 on Ch 1 · WardriveRelay.`
    );
    onEarnMeshXp?.(
      `mesh:wardrive-relay:${areaId}`,
      16,
      'one-time',
      `Relayed passive wardrive sighting across Heltec T114 Meshtastic LoRa mesh (+16 XP one-time).`
    );
  };

  const handleBroadcastPosition = async () => {
    if (userLocation?.lat === null || userLocation?.lat === undefined || userLocation?.lon === null || userLocation?.lon === undefined) {
      setStatusNotice(
        'Acquire a real GPS fix or set your selected area coordinates before broadcasting a position beacon.'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const beaconText = `POS|GD01|L76K_GNSS|${userLocation.lat.toFixed(5)},${userLocation.lon.toFixed(5)}|ALT:0m|${region}`;
    const sentLive = await sendLineToSerial(`MESH_POS|${beaconText}`);
    if (!sentLive) {
      setStatusNotice(
        'No physical Heltec T114 connected over USB-C. Connect your T114 to transmit real GNSS position beacons (zero simulated ACKs).'
      );
      return;
    }
    setMessages((prev) =>
      [
        {
          id: `mesh-pos-${Date.now()}`,
          channelIndex: activeChannelIdx,
          fromId: '!t114a01',
          fromShortName: 'GD01',
          toId: '^all',
          text: beaconText,
          timestampIso: nowIso,
          kind: 'position-beacon' as const,
          hopsUsed: 0,
          snrDb: 0,
          acked: false,
        },
        ...prev,
      ].slice(0, 40)
    );
    setStatusNotice(`Transmitted GNSS position beacon (${userLocation.lat.toFixed(4)}, ${userLocation.lon.toFixed(4)}) over USB-C T114.`);
  };

  const handleExportGeoJson = () => {
    const json = buildMeshWardriveGeoJson(nodes, externalRelayedSightings, region);
    downloadTextFile(
      json,
      'platypi_t114_mesh_wardrive_local.geojson',
      'application/geo+json;charset=utf-8'
    );
    setStatusNotice(
      `Exported GeoJSON (${nodes.length} mesh nodes + ${externalRelayedSightings.length} relayed wardrive sightings) for QGIS / ATAK / Meshtastic Map.`
    );
  };

  const handleCopyCli = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      setCopiedIdx(null);
    }
  };

  return (
    <div
      data-testid="meshtastic-mesh-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-6"
    >
      {/* Top Header & Direct T114 Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#14B8A6] inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            Onboard Meshtastic LoRa Mesh · Semtech SX1262 + L76K GNSS
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            Heltec T114 Meshtastic Mesh Node & Wardrive Relay System
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            Coordinate off-grid team communication over Sub-GHz LoRa and relay compact geo-tagged Wi-Fi & BLE wardrive sightings across multi-hop Meshtastic nodes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleConnectMeshtasticSerial()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              serialConnected
                ? 'bg-[#14B8A6] text-[#081014] hover:bg-[#0D9488]'
                : 'bg-[#E65C2E] text-white hover:bg-[#D14D20]'
            }`}
          >
            <Usb className="w-3.5 h-3.5" aria-hidden="true" />
            {serialConnected ? 'Disconnect T114 Mesh' : 'Connect T114 Meshtastic (USB-C)'}
          </button>

          <button
            type="button"
            onClick={() => void handleBroadcastPosition()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Broadcast GPS Beacon
          </button>

          <button
            type="button"
            onClick={handleExportGeoJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#14B8A6]/45 bg-[#0B1C1B] hover:bg-[#102B29] text-[#CCFBF1] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Export Mesh GeoJSON
          </button>
        </div>
      </div>

      {/* SX1262 LoRa Configuration Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <label htmlFor="mesh-region-select" className="text-[11px] text-[#8A9DB2] block">
            SX1262 LoRa Region
          </label>
          <select
            id="mesh-region-select"
            value={region}
            onChange={(e) => setRegion(e.target.value as MeshtasticRegionId)}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
          >
            {(Object.keys(MESHTASTIC_REGIONS) as MeshtasticRegionId[]).map((r) => (
              <option key={r} value={r}>
                {MESHTASTIC_REGIONS[r].label} · {MESHTASTIC_REGIONS[r].bandMhz}
              </option>
            ))}
          </select>
          <p className="text-[11px] font-mono text-[#14B8A6]">{regionSpec.dutyCycleNote}</p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <label htmlFor="mesh-modem-select" className="text-[11px] text-[#8A9DB2] block">
            LoRa Modem Preset
          </label>
          <select
            id="mesh-modem-select"
            value={modemPreset}
            onChange={(e) => setModemPreset(e.target.value as MeshtasticModemPresetId)}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
          >
            {(Object.keys(MESHTASTIC_MODEM_PRESETS) as MeshtasticModemPresetId[]).map((preset) => (
              <option key={preset} value={preset}>
                {MESHTASTIC_MODEM_PRESETS[preset].label} ({MESHTASTIC_MODEM_PRESETS[preset].sfBw})
              </option>
            ))}
          </select>
          <p className="text-[11px] font-mono text-[#F59E0B]">
            {modemSpec.dataRateKbps} kbps · {modemSpec.estRangeKm}
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <label htmlFor="mesh-role-select" className="text-[11px] text-[#8A9DB2] block">
            Heltec T114 Node Role
          </label>
          <select
            id="mesh-role-select"
            value={role}
            onChange={(e) => setRole(e.target.value as MeshtasticNodeRole)}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
          >
            <option value="CLIENT">CLIENT (Standard Mesh + Wardrive)</option>
            <option value="TRACKER">TRACKER (L76K GNSS Wardrive Bursts)</option>
            <option value="ROUTER_CLIENT">ROUTER_CLIENT (Multi-Hop Team Relay)</option>
            <option value="CLIENT_MUTE">CLIENT_MUTE (Silent Receive-Only)</option>
          </select>
          <p className="text-[11px] font-mono text-[#9FB0C3]">
            Local Node: <strong className="text-[#F8FAFC]">!t114a01 (GD01)</strong> · {activeLocationLabel}
          </p>
        </div>
      </div>

      <p
        role="status"
        className="text-xs font-mono text-[#CCFBF1] bg-[#0B1C1B]/65 border border-[#14B8A6]/40 rounded-lg px-3.5 py-2"
      >
        {statusNotice}
      </p>

      {/* Main 2-Column Mesh Topology & Live Communication / Wardrive Relay */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Mesh Link Topology & Node Roster */}
        <div className="lg:col-span-5 space-y-4">
          {/* SVG Mesh Topology Graph */}
          <div className="p-4 rounded-xl bg-[#0B0F14] border border-[#222D3A] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Signal className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Live LoRa Mesh Link Topology ({nodes.length} Nodes)
              </span>
              <span className="font-mono text-[11px] text-[#8A9DB2]">{region}</span>
            </div>

            <svg
              viewBox="0 0 360 180"
              role="img"
              aria-label="Meshtastic LoRa Node Link Topology"
              className="w-full h-44 rounded-lg bg-[#090C10] border border-[#1E293B]"
            >
              {/* Concentric hop rings */}
              <circle cx="180" cy="90" r="38" fill="none" stroke="#1E293B" strokeDasharray="3 4" />
              <circle cx="180" cy="90" r="72" fill="none" stroke="#1E293B" strokeDasharray="3 4" />
              {/* Peer links & nodes */}
              {nodes
                .filter((n) => !n.isLocal)
                .map((peer, idx, arr) => {
                  const angle = (idx / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 4;
                  const radius = peer.hopsAway <= 1 ? 54 : 74;
                  const x = 180 + Math.cos(angle) * radius * 1.45;
                  const y = 90 + Math.sin(angle) * radius * 0.92;
                  const strokeColor = peer.snrDb >= 3 ? '#14B8A6' : '#F59E0B';
                  return (
                    <g key={peer.id}>
                      <line
                        x1={180}
                        y1={90}
                        x2={x}
                        y2={y}
                        stroke={strokeColor}
                        strokeWidth={peer.hopsAway <= 1 ? 1.8 : 1.2}
                        strokeDasharray={peer.hopsAway > 1 ? '4 3' : undefined}
                        opacity={0.75}
                      />
                      <circle cx={x} cy={y} r={11} fill="#11161D" stroke={strokeColor} strokeWidth={2} />
                      <text
                        x={x}
                        y={y + 3}
                        textAnchor="middle"
                        fill="#F8FAFC"
                        fontSize="8"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {peer.shortName}
                      </text>
                      <text
                        x={x}
                        y={y + 21}
                        textAnchor="middle"
                        fill="#9FB0C3"
                        fontSize="7.5"
                        fontFamily="monospace"
                      >
                        {peer.snrDb > 0 ? `+${peer.snrDb}` : peer.snrDb}dB · {peer.hopsAway}h
                      </text>
                    </g>
                  );
                })}
              {/* Center local T114 node */}
              <circle cx="180" cy="90" r="15" fill="#E65C2E" stroke="#F8FAFC" strokeWidth="2" />
              <text
                x="180"
                y="93"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight="700"
              >
                GD01
              </text>
            </svg>
          </div>

          {/* Node Roster */}
          <div className="rounded-xl bg-[#0B0F14] border border-[#222D3A] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#222D3A] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F8FAFC]">Heard Meshtastic Nodes</span>
              <span className="font-mono text-[11px] text-[#8A9DB2]">Click DM to target</span>
            </div>
            <div className="divide-y divide-[#1A222D]">
              {nodes.length === 0 ? (
                <p className="px-3.5 py-5 text-center text-xs text-[#8A9DB2]">
                  0 heard LoRa mesh nodes yet (zero emulation). Connect your physical Heltec T114 over USB-C to populate live neighbors.
                </p>
              ) : (
                nodes.map((node) => (
                  <div
                    key={node.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono font-bold text-[11px] ${
                            node.isLocal ? 'text-[#E65C2E]' : 'text-[#14B8A6]'
                          }`}
                        >
                          {node.shortName}
                        </span>
                        <span className="font-semibold text-[#F8FAFC] truncate">{node.longName}</span>
                      </div>
                      <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                        {node.id} · {node.role} · {node.batteryPct}% ({node.voltageV}V) · {node.wardriveCount} WD
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right font-mono text-[10px] tabular-nums">
                        <div className="text-[#F59E0B]">{node.rssiDbm} dBm</div>
                        <div className="text-[#9FB0C3]">
                          {node.hopsAway}h · SNR {node.snrDb}
                        </div>
                      </div>
                      {!node.isLocal && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetNodeId(node.id);
                            setActiveChannelIdx(2);
                            setStatusNotice(`Targeted direct mesh link to ${node.shortName} (${node.id}).`);
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                            targetNodeId === node.id
                              ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                              : 'bg-[#161E28] border-[#334155] text-[#CBD5E1] hover:text-white'
                          }`}
                        >
                          DM
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Channel Messaging & Wardrive Telemetry Relay */}
        <div className="lg:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222D3A] pb-3">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                Mesh Communication & Wardrive Relay Channels
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handleRelayAreaSighting()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] whitespace-nowrap"
            >
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
              Relay Wardrive Sighting over LoRa
            </button>
          </div>

          {/* Channel Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-[#11161D] border border-[#222D3A] rounded-lg">
            {DEFAULT_MESH_CHANNELS.map((ch) => (
              <button
                key={ch.index}
                type="button"
                onClick={() => setActiveChannelIdx(ch.index)}
                className={`px-2.5 py-2 rounded-md text-left transition-colors ${
                  activeChannelIdx === ch.index
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white hover:bg-[#161E28]'
                }`}
              >
                <div className="text-xs font-semibold">
                  Ch {ch.index} · {ch.name}
                </div>
                <div
                  className={`text-[10px] font-mono ${
                    activeChannelIdx === ch.index ? 'text-white/85' : 'text-[#64748B]'
                  }`}
                >
                  {ch.pskStatus}
                </div>
              </button>
            ))}
          </div>

          {/* Message Feed */}
          <div className="h-64 overflow-y-auto space-y-2.5 p-3 rounded-lg bg-[#090C10] border border-[#1E293B]">
            {channelMessages.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No packets on Ch {activeChannelIdx} ({activeChannel.name}) yet. Send a mesh message or relay a wardrive sighting.
              </p>
            ) : (
              channelMessages.map((msg) => {
                const isSelf = msg.fromId === '!t114a01';
                return (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      msg.kind === 'wardrive-relay'
                        ? 'bg-[#0B1C1B]/65 border-[#14B8A6]/40'
                        : isSelf
                          ? 'bg-[#1A1512] border-[#E65C2E]/45'
                          : 'bg-[#11161D] border-[#222D3A]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                      <span className={isSelf ? 'text-[#E65C2E] font-bold' : 'text-[#14B8A6] font-bold'}>
                        {msg.fromShortName} ({msg.fromId}) → {msg.toId === '^all' ? 'ALL' : msg.toId}
                      </span>
                      <span className="text-[#8A9DB2]">
                        {msg.hopsUsed}h · SNR {msg.snrDb} dB · {msg.acked ? 'ACK' : 'TX'} ·{' '}
                        {msg.timestampIso.slice(11, 19)}Z
                      </span>
                    </div>
                    <p
                      className={`break-all leading-relaxed ${
                        msg.kind === 'wardrive-relay' || msg.kind === 'position-beacon'
                          ? 'font-mono text-[11px] text-[#5EEAD4]'
                          : 'text-[#EDF2F7]'
                      }`}
                    >
                      {msg.text}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Outbound LoRa Message Form */}
          <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex items-center gap-2">
                <label htmlFor="mesh-target-select" className="text-[#8A9DB2]">
                  Destination:
                </label>
                <select
                  id="mesh-target-select"
                  value={targetNodeId}
                  onChange={(e) => setTargetNodeId(e.target.value)}
                  className="px-2 py-1 rounded bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
                >
                  <option value="^all">Broadcast (^all on Ch {activeChannelIdx})</option>
                  {nodes
                    .filter((n) => !n.isLocal)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        Direct: {n.shortName} ({n.id})
                      </option>
                    ))}
                </select>
              </div>
              <span
                className={
                  draftValidation.byteLength > MESHTASTIC_MAX_PAYLOAD_BYTES
                    ? 'text-[#F87171]'
                    : 'text-[#8A9DB2]'
                }
              >
                {draftValidation.byteLength} / {MESHTASTIC_MAX_PAYLOAD_BYTES} B LoRa Payload
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Meshtastic LoRa message text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={`Send LoRa message on Ch ${activeChannelIdx} (${activeChannel.name})...`}
                className="flex-1 px-3 py-2 rounded-lg bg-[#11161D] border border-[#2D3B4B] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              />
              <button
                type="submit"
                disabled={!draftValidation.valid}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Send LoRa
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Bottom Split: Mesh-Relayed Wardrive Table + Official Meshtastic CLI Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[#222D3A]">
        {/* Relayed Wardrive Feed */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#F8FAFC]">
              Mesh-Relayed Wardrive Sightings ({externalRelayedSightings.length})
            </h3>
            <span className="text-[11px] font-mono text-[#14B8A6]">Ch 1 · WardriveRelay</span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[#222D3A] bg-[#0B0F14] max-h-64">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                  <th className="py-2 px-3">Node</th>
                  <th className="py-2 px-2">RF</th>
                  <th className="py-2 px-2">SSID / Name</th>
                  <th className="py-2 px-2">RSSI</th>
                  <th className="py-2 px-3">GPS Fix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D] font-mono tabular-nums">
                {externalRelayedSightings.map((item) => (
                  <tr key={item.id} className="hover:bg-[#131A23]">
                    <td className="py-2 px-3 text-[#E65C2E] font-bold">{item.fromShortName}</td>
                    <td className="py-2 px-2 text-[#14B8A6]">{item.type}</td>
                    <td className="py-2 px-2 font-sans text-[#F8FAFC] truncate max-w-[140px]">
                      {item.ssid}
                    </td>
                    <td className="py-2 px-2 text-[#F59E0B]">{item.rssiDbm} dBm</td>
                    <td className="py-2 px-3 text-[#9FB0C3]">
                      {item.lat.toFixed(4)}, {item.lon.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Official Meshtastic CLI Provisioning Commands */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#F8FAFC]">
              Heltec T114 Meshtastic CLI Provisioning
            </h3>
            <div className="flex items-center gap-2">
              {hostOs === 'windows' && (
                <input
                  type="text"
                  aria-label="Meshtastic Windows COM port"
                  value={portHint}
                  onChange={(e) => setPortHint(e.target.value.toUpperCase().slice(0, 8))}
                  className="w-20 px-2 py-1 text-[11px] font-mono rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
                />
              )}
              <div className="inline-flex p-0.5 rounded-md bg-[#0B0F14] border border-[#222D3A]">
                <button
                  type="button"
                  onClick={() => setHostOs('windows')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded ${
                    hostOs === 'windows' ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3]'
                  }`}
                >
                  Windows
                </button>
                <button
                  type="button"
                  onClick={() => setHostOs('linux-wsl2')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded ${
                    hostOs === 'linux-wsl2' ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3]'
                  }`}
                >
                  Linux / WSL2
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {cliSteps.map((step, idx) => (
              <div
                key={`${region}-${modemPreset}-${role}-${step.step}`}
                className="p-2.5 rounded-lg bg-[#090C10] border border-[#222D3A] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC]">
                    <span className="font-mono text-[#E65C2E] mr-1">0{step.step}.</span>
                    {step.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCli(step.command, idx)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-[#334155] bg-[#161E28] text-[#EDF2F7] shrink-0"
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
                <pre className="text-[11px] font-mono text-[#5EEAD4] bg-[#0B0F14] px-2.5 py-1.5 rounded border border-[#1E293B] overflow-x-auto">
                  <code>{step.command}</code>
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
