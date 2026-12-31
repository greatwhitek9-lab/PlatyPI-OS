import type {
  AreaId,
  GlobalAircraftTrack,
  LocalSkyContact,
  RfContact,
} from './radarSkymapLogic.ts';
import { resolveWifiBandAndFrequency } from './continuousWifiLogic.ts';

export type RealSignalCategory =
  | 'wifi-ap'
  | 'ble-device'
  | 'drone'
  | 'flock-camera'
  | 'body-cam'
  | 'ip-camera';

export interface ClassifiedSignal {
  category: RealSignalCategory;
  vendorHint: string;
  matchedSignature: string | null;
}

export interface LiveRfDetection {
  id: string;
  transport: 'WIFI' | 'BLE';
  category: RealSignalCategory;
  label: string;
  identifier: string; // BSSID or BLE MAC
  vendor: string;
  band: string;
  channelOrUuid: string;
  securityOrClass: string;
  rssiDbm: number;
  matchedSignature: string | null;
  source:
    | 'os-wifi-scan'
    | 'heltec-t114-serial'
    | 'ubertooth-one'
    | 'biscuit-wardriver'
    | 'web-bluetooth'
    | 'imported-capture';
  observedAtIso: string;
}

export interface RtlPowerFrame {
  startMhz: number;
  endMhz: number;
  stepKhz: number;
  binsDbm: number[];
  timestampLabel: string;
}

const HELICOPTER_TYPE_CODES = new Set([
  'A109', 'A119', 'A139', 'A169', 'A189', 'AS32', 'AS50', 'AS55', 'AS65',
  'AW13', 'AW16', 'AW18', 'B06', 'B06T', 'B212', 'B407', 'B412', 'B429',
  'B47G', 'B505', 'BK17', 'BO10', 'CH47', 'EC20', 'EC25', 'EC30', 'EC35',
  'EC45', 'EC55', 'EC75', 'H125', 'H130', 'H135', 'H145', 'H160', 'H175',
  'H215', 'H225', 'H500', 'H60', 'MD52', 'MD60', 'MH60', 'NH90', 'R22',
  'R44', 'R66', 'S70', 'S76', 'S92', 'UH1', 'UH60', 'V22',
]);

const DRONE_OUI_VENDORS: Record<string, string> = {
  '60:60:1F': 'DJI Technology',
  '34:D2:62': 'DJI Technology',
  '48:1C:B9': 'DJI Technology',
  '04:A8:5A': 'DJI Technology',
  '90:03:B7': 'Parrot Drones',
  'A0:14:3D': 'Parrot Drones',
  '18:D7:93': 'Autel Robotics',
  '38:1D:14': 'Skydio UAS',
};

const BODYCAM_OUI_VENDORS: Record<string, string> = {
  '00:25:DF': 'Axon Enterprise (Body-Cam / Fleet)',
  'D4:25:CC': 'Axon Enterprise',
  '00:0E:C6': 'Motorola Solutions',
  '00:1A:1B': 'Motorola Solutions',
};

const CAMERA_OUI_VENDORS: Record<string, string> = {
  '00:40:8C': 'Axis Communications',
  'AC:CC:8E': 'Axis Communications',
  'B8:A4:4F': 'Axis Communications',
  'B4:A3:82': 'Hikvision Camera',
  '44:19:B6': 'Hikvision Camera',
  '58:96:1D': 'Flock Safety / ALPR Hardware',
  '70:C9:4E': 'Flock Safety / ALPR Node',
  'B4:1E:52': 'Flock Safety / Ext Battery',
  'E4:5F:01': 'Raspberry Pi / Embedded Camera',
};

const COMMON_OUI_VENDORS: Record<string, string> = {
  'D4:6E:0E': 'TP-Link / Ubiquiti',
  'AC:84:C6': 'Cisco / TP-Link',
  '78:8A:20': 'Ubiquiti Networks',
  'EC:08:6B': 'TP-Link',
  '18:E8:29': 'Ubiquiti Networks',
  'F0:9F:C2': 'Ubiquiti Networks',
  '3C:84:6A': 'TP-Link',
  'B0:A7:32': 'Espressif Systems',
  'E8:9F:6D': 'Espressif Systems',
  'D4:25:8B': 'Intel Corporate',
  '00:1A:2B': 'Ayecom / Telecom',
};

