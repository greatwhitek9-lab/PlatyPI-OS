import { AreaId, MONITORED_AREAS } from './radarSkymapLogic';

export type MeshtasticRegionId = 'AU_915' | 'US_915' | 'EU_868' | 'NZ_865';
export type MeshtasticModemPresetId = 'LONG_FAST' | 'LONG_MODERATE' | 'MEDIUM_FAST' | 'SHORT_FAST';
export type MeshtasticNodeRole = 'CLIENT' | 'CLIENT_MUTE' | 'TRACKER' | 'ROUTER_CLIENT';
export type MeshHostOs = 'windows' | 'linux-wsl2';

export interface MeshtasticRegionSpec {
  id: MeshtasticRegionId;
  label: string;
  bandMhz: string;
  dutyCycleNote: string;
}

export interface MeshtasticModemPresetSpec {
  id: MeshtasticModemPresetId;
  label: string;
  sfBw: string;
  dataRateKbps: number;
  estRangeKm: string;
  useCase: string;
}

export interface MeshChannelConfig {
  index: number;
  name: string;
  pskStatus: 'AES-256 Custom' | 'Default AQ==' | 'Encrypted Team';
  purpose: string;
}

export interface MeshNode {
  id: string;
  shortName: string;
  longName: string;
  hardware: string;
  role: MeshtasticNodeRole;
  isLocal: boolean;
  hopsAway: number;
  snrDb: number;
  rssiDbm: number;
  batteryPct: number;
  voltageV: number;
  lat: number;
  lon: number;
  lastHeardIso: string;
  wardriveCount: number;
}

export interface MeshChatMessage {
  id: string;
  channelIndex: number;
  fromId: string;
  fromShortName: string;
  toId: string; // '^all' for broadcast or specific node ID
  text: string;
  timestampIso: string;
  kind: 'text' | 'wardrive-relay' | 'position-beacon' | 'system';
  hopsUsed: number;
  snrDb: number;
  acked: boolean;
}

export interface WardriveRelaySummary {
  id: string;
  fromNodeId: string;
  fromShortName: string;
  type: 'WIFI' | 'BLE';
  ssid: string;
  mac: string;
  channel: string;
  rssiDbm: number;
  lat: number;
  lon: number;
  timestampIso: string;
  rawPacket: string;
}

export interface MeshtasticCliStep {
  step: number;
  title: string;
  description: string;
  command: string;
}

export const MESHTASTIC_MAX_PAYLOAD_BYTES = 228;

export const MESHTASTIC_REGIONS: Record<MeshtasticRegionId, MeshtasticRegionSpec> = {
  AU_915: {
    id: 'AU_915',
    label: 'AU_915 (Australia)',
    bandMhz: '915–928 MHz',
    dutyCycleNote: 'ACMA LIPD class license · Max 1 W ERP (30 dBm)',
  },
  US_915: {
    id: 'US_915',
    label: 'US_915 (North America)',
    bandMhz: '902–928 MHz',
    dutyCycleNote: 'FCC Part 15.247 ISM · Spread-spectrum LoRa',
  },
  EU_868: {
    id: 'EU_868',
    label: 'EU_868 (Europe)',
    bandMhz: '869.4–869.65 MHz',
    dutyCycleNote: 'ETSI 10% duty cycle limit · 27 dBm ERP',
  },
  NZ_865: {
    id: 'NZ_865',
    label: 'NZ_865 (New Zealand)',
    bandMhz: '864–868 MHz',
    dutyCycleNote: 'RSM GURL SRD band · 30 dBm max',
  },
};

