import type { LiveSatelliteTrack } from './satelliteTrackerEngine.ts';

export type RadarViewMode = 'rf-radar' | 'drone-heli' | 'global-skymap';

export type AreaId =
  | 'sydney-harbour'
  | 'melbourne-docklands'
  | 'darwin-outback'
  | 'perth-coastal';

export interface MonitoredArea {
  id: AreaId;
  name: string;
  region: string;
  lat: number;
  lon: number;
  elevationM: number;
  noiseFloorDbm: number;
  description: string;
}

export type RfContactKind = 'wifi-ap' | 'ble-device';

export interface RfContact {
  id: string;
  areaId: AreaId;
  kind: RfContactKind;
  label: string;
  identifier: string; // BSSID or BLE MAC/UUID
  vendor: string;
  band: string; // 2.4 GHz / 5 GHz / 6 GHz / BLE 5.3
  channelOrUuid: string;
  securityOrClass: string;
  rssiDbm: number;
  rssiMeasured?: boolean;
  azimuthDeg: number; // 0..360 (valid only when hasRealCoordinates is true)
  elevationM: number; // height relative to ground/sensor
  distanceM: number;
  encryptionSafe: boolean;
  hasRealCoordinates?: boolean;
  lat?: number;
  lon?: number;
}

export type SkyContactKind = 'drone' | 'helicopter';

export interface LocalSkyContact {
  id: string;
  areaId: AreaId;
  kind: SkyContactKind;
  callsign: string;
  model: string;
  protocol: string; // ASTM F3411 Remote ID or ADS-B 1090ES
  altitudeFt: number;
  speedKnots: number;
  headingDeg: number;
  orbitRadiusM: number;
  orbitAngleDeg: number;
  angularSpeedDegPerSec: number;
  verticalRateFpm: number;
  linkBand: string;
  operatorOrSquadron: string;
  lat?: number;
  lon?: number;
  actualDistanceM?: number;
}

export interface GlobalAircraftTrack {
  id: string;
  callsign: string;
  airline: string;
  aircraftType: string;
  originCode: string;
  originCity: string;
  originLat: number;
  originLon: number;
  destCode: string;
  destCity: string;
  destLat: number;
  destLon: number;
  cruiseAltitudeFt: number;
  groundSpeedKnots: number;
  headingDeg?: number;
  initialProgress: number; // 0..1
  routeSpeed: number; // 0 for true fixed ADS-B telemetry (no fabricated motion)
  squawk: string;
}

export interface GlobalAntennaSite {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  category: 'Deep Space' | 'ADS-B Hub' | 'Broadcast Mast' | 'VLF / HF Array' | 'Satcom Ground';
  frequencyBand: string;
  towerHeightM: number;
  coverageKm: number;
  operator: string;
}

export type SelectedSkymapEntity =
  | { mode: 'rf-radar'; contact: RfContact }
  | { mode: 'drone-heli'; contact: LocalSkyContact }
  | { mode: 'drone-heli' | 'global-skymap'; kind: 'satellite'; contact: LiveSatelliteTrack }
  | { mode: 'global-skymap'; kind: 'aircraft'; contact: GlobalAircraftTrack }
  | { mode: 'global-skymap'; kind: 'antenna'; contact: GlobalAntennaSite };

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export const MONITORED_AREAS: MonitoredArea[] = [
  {
    id: 'sydney-harbour',
    name: 'Sydney Harbour & CBD',
    region: 'NSW, Australia',
    lat: -33.8688,
    lon: 151.2093,
    elevationM: 19,
    noiseFloorDbm: -92,
    description: 'Reference coordinate preset — live signals are fetched only when explicitly selected.',
  },
  {
    id: 'melbourne-docklands',
    name: 'Melbourne Docklands',
    region: 'VIC, Australia',
    lat: -37.8136,
    lon: 144.9631,
    elevationM: 14,
    noiseFloorDbm: -90,
    description: 'Reference coordinate preset — live signals are fetched only when explicitly selected.',
  },
  {
    id: 'darwin-outback',
    name: 'Darwin Outback Relay',
    region: 'NT, Australia',
    lat: -12.4634,
    lon: 130.8456,
    elevationM: 31,
    noiseFloorDbm: -96,
    description: 'Reference coordinate preset — live signals are fetched only when explicitly selected.',
  },
  {
    id: 'perth-coastal',
    name: 'Perth Coastal Corridor',
    region: 'WA, Australia',
    lat: -31.9505,
    lon: 115.8605,
    elevationM: 22,
    noiseFloorDbm: -94,
    description: 'Reference coordinate preset — live signals are fetched only when explicitly selected.',
  },
];