function normalizeOui(mac: string): string {
  const clean = mac.trim().toUpperCase().replace(/-/g, ':');
  return clean.slice(0, 8);
}

/**
 * Passively classifies real captured Wi-Fi / BLE signals using standard OUI prefixes,
 * ASTM F3411 Remote ID UUIDs, and documented public-safety/camera SSID/BLE identifiers.
 */
export function classifyRealSignalDevice(input: {
  transport: 'WIFI' | 'BLE';
  nameOrSsid: string;
  mac: string;
  serviceUuid?: string;
}): ClassifiedSignal {
  const name = (input.nameOrSsid || '').trim();
  const upperName = name.toUpperCase();
  const oui = normalizeOui(input.mac || '');
  const uuid = (input.serviceUuid || '').toUpperCase();

  // 1. Remote ID & UAS Drones (ASTM F3411 0xFFFA or known UAS OUIs/SSIDs)
  if (
    uuid.includes('FFFA') ||
    DRONE_OUI_VENDORS[oui] ||
    /^(RID-|OPENDRONEID|DJI[-_ ]|MAVIC|PHANTOM|MINI[-_ ]?[234]|AUTEL[-_ ]|SKYDIO|PARROT[-_ ]|ANAFI)/i.test(
      name
    )
  ) {
    return {
      category: 'drone',
      vendorHint: DRONE_OUI_VENDORS[oui] ?? 'Remote ID / UAS Beacon',
      matchedSignature: uuid.includes('FFFA')
        ? 'ASTM F3411 Remote ID (0xFFFA)'
        : DRONE_OUI_VENDORS[oui]
          ? `Drone OUI ${oui}`
          : `UAS SSID/Name (${name.slice(0, 18)})`,
    };
  }

  // 2. Flock Safety / ALPR Cameras (passive SSID / BLE name / OUI match)
  if (
    /^(FLOCK|FS[-_ ]?EXT[-_ ]?BATTERY|PENGUIN[-_ ]?\d|PIGVISION|ALPR[-_ ])/i.test(name) ||
    upperName.includes('FLOCK SAFETY') ||
    (CAMERA_OUI_VENDORS[oui]?.includes('Flock Safety') ?? false)
  ) {
    return {
      category: 'flock-camera',
      vendorHint: CAMERA_OUI_VENDORS[oui] ?? 'Flock Safety / ALPR Sensor',
      matchedSignature: CAMERA_OUI_VENDORS[oui]?.includes('Flock Safety')
        ? `ALPR OUI ${oui}`
        : `ALPR Beacon (${name.slice(0, 20)})`,
    };
  }

  // 3. Body Cameras (Axon / Motorola / WatchGuard / Getac passive BLE/Wi-Fi telemetry)
  if (
    BODYCAM_OUI_VENDORS[oui] ||
    /^(AXON[-_ ]?|TASER[-_ ]?|AB[234][-_ ]|FLEET[-_ ]?3|VB400|V300[-_ ]|WATCHGUARD|GETAC[-_ ]?BC)/i.test(
      name
    )
  ) {
    return {
      category: 'body-cam',
      vendorHint: BODYCAM_OUI_VENDORS[oui] ?? 'Body-Worn Camera Telemetry',
      matchedSignature: BODYCAM_OUI_VENDORS[oui]
        ? `Body-Cam OUI ${oui}`
        : `Body-Cam Beacon (${name.slice(0, 20)})`,
    };
  }

  // 4. Fixed IP / Security Cameras
  if (
    CAMERA_OUI_VENDORS[oui] ||
    /^(AXIS[-_ ]|HIKVISION|RING[-_ ]|NEST[-_ ]?CAM|ARLO[-_ ]|WYZE[-_ ]?CAM|REOLINK|DAHUA)/i.test(
      name
    )
  ) {
    return {
      category: 'ip-camera',
      vendorHint: CAMERA_OUI_VENDORS[oui] ?? 'Network IP Camera',
      matchedSignature: CAMERA_OUI_VENDORS[oui]
        ? `Camera OUI ${oui}`
        : `Camera SSID/BLE (${name.slice(0, 20)})`,
    };
  }

  return {
    category: input.transport === 'BLE' ? 'ble-device' : 'wifi-ap',
    vendorHint: COMMON_OUI_VENDORS[oui] ?? (input.transport === 'BLE' ? 'BLE Peripheral' : 'Wi-Fi AP'),
    matchedSignature: null,
  };
}