export const MESHTASTIC_MODEM_PRESETS: Record<MeshtasticModemPresetId, MeshtasticModemPresetSpec> = {
  LONG_FAST: {
    id: 'LONG_FAST',
    label: 'LongFast (Default)',
    sfBw: 'SF11 / 250 kHz',
    dataRateKbps: 1.07,
    estRangeKm: '8–25 km LOS',
    useCase: 'Standard Meshtastic public & outback mesh communication',
  },
  LONG_MODERATE: {
    id: 'LONG_MODERATE',
    label: 'LongModerate',
    sfBw: 'SF11 / 125 kHz',
    dataRateKbps: 0.53,
    estRangeKm: '12–35 km LOS',
    useCase: 'Deep rural / low-noise multi-hop relay links',
  },
  MEDIUM_FAST: {
    id: 'MEDIUM_FAST',
    label: 'MediumFast',
    sfBw: 'SF9 / 250 kHz',
    dataRateKbps: 3.52,
    estRangeKm: '4–12 km Urban',
    useCase: 'Urban team comms & steady wardrive waypoint sync',
  },
  SHORT_FAST: {
    id: 'SHORT_FAST',
    label: 'ShortFast (Wardrive Burst)',
    sfBw: 'SF7 / 250 kHz',
    dataRateKbps: 10.94,
    estRangeKm: '1.5–5 km Urban',
    useCase: 'High-rate multi-node wardrive telemetry & dense metro grids',
  },
};

export const DEFAULT_MESH_CHANNELS: MeshChannelConfig[] = [
  {
    index: 0,
    name: 'LongFast',
    pskStatus: 'Default AQ==',
    purpose: 'Primary open mesh chat & node discovery',
  },
  {
    index: 1,
    name: 'WardriveRelay',
    pskStatus: 'AES-256 Custom',
    purpose: 'Compact Wi-Fi / BLE wardrive sightings & GPS beacons',
  },
  {
    index: 2,
    name: 'GotchiOps',
    pskStatus: 'Encrypted Team',
    purpose: 'Private operator coordination & direct node pings',
  },
];

export function getInitialMeshNodes(areaId: AreaId, nowIso: string = new Date().toISOString()): MeshNode[] {
  const area = MONITORED_AREAS.find((a) => a.id === areaId) ?? MONITORED_AREAS[0];
  return [
    {
      id: '!t114a01',
      shortName: 'GD01',
      longName: 'PlatyPi Heltec T114 (Local)',
      hardware: 'HELTEC_MESH_NODE_T114 (nRF52840 + SX1262)',
      role: 'CLIENT',
      isLocal: true,
      hopsAway: 0,
      snrDb: 11.5,
      rssiDbm: -42,
      batteryPct: 94,
      voltageV: 4.14,
      lat: area.lat,
      lon: area.lon,
      lastHeardIso: nowIso,
      wardriveCount: 4,
    },
    {
      id: '!m88c12',
      shortName: 'OUTB',
      longName: 'Outback Ridge Solar Repeater',
      hardware: 'HELTEC_MESH_NODE_T114',
      role: 'ROUTER_CLIENT',
      isLocal: false,
      hopsAway: 1,
      snrDb: 7.2,
      rssiDbm: -84,
      batteryPct: 100,
      voltageV: 4.2,
      lat: Number((area.lat + 0.0145).toFixed(5)),
      lon: Number((area.lon + 0.0112).toFixed(5)),
      lastHeardIso: nowIso,
      wardriveCount: 18,
    },
    {
      id: '!k42f09',
      shortName: 'KOAL',
      longName: 'Koala Mobile Wardrive Rig',
      hardware: 'HELTEC_MESH_NODE_T114 (L76K GNSS)',
      role: 'TRACKER',
      isLocal: false,
      hopsAway: 1,
      snrDb: 4.5,
      rssiDbm: -93,
      batteryPct: 78,
      voltageV: 3.96,
      lat: Number((area.lat - 0.0084).toFixed(5)),
      lon: Number((area.lon + 0.0168).toFixed(5)),
      lastHeardIso: nowIso,
      wardriveCount: 31,
    },
    {
      id: '!p73b04',
      shortName: 'PLAT',
      longName: 'Naughty Platypus Scout',
      hardware: 'HELTEC_MESH_NODE_T114',
      role: 'CLIENT',
      isLocal: false,
      hopsAway: 2,
      snrDb: -1.5,
      rssiDbm: -104,
      batteryPct: 63,
      voltageV: 3.84,
      lat: Number((area.lat + 0.0061).toFixed(5)),
      lon: Number((area.lon - 0.0195).toFixed(5)),
      lastHeardIso: nowIso,
      wardriveCount: 12,
    },
  ];
}