// ZERO-SIMULATION GUARANTEE: No simulated RF contacts, fake aircraft, or hardcoded global antennas.
// All plotted data MUST come strictly from live received signals inside the user's selected area.
export const RF_CONTACTS_BY_AREA: Record<AreaId, RfContact[]> = {
  'sydney-harbour': [],
  'melbourne-docklands': [],
  'darwin-outback': [],
  'perth-coastal': [],
};

export const LOCAL_SKY_CONTACTS_BY_AREA: Record<AreaId, LocalSkyContact[]> = {
  'sydney-harbour': [],
  'melbourne-docklands': [],
  'darwin-outback': [],
  'perth-coastal': [],
};

export const GLOBAL_AIRCRAFT_TRACKS: GlobalAircraftTrack[] = [];

export const GLOBAL_ANTENNA_SITES: GlobalAntennaSite[] = [];

/**
 * Estimates physical range in meters from RSSI using the standard log-distance path loss model.
 */
export function estimateDistanceFromRssi(
  rssiDbm: number,
  txPowerAt1mDbm = -38,
  pathLossExponent = 2.4
): number {
  const clampedRssi = Math.min(-20, Math.max(-105, rssiDbm));
  const exponent = (txPowerAt1mDbm - clampedRssi) / (10 * pathLossExponent);
  const meters = Math.pow(10, exponent);
  return Math.max(1, Math.round(meters * 10) / 10);
}

/**
 * Maps local RF radar polar coordinates (distance, azimuth, elevation) into 3D scene space.
 */
export function polarToRadarPosition(
  distanceMeters: number,
  maxRangeMeters: number,
  azimuthDeg: number,
  elevationMeters: number,
  radarRadius = 11
): Vec3Tuple {
  const safeRange = Math.max(10, maxRangeMeters);
  const normalizedR = Math.min(1, Math.max(0.08, distanceMeters / safeRange)) * radarRadius;
  const azRad = (azimuthDeg * Math.PI) / 180;
  const x = Math.sin(azRad) * normalizedR;
  const z = -Math.cos(azRad) * normalizedR;
  const y = Math.min(5.5, Math.max(0.4, (elevationMeters / 40) * 4.2 + 0.5));
  return { x, y, z };
}

/**
 * Classifies low-altitude drone & helicopter airspace bands for educational situational awareness.
 */
export function classifyAirspaceZone(altitudeFt: number, distanceMeters: number): {
  band: string;
  advisory: string;
} {
  if (altitudeFt <= 400) {
    return {
      band: 'Class G · Low-Altitude UAS (≤ 400 ft AGL)',
      advisory:
        distanceMeters < 350
          ? 'Close-range Remote ID beacon inside immediate local dome.'
          : 'Standard commercial/recreational drone altitude band.',
    };
  }
  if (altitudeFt <= 1500) {
    return {
      band: 'Rotorcraft Corridor (400–1,500 ft)',
      advisory: 'Active helicopter transit / rescue lane; passive ADS-B monitoring.',
    };
  }
  return {
    band: 'Controlled Terminal Approach (> 1,500 ft)',
    advisory: 'High-altitude helicopter patrol or terminal transition airspace.',
  };
}

/**
 * Maps a live airborne contact's true received bearing, distance, altitude, and heading into 3D dome coordinates.
 * Zero artificial orbiting or bobbing: position reflects strictly the last received live ADS-B / Remote ID fix.
 */
export function advanceAirborneTrack(
  contact: LocalSkyContact,
  _elapsedSec: number,
  domeRadius = 12,
  maxRangeM = 1000
): {
  position: Vec3Tuple;
  headingRad: number;
} {
  // Compass bearing: 0 deg = North (-Z), 90 deg = East (+X)
  const bearingRad = (contact.orbitAngleDeg * Math.PI) / 180;
  const scaledR = Math.min(domeRadius * 0.94, Math.max(1.2, (contact.orbitRadiusM / maxRangeM) * domeRadius));

  const x = Math.sin(bearingRad) * scaledR;
  const z = -Math.cos(bearingRad) * scaledR;
  const y =
    contact.kind === 'drone'
      ? 1.1 + (Math.min(450, Math.max(0, contact.altitudeFt)) / 450) * 2.6
      : 4.1 + (Math.min(40000, Math.max(0, contact.altitudeFt)) / 40000) * 4.5;

  // True received compass heading in Three.js (+Z forward -> rotate by headingRad)
  const headingRad = ((180 - contact.headingDeg) * Math.PI) / 180;

  return {
    position: { x, y, z },
    headingRad,
  };
}

/**
 * Converts geodetic Latitude/Longitude (degrees) + altitude offset into 3D Cartesian coordinates on a sphere.
 * Standard Three.js sphere convention: +Y is North Pole, lon=0 faces +X, lon=90E faces -Z.
 */
export function latLonAltToCartesian(
  latDeg: number,
  lonDeg: number,
  globeRadius: number,
  altitudeOffset = 0
): Vec3Tuple {
  const r = globeRadius + altitudeOffset;
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;

  const x = -r * Math.sin(phi) * Math.cos(theta);
  const y = r * Math.cos(phi);
  const z = r * Math.sin(phi) * Math.sin(theta);

  return { x, y, z };
}