/**
 * Parses real Windows `netsh wlan show networks mode=bssid` output into LiveRfDetection[].
 */
export function parseNetshWlanNetworks(
  stdout: string,
  nowIso: string = new Date().toISOString()
): LiveRfDetection[] {
  const lines = stdout.split(/\r?\n/);
  const results: LiveRfDetection[] = [];

  let currentSsid = '';
  let currentAuth = 'Unknown';
  let currentBssid = '';
  let currentSignalPct = 0;
  let currentChannel = '';
  let currentRadio = '';
  let currentBandHint = '';

  const flushBssid = () => {
    if (!currentBssid) return;
    const rssiDbm = Math.max(-100, Math.min(-25, Math.round(currentSignalPct / 2 - 100)));
    const resolved = resolveWifiBandAndFrequency({
      channel: currentChannel,
      bandHint: currentBandHint || currentRadio,
    });
    const band = resolved.bandLabel;
    const label = currentSsid || '<Hidden SSID>';
    const classified = classifyRealSignalDevice({
      transport: 'WIFI',
      nameOrSsid: label,
      mac: currentBssid,
    });

    results.push({
      id: `live-wifi-${currentBssid.replace(/:/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: classified.category,
      label,
      identifier: currentBssid.toUpperCase(),
      vendor: classified.vendorHint,
      band,
      channelOrUuid: currentChannel ? `CH ${currentChannel}` : `CH ${resolved.channelNum}`,
      securityOrClass: currentAuth,
      rssiDbm,
      matchedSignature: classified.matchedSignature,
      source: 'os-wifi-scan',
      observedAtIso: nowIso,
    });
    currentBssid = '';
    currentSignalPct = 0;
    currentChannel = '';
    currentRadio = '';
    currentBandHint = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const ssidMatch = line.match(/^SSID\s+\d+\s*:\s*(.*)$/i);
    if (ssidMatch) {
      flushBssid();
      currentSsid = ssidMatch[1].trim();
      currentAuth = 'Unknown';
      continue;
    }

    const authMatch = line.match(/^Authentication\s*:\s*(.+)$/i);
    if (authMatch) {
      currentAuth = authMatch[1].trim();
      continue;
    }

    const bssidMatch = line.match(/^BSSID\s+\d+\s*:\s*([0-9a-fA-F:]{17})$/i);
    if (bssidMatch) {
      flushBssid();
      currentBssid = bssidMatch[1].toUpperCase();
      continue;
    }

    const signalMatch = line.match(/^Signal\s*:\s*(\d+)%/i);
    if (signalMatch) {
      currentSignalPct = Number(signalMatch[1]);
      continue;
    }

    const bandMatch = line.match(/^Band\s*:\s*(.+)$/i);
    if (bandMatch) {
      currentBandHint = bandMatch[1].trim();
      continue;
    }

    const radioMatch = line.match(/^Radio type\s*:\s*(.+)$/i);
    if (radioMatch) {
      currentRadio = radioMatch[1].trim();
      continue;
    }

    const chanMatch = line.match(/^Channel\s*:\s*(\d+)/i);
    if (chanMatch) {
      currentChannel = chanMatch[1];
    }
  }
  flushBssid();

  return results;
}

/**
 * Parses real Linux `nmcli -t -f SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY dev wifi list` output.
 */
export function parseNmcliWifiList(
  stdout: string,
  nowIso: string = new Date().toISOString()
): LiveRfDetection[] {
  const results: LiveRfDetection[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    // nmcli escapes literal colons inside BSSIDs as '\:'
    const parts = line.split(/(?<!\\):/).map((p) => p.replace(/\\:/g, ':').trim());
    if (parts.length < 6) continue;
    const [ssid, bssid, signalStr, chan, freqStr, security] = parts;
    if (!/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(bssid)) continue;

    const pct = Number(signalStr) || 0;
    const rssiDbm = Math.max(-100, Math.min(-25, Math.round(pct / 2 - 100)));
    const freqNum = parseInt(freqStr, 10);
    const resolved = resolveWifiBandAndFrequency({
      channel: chan,
      frequencyMhz: Number.isFinite(freqNum) ? freqNum : undefined,
    });
    const band = resolved.bandLabel;
    const label = ssid || '<Hidden SSID>';
    const classified = classifyRealSignalDevice({
      transport: 'WIFI',
      nameOrSsid: label,
      mac: bssid,
    });

    results.push({
      id: `live-wifi-${bssid.replace(/:/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: classified.category,
      label,
      identifier: bssid.toUpperCase(),
      vendor: classified.vendorHint,
      band,
      channelOrUuid: chan ? `CH ${chan}` : `CH ${resolved.channelNum}`,
      securityOrClass: security || 'Open',
      rssiDbm,
      matchedSignature: classified.matchedSignature,
      source: 'os-wifi-scan',
      observedAtIso: nowIso,
    });
  }
  return results;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function computeRangeAndBearingMeters(
  originLat: number,
  originLon: number,
  targetLat: number,
  targetLon: number
): { distanceM: number; bearingDeg: number } {
  const R = 6371000;
  const dLat = toRad(targetLat - originLat);
  const dLon = toRad(targetLon - originLon);
  const lat1 = toRad(originLat);
  const lat2 = toRad(targetLat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const distanceM = Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearingDeg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);

  return { distanceM, bearingDeg };
}

export interface LiveAircraftRecord {
  id: string;
  hex: string;
  callsign: string;
  aircraftType: string;
  category: 'helicopter' | 'drone' | 'aircraft';
  lat: number;
  lon: number;
  altitudeFt: number;
  groundSpeedKnots: number;
  headingDeg: number;
  verticalRateFpm: number;
  squawk: string;
  distanceM: number;
  bearingDeg: number;
  source: 'adsb.lol' | 'adsb.fi' | 'airplanes.live' | 'opensky' | 'local-dump1090';
}

/**
 * Parses real adsb.lol / adsb.fi / airplanes.live / dump1090 / readsb JSON aircraft arrays into LiveAircraftRecord[].
 */
export function parseAdsbAircraftList(
  acList: unknown[],
  originLat: number,
  originLon: number,
  source: 'adsb.lol' | 'adsb.fi' | 'airplanes.live' | 'local-dump1090'
): LiveAircraftRecord[] {
  const out: LiveAircraftRecord[] = [];
  for (const raw of acList) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const hex = String(item.hex ?? '').trim().toUpperCase();
    const callsign = String(item.flight ?? item.r ?? hex ?? 'UNKNOWN').trim() || hex;
    const typeCode = String(item.t ?? '').trim().toUpperCase();
    const emitterCat = String(item.category ?? '').trim().toUpperCase();

    const isHeli = emitterCat === 'A7' || HELICOPTER_TYPE_CODES.has(typeCode);
    const isUas = emitterCat === 'B6';
    const category: 'helicopter' | 'drone' | 'aircraft' = isHeli
      ? 'helicopter'
      : isUas
        ? 'drone'
        : 'aircraft';

    const altRaw = item.alt_baro ?? item.alt_geom ?? 0;
    const altitudeFt =
      altRaw === 'ground' ? 0 : Math.max(0, Math.round(Number(altRaw) || 0));
    const groundSpeedKnots = Math.max(0, Math.round(Number(item.gs) || 0));
    const headingDeg = Math.round(((Number(item.track) || 0) + 360) % 360);
    const verticalRateFpm = Math.round(Number(item.baro_rate ?? item.geom_rate ?? 0) || 0);
    const squawk = String(item.squawk ?? '----').trim();

    const { distanceM, bearingDeg } = computeRangeAndBearingMeters(originLat, originLon, lat, lon);

    out.push({
      id: `adsb-${hex || `${lat.toFixed(3)}-${lon.toFixed(3)}`}`,
      hex: hex || 'N/A',
      callsign,
      aircraftType: typeCode || (isHeli ? 'Rotorcraft' : 'ADS-B'),
      category,
      lat,
      lon,
      altitudeFt,
      groundSpeedKnots,
      headingDeg,
      verticalRateFpm,
      squawk,
      distanceM,
      bearingDeg,
      source,
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * Parses real OpenSky Network /api/states/all rows into LiveAircraftRecord[].
 */
export function parseOpenSkyStates(
  states: unknown[],
  originLat: number,
  originLon: number
): LiveAircraftRecord[] {
  const out: LiveAircraftRecord[] = [];
  for (const row of states) {
    if (!Array.isArray(row) || row.length < 11) continue;
    const hex = String(row[0] ?? '').trim().toUpperCase();
    const callsign = String(row[1] ?? '').trim() || hex;
    const lon = Number(row[5]);
    const lat = Number(row[6]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const baroMeters = Number(row[7] ?? row[13] ?? 0);
    const altitudeFt = Number.isFinite(baroMeters) ? Math.max(0, Math.round(baroMeters * 3.28084)) : 0;
    const velMs = Number(row[9] ?? 0);
    const groundSpeedKnots = Number.isFinite(velMs) ? Math.max(0, Math.round(velMs * 1.94384)) : 0;
    const headingDeg = Math.round(((Number(row[10]) || 0) + 360) % 360);
    const vRateMs = Number(row[11] ?? 0);
    const verticalRateFpm = Number.isFinite(vRateMs) ? Math.round(vRateMs * 196.85) : 0;
    const squawk = String(row[14] ?? '----').trim() || '----';
    const emitterCategoryCode = Number(row[17] ?? 0);
    const category: 'helicopter' | 'drone' | 'aircraft' =
      emitterCategoryCode === 8
        ? 'helicopter'
        : emitterCategoryCode === 14
          ? 'drone'
          : 'aircraft';

    const { distanceM, bearingDeg } = computeRangeAndBearingMeters(originLat, originLon, lat, lon);

    out.push({
      id: `opensky-${hex}`,
      hex,
      callsign,
      aircraftType: category === 'helicopter' ? 'Rotorcraft (OpenSky)' : 'ADS-B Live',
      category,
      lat,
      lon,
      altitudeFt,
      groundSpeedKnots,
      headingDeg,
      verticalRateFpm,
      squawk,
      distanceM,
      bearingDeg,
      source: 'opensky',
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * Converts a real LiveRfDetection into an RfContact without fabricating compass bearings or fake RSSI.
 * Only sets hasRealCoordinates=true when true lat/lon coordinates and a selected area origin are available.
 */
export function liveDetectionToRfContact(
  det: LiveRfDetection & { gpsLat?: number | null; gpsLon?: number | null; rssiMeasured?: boolean },
  areaId: AreaId,
  originLat?: number | null,
  originLon?: number | null
): RfContact {
  const rssiMeasured =
    det.rssiMeasured !== false &&
    Number.isFinite(det.rssiDbm) &&
    det.rssiDbm < 0;

  const hasDetCoords =
    typeof det.gpsLat === 'number' &&
    typeof det.gpsLon === 'number' &&
    Number.isFinite(det.gpsLat) &&
    Number.isFinite(det.gpsLon);
  const hasOrigin =
    typeof originLat === 'number' &&
    typeof originLon === 'number' &&
    Number.isFinite(originLat) &&
    Number.isFinite(originLon);

  let azimuthDeg = 0;
  let distanceM = rssiMeasured
    ? Math.max(1, Math.min(250, Math.round(Math.pow(10, (-40 - det.rssiDbm) / 26) * 4)))
    : 0;
  let hasRealCoordinates = false;

  if (hasDetCoords && hasOrigin) {
    const vector = computeRangeAndBearingMeters(
      originLat as number,
      originLon as number,
      det.gpsLat as number,
      det.gpsLon as number
    );
    azimuthDeg = vector.bearingDeg;
    distanceM = vector.distanceM;
    hasRealCoordinates = true;
  }

  const categoryBadge =
    det.category === 'flock-camera'
      ? 'Flock / ALPR Camera'
      : det.category === 'body-cam'
        ? 'Body-Worn Camera'
        : det.category === 'ip-camera'
          ? 'IP Camera'
          : det.category === 'drone'
            ? 'Remote ID Drone'
            : det.securityOrClass;

  return {
    id: det.id,
    areaId,
    kind: det.transport === 'BLE' ? 'ble-device' : 'wifi-ap',
    label: det.label,
    identifier: det.identifier,
    vendor: det.matchedSignature ? `${det.vendor} · ${det.matchedSignature}` : det.vendor,
    band: det.band,
    channelOrUuid: det.channelOrUuid,
    securityOrClass: categoryBadge,
    rssiDbm: rssiMeasured ? det.rssiDbm : 0,
    rssiMeasured,
    azimuthDeg,
    elevationM: 0,
    distanceM,
    hasRealCoordinates,
    lat: hasDetCoords ? (det.gpsLat as number) : undefined,
    lon: hasDetCoords ? (det.gpsLon as number) : undefined,
    encryptionSafe:
      !/open/i.test(det.securityOrClass) &&
      det.category !== 'flock-camera' &&
      det.category !== 'body-cam',
  };
}

/**
 * Converts a live ADS-B helicopter/drone/aircraft inside the selected area into a true-position LocalSkyContact.
 * Zero artificial orbiting: angularSpeedDegPerSec is strictly 0.
 */
export function liveAircraftToLocalSkyContact(
  ac: LiveAircraftRecord,
  areaId: AreaId,
  maxRadiusNm = 40
): LocalSkyContact {
  const maxRangeM = Math.max(1852, maxRadiusNm * 1852);
  const scaledRadarRangeM = Math.max(80, Math.min(980, Math.round((ac.distanceM / maxRangeM) * 950)));
  return {
    id: ac.id,
    areaId,
    kind: ac.category === 'drone' ? 'drone' : 'helicopter',
    callsign: ac.callsign,
    model: `${ac.aircraftType} (${ac.hex})`,
    protocol: `Live ADS-B (${ac.source})`,
    altitudeFt: ac.altitudeFt,
    speedKnots: ac.groundSpeedKnots,
    headingDeg: ac.headingDeg,
    orbitRadiusM: scaledRadarRangeM,
    orbitAngleDeg: ac.bearingDeg,
    angularSpeedDegPerSec: 0,
    verticalRateFpm: ac.verticalRateFpm,
    linkBand: '1090 MHz ADS-B',
    operatorOrSquadron: `Squawk ${ac.squawk} · ${(ac.distanceM / 1000).toFixed(1)} km · Brg ${ac.bearingDeg}°`,
    lat: ac.lat,
    lon: ac.lon,
    actualDistanceM: ac.distanceM,
  };
}

/**
 * Converts a live selected-area ADS-B aircraft into a true-coordinate 3D Globe marker.
 * Zero fabricated destinations or dead-reckoned motion: routeSpeed is strictly 0.
 */
export function liveAircraftToGlobalTrack(ac: LiveAircraftRecord): GlobalAircraftTrack {
  return {
    id: ac.id,
    callsign: ac.callsign,
    airline: `Live ADS-B (${ac.source})`,
    aircraftType: `${ac.aircraftType} · ${ac.hex}`,
    originCode: 'LIVE',
    originCity: `${ac.lat.toFixed(4)}, ${ac.lon.toFixed(4)}`,
    originLat: ac.lat,
    originLon: ac.lon,
    destCode: `HDG ${ac.headingDeg}°`,
    destCity: `Live ADS-B Fix (${ac.groundSpeedKnots} kt)`,
    destLat: ac.lat,
    destLon: ac.lon,
    cruiseAltitudeFt: ac.altitudeFt,
    groundSpeedKnots: ac.groundSpeedKnots,
    headingDeg: ac.headingDeg,
    initialProgress: 0,
    routeSpeed: 0,
    squawk: ac.squawk,
  };
}

/**
 * Parses real `rtl_power` / `hackrf_sweep` CSV rows into genuine measured dBm spectrum bins.
 * Format: date, time, Hz low, Hz high, Hz step, samples, dB, dB, ...
 */
export function parseRtlPowerCsv(csvText: string): RtlPowerFrame[] {
  const frames: RtlPowerFrame[] = [];
  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || /^frequency/i.test(line)) continue;
    const cols = line.split(',').map((c) => c.trim());
    if (cols.length < 8) continue;

    const hzLow = Number(cols[2]);
    const hzHigh = Number(cols[3]);
    const hzStep = Number(cols[4]);
    if (!Number.isFinite(hzLow) || !Number.isFinite(hzHigh) || hzHigh <= hzLow) continue;

    const bins = cols
      .slice(6)
      .map((v) => Number(v))
      .filter((v) => Number.isFinite(v));
    if (bins.length < 2) continue;

    frames.push({
      startMhz: Number((hzLow / 1e6).toFixed(4)),
      endMhz: Number((hzHigh / 1e6).toFixed(4)),
      stepKhz: Number(((hzStep || 25000) / 1e3).toFixed(2)),
      binsDbm: bins,
      timestampLabel: `${cols[0]} ${cols[1]}`.trim(),
    });
  }
  return frames;
}