export function getInitialMeshMessages(areaId: AreaId, nowIso: string = new Date().toISOString()): MeshChatMessage[] {
  const area = MONITORED_AREAS.find((a) => a.id === areaId) ?? MONITORED_AREAS[0];
  return [
    {
      id: 'mesh-msg-1',
      channelIndex: 0,
      fromId: '!m88c12',
      fromShortName: 'OUTB',
      toId: '^all',
      text: `Ridge solar node online over ${area.name}. SX1262 AU_915 noise floor nominal.`,
      timestampIso: nowIso,
      kind: 'text',
      hopsUsed: 1,
      snrDb: 7.2,
      acked: true,
    },
    {
      id: 'mesh-msg-2',
      channelIndex: 1,
      fromId: '!k42f09',
      fromShortName: 'KOAL',
      toId: '^all',
      text: `WD|KOAL|BLE|AussieMesh-Beacon|E8:9F:6D:20:44:A1|CH38|-61|${area.lat.toFixed(4)},${area.lon.toFixed(4)}`,
      timestampIso: nowIso,
      kind: 'wardrive-relay',
      hopsUsed: 1,
      snrDb: 4.5,
      acked: true,
    },
    {
      id: 'mesh-msg-3',
      channelIndex: 2,
      fromId: '!p73b04',
      fromShortName: 'PLAT',
      toId: '!t114a01',
      text: 'Copy GD01, L76K GPS locked on 9 satellites. Ready to sync passive BLE/Wi-Fi wardrive logs.',
      timestampIso: nowIso,
      kind: 'text',
      hopsUsed: 2,
      snrDb: -1.5,
      acked: true,
    },
  ];
}

export function validateMeshMessage(
  text: string,
  channelIndex: number
): { valid: boolean; byteLength: number; error?: string } {
  const trimmed = text.trim();
  const byteLength = new TextEncoder().encode(trimmed).length;
  if (!trimmed) {
    return { valid: false, byteLength: 0, error: 'Message cannot be empty.' };
  }
  if (channelIndex < 0 || channelIndex > 7) {
    return { valid: false, byteLength, error: 'Meshtastic channel index must be between 0 and 7.' };
  }
  if (byteLength > MESHTASTIC_MAX_PAYLOAD_BYTES) {
    return {
      valid: false,
      byteLength,
      error: `Exceeds Meshtastic LoRa payload limit (${byteLength}/${MESHTASTIC_MAX_PAYLOAD_BYTES} bytes).`,
    };
  }
  return { valid: true, byteLength };
}

export function encodeWardriveMeshPacket(input: {
  nodeShortName: string;
  type: 'WIFI' | 'BLE';
  ssid: string;
  mac: string;
  channel: string;
  rssiDbm: number;
  lat: number;
  lon: number;
}): { payload: string; byteLength: number; withinLoRaLimit: boolean } {
  const safeNode = input.nodeShortName.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 6) || 'GD01';
  const safeSsid = input.ssid.replace(/[|\r\n]/g, ' ').trim().slice(0, 28) || 'Hidden';
  const safeMac = input.mac.toUpperCase().replace(/[^0-9A-F:]/g, '').slice(0, 17);
  const safeCh = String(input.channel).replace(/[^0-9A-Za-z-]/g, '').slice(0, 8);
  const payload = `WD|${safeNode}|${input.type}|${safeSsid}|${safeMac}|CH${safeCh}|${Math.round(input.rssiDbm)}|${input.lat.toFixed(5)},${input.lon.toFixed(5)}`;
  const byteLength = new TextEncoder().encode(payload).length;
  return {
    payload,
    byteLength,
    withinLoRaLimit: byteLength <= MESHTASTIC_MAX_PAYLOAD_BYTES,
  };
}

export type ParsedMeshtasticEvent =
  | { kind: 'message'; message: MeshChatMessage; wardrive?: WardriveRelaySummary }
  | { kind: 'node'; node: Partial<MeshNode> & { id: string } };