/**
 * Samples a smooth great-circle arc between two lat/lon coordinates above the globe.
 */
export function sampleGreatCircleArc(
  originLat: number,
  originLon: number,
  destLat: number,
  destLon: number,
  globeRadius: number,
  peakAltitudeOffset: number,
  segments = 48
): Vec3Tuple[] {
  const a = latLonAltToCartesian(originLat, originLon, 1, 0);
  const b = latLonAltToCartesian(destLat, destLon, 1, 0);

  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);

  const points: Vec3Tuple[] = [];
  const safeSegments = Math.max(4, segments);

  for (let i = 0; i <= safeSegments; i++) {
    const t = i / safeSegments;
    let ux: number;
    let uy: number;
    let uz: number;

    if (sinOmega < 1e-5) {
      ux = a.x + (b.x - a.x) * t;
      uy = a.y + (b.y - a.y) * t;
      uz = a.z + (b.z - a.z) * t;
    } else {
      const w1 = Math.sin((1 - t) * omega) / sinOmega;
      const w2 = Math.sin(t * omega) / sinOmega;
      ux = a.x * w1 + b.x * w2;
      uy = a.y * w1 + b.y * w2;
      uz = a.z * w1 + b.z * w2;
    }

    const len = Math.hypot(ux, uy, uz) || 1;
    const altArc = Math.sin(t * Math.PI) * peakAltitudeOffset;
    const radiusAtT = globeRadius + 0.06 + altArc;

    points.push({
      x: (ux / len) * radiusAtT,
      y: (uy / len) * radiusAtT,
      z: (uz / len) * radiusAtT,
    });
  }

  return points;
}

/**
 * Filters RF contacts by protocol kind and maximum radar range ring.
 */
export function filterRfContacts(
  contacts: RfContact[],
  filter: 'all' | 'wifi-ap' | 'ble-device',
  maxRangeM: number
): RfContact[] {
  return contacts.filter((c) => {
    if (filter !== 'all' && c.kind !== filter) return false;
    if (!c.hasRealCoordinates && c.rssiMeasured === false) return true;
    return c.distanceM <= maxRangeM;
  });
}

/**
 * Generates a deterministic azimuth (0..359) from a BSSID/MAC/UUID string for plotting
 * omnidirectional built-in host Wi-Fi/BLE contacts onto their measured RSSI distance ring.
 */
export function deterministicAzimuthFromId(identifier: string): number {
  let hash = 2166136261;
  for (let i = 0; i < identifier.length; i++) {
    hash ^= identifier.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 360);
}

/**
 * Resolves 3D local radar coordinates for any RF contact: uses exact triangulated bearing
 * when AoA/GPS coordinates exist, or places built-in omni-antenna contacts cleanly on their
 * measured RSSI distance ring using deterministic MAC/BSSID sector spacing.
 */
export function resolveRfPlotPosition(
  contact: RfContact,
  maxRangeMeters: number,
  radarRadius = 11
): {
  position: Vec3Tuple;
  azimuthDeg: number;
  isOmniEstimatedBearing: boolean;
} {
  const hasGeo = contact.hasRealCoordinates === true;
  const az = hasGeo ? contact.azimuthDeg : deterministicAzimuthFromId(contact.identifier || contact.id);
  const dist =
    contact.rssiMeasured === false
      ? Math.min(maxRangeMeters * 0.48, 22)
      : Math.max(2, Math.min(maxRangeMeters, contact.distanceM));
  const elev = hasGeo ? contact.elevationM : contact.kind === 'wifi-ap' ? 4 : 1.5;

  return {
    position: polarToRadarPosition(dist, maxRangeMeters, az, elev, radarRadius),
    azimuthDeg: az,
    isOmniEstimatedBearing: !hasGeo,
  };
}

/**
 * Maps an above-horizon satellite's true observer azimuth & elevation angle into 3D dome space.
 */
export function satelliteSkyDomePosition(
  azimuthDeg: number,
  elevationDeg: number,
  domeRadius = 12,
  altitudeKm = 550
): Vec3Tuple {
  const clampedEl = Math.max(2, Math.min(89, elevationDeg));
  const elRad = (clampedEl * Math.PI) / 180;
  const azRad = (azimuthDeg * Math.PI) / 180;
  const orbitalShellR = altitudeKm > 15000 ? domeRadius * 1.15 : domeRadius * 0.98;
  const horiz = Math.cos(elRad) * orbitalShellR;
  const x = Math.sin(azRad) * horiz;
  const z = -Math.cos(azRad) * horiz;
  const y = 3.2 + Math.sin(elRad) * (domeRadius * 0.72);
  return { x, y, z };
}