/**
 * Parses USB-C serial output from a Heltec T114 Meshtastic bridge or Wardrive relay line:
 * - MESH_MSG|!k42f09|KOAL|0|5.5|1|Hello from the ridge
 * - WD|KOAL|WIFI|HarbourNet|AA:BB:CC:DD:EE:FF|CH6|-64|-33.85680,151.21530
 * - MESH_NODE|!p73b04|PLAT|Platypus Scout|CLIENT|3.2|-91|1|82|-33.8610,151.2100
 */
export function parseMeshtasticSerialLine(
  rawLine: string,
  nowIso: string = new Date().toISOString()
): ParsedMeshtasticEvent | null {
  const line = rawLine.trim();
  if (!line) return null;

  if (line.startsWith('WD|')) {
    const parts = line.split('|');
    if (parts.length < 8) return null;
    const shortName = parts[1].trim().slice(0, 8) || 'PEER';
    const type = parts[2].trim().toUpperCase() === 'BLE' ? 'BLE' : 'WIFI';
    const ssid = parts[3].trim().slice(0, 32) || 'Unnamed';
    const mac = parts[4].trim().toUpperCase();
    const channel = parts[5].replace(/^CH/i, '').trim() || '1';
    const rssiDbm = Math.max(-120, Math.min(-15, Math.round(Number(parts[6]) || -78)));
    const [latStr, lonStr] = parts[7].split(',');
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    const fromId = `!${shortName.toLowerCase().padEnd(6, '0').slice(0, 6)}`;
    const summary: WardriveRelaySummary = {
      id: `wd-relay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      fromNodeId: fromId,
      fromShortName: shortName,
      type,
      ssid,
      mac,
      channel,
      rssiDbm,
      lat,
      lon,
      timestampIso: nowIso,
      rawPacket: line,
    };

    return {
      kind: 'message',
      message: {
        id: `msg-${summary.id}`,
        channelIndex: 1,
        fromId,
        fromShortName: shortName,
        toId: '^all',
        text: line,
        timestampIso: nowIso,
        kind: 'wardrive-relay',
        hopsUsed: 1,
        snrDb: 4.0,
        acked: true,
      },
      wardrive: summary,
    };
  }

  if (line.startsWith('MESH_MSG|')) {
    const parts = line.split('|');
    if (parts.length < 7) return null;
    const fromId = parts[1].trim() || '!unknown';
    const fromShortName = parts[2].trim().slice(0, 8) || 'NODE';
    const channelIndex = Math.max(0, Math.min(7, Number(parts[3]) || 0));
    const snrDb = Number.isFinite(Number(parts[4])) ? Number(parts[4]) : 0;
    const hopsUsed = Math.max(0, Math.min(7, Math.round(Number(parts[5]) || 1)));
    const text = parts.slice(6).join('|').trim();
    if (!text) return null;

    const embeddedWardrive = text.startsWith('WD|') ? parseMeshtasticSerialLine(text, nowIso) : null;
    return {
      kind: 'message',
      message: {
        id: `mesh-rx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        channelIndex,
        fromId,
        fromShortName,
        toId: '^all',
        text,
        timestampIso: nowIso,
        kind: text.startsWith('WD|') ? 'wardrive-relay' : 'text',
        hopsUsed,
        snrDb,
        acked: true,
      },
      wardrive: embeddedWardrive?.kind === 'message' ? embeddedWardrive.wardrive : undefined,
    };
  }

  if (line.startsWith('MESH_NODE|')) {
    const parts = line.split('|');
    if (parts.length < 9) return null;
    const id = parts[1].trim();
    if (!id) return null;
    let batteryPct = 80;
    let lat = 0;
    let lon = 0;
    if (parts.length >= 11) {
      batteryPct = Math.max(0, Math.min(100, Number(parts[8]) || 80));
      lat = Number(parts[9]) || 0;
      lon = Number(parts[10]) || 0;
    } else if (parts.length === 10) {
      batteryPct = Math.max(0, Math.min(100, Number(parts[8]) || 80));
      const [la, lo] = parts[9].split(',');
      lat = Number(la) || 0;
      lon = Number(lo) || 0;
    } else {
      const [la, lo] = parts[8].split(',');
      lat = Number(la) || 0;
      lon = Number(lo) || 0;
    }
    return {
      kind: 'node',
      node: {
        id,
        shortName: parts[2].trim().slice(0, 6) || 'NODE',
        longName: parts[3].trim().slice(0, 36) || 'Meshtastic Peer',
        role: (['CLIENT', 'CLIENT_MUTE', 'TRACKER', 'ROUTER_CLIENT'].includes(parts[4].trim())
          ? parts[4].trim()
          : 'CLIENT') as MeshtasticNodeRole,
        snrDb: Number(parts[5]) || 0,
        rssiDbm: Number(parts[6]) || -95,
        hopsAway: Math.max(0, Math.min(7, Number(parts[7]) || 1)),
        batteryPct,
        lat: Number.isFinite(lat) ? lat : 0,
        lon: Number.isFinite(lon) ? lon : 0,
        lastHeardIso: nowIso,
      },
    };
  }

  return null;
}

export function buildMeshtasticCliCommands(
  region: MeshtasticRegionId,
  modemPreset: MeshtasticModemPresetId,
  role: MeshtasticNodeRole,
  channelName: string,
  hostOs: MeshHostOs,
  portHint?: string
): MeshtasticCliStep[] {
  const port = portHint?.trim() || (hostOs === 'windows' ? 'COM7' : '/dev/ttyACM0');
  const safeChannel = channelName.replace(/[^A-Za-z0-9_-]/g, '') || 'WardriveRelay';

  return [
    {
      step: 1,
      title: 'Configure SX1262 Region, Modem Preset & Node Role',
      description: `Applies ${region} (${MESHTASTIC_REGIONS[region].bandMhz}) with ${modemPreset} and ${role} directly to your Heltec T114 over USB-C.`,
      command: `meshtastic --port ${port} --set lora.region ${region} --set lora.modem_preset ${modemPreset} --set device.role ${role}`,
    },
    {
      step: 2,
      title: 'Enable L76K GNSS & Encrypted Wardrive Relay Channel',
      description:
        'Turns on the T114 GPS receiver for geo-tagged wardriving and provisions a dedicated AES-256 channel for team sightings.',
      command: `meshtastic --port ${port} --set position.gps_mode ENABLED --ch-add ${safeChannel} --ch-set psk random --ch-index 1`,
    },
    {
      step: 3,
      title: 'Inspect Mesh Neighbors & Send Live Test Packet',
      description:
        'Lists heard LoRa peers with SNR/hops and transmits an authorized mesh check-in packet.',
      command: `meshtastic --port ${port} --nodes && meshtastic --port ${port} --ch-index 1 --sendtext "GD01 T114 wardrive mesh online"`,
    },
  ];
}

export function buildMeshWardriveGeoJson(
  nodes: readonly MeshNode[],
  relayedSightings: readonly WardriveRelaySummary[],
  region: MeshtasticRegionId
): string {
  const nodeFeatures = nodes.map((node) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [node.lon, node.lat],
    },
    properties: {
      featureType: 'meshtastic_node',
      id: node.id,
      shortName: node.shortName,
      longName: node.longName,
      hardware: node.hardware,
      role: node.role,
      region,
      hopsAway: node.hopsAway,
      snrDb: node.snrDb,
      rssiDbm: node.rssiDbm,
      batteryPct: node.batteryPct,
      lastHeardIso: node.lastHeardIso,
    },
  }));

  const sightingFeatures = relayedSightings.map((item) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [item.lon, item.lat],
    },
    properties: {
      featureType: 'mesh_wardrive_sighting',
      id: item.id,
      relayedBy: item.fromShortName,
      rfType: item.type,
      ssid: item.ssid,
      mac: item.mac,
      channel: item.channel,
      rssiDbm: item.rssiDbm,
      timestampIso: item.timestampIso,
    },
  }));

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      metadata: {
        generator: 'PlatyPi Heltec T114 Meshtastic System',
        region,
        exportedAt: new Date().toISOString(),
        nodeCount: nodes.length,
        relayedWardriveCount: relayedSightings.length,
      },
      features: [...nodeFeatures, ...sightingFeatures],
    },
    null,
    2
  );
}
