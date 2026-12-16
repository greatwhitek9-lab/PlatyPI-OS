export type SatelliteGroupFilter = 'all' | 'gnss' | 'weather' | 'stations' | 'amateur';

export type SatelliteCategory = 'GNSS' | 'Weather' | 'Station' | 'Amateur / Satcom';

export type SatelliteVisibilityClass =
  | 'overhead-high-gain'
  | 'above-horizon'
  | 'below-horizon';

export interface CelesTrakGpRecord {
  OBJECT_NAME?: string;
  OBJECT_ID?: string;
  EPOCH?: string;
  MEAN_MOTION?: number;
  ECCENTRICITY?: number;
  INCLINATION?: number;
  RA_OF_ASC_NODE?: number;
  ARG_OF_PERICENTER?: number;
  MEAN_ANOMALY?: number;
  NORAD_CAT_ID?: number;
  BSTAR?: number;
}

export interface IssWhereTelemetry {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  velocity?: number;
  visibility?: string;
  timestamp?: number;
}

export interface LocalGnssSatObservation {
  prn: number;
  constellation: string;
  elevationDeg: number;
  azimuthDeg: number;
  snrDb: number;
  usedInFix: boolean;
}

export interface LiveSatelliteTrack {
  id: string;
  noradId: number;
  name: string;
  category: SatelliteCategory;
  downlinkLabel: string;
  nominalFreqMhz: number;
  lat: number;
  lon: number;
  altitudeKm: number;
  speedKms: number;
  azimuthDeg: number;
  elevationDeg: number;
  slantRangeKm: number;
  dopplerKhz: number;
  visibility: SatelliteVisibilityClass;
  interpretation: string;
  source: 'celestrak-gp' | 'wheretheiss-live' | 'gpsd-local' | 'nmea-local';
  snrDb?: number;
  usedInFix?: boolean;
}

const MU_EARTH_KM3_S2 = 398600.4418;
const EARTH_RADIUS_KM = 6378.137;
const EARTH_FLATTENING = 1 / 298.257223563;
const EARTH_E2 = EARTH_FLATTENING * (2 - EARTH_FLATTENING);
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const OMEGA_EARTH_RAD_S = 7.2921150e-5;
const SPEED_OF_LIGHT_KM_S = 299792.458;

function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function wrap180(deg: number): number {
  let d = wrap360(deg);
  if (d > 180) d -= 360;
  return d;
}

/**
 * Classifies a real satellite's RF constellation & primary downlink frequency band.
 */
export function classifySatelliteMission(
  name: string,
  hintGroup?: SatelliteGroupFilter
): {
  category: SatelliteCategory;
  downlinkLabel: string;
  nominalFreqMhz: number;
} {
  const upper = name.toUpperCase();
  if (
    hintGroup === 'gnss' ||
    /GPS|NAVSTAR|GALILEO|GSAT|GLONASS|COSMOS 2|BEIDOU|QZSS|IRNSS|SBAS|WAAS/.test(upper)
  ) {
    if (upper.includes('GLONASS')) {
      return { category: 'GNSS', downlinkLabel: '1602 MHz L1 FDMA', nominalFreqMhz: 1602 };
    }
    if (upper.includes('GALILEO') || upper.includes('GSAT')) {
      return { category: 'GNSS', downlinkLabel: '1575.42 MHz E1', nominalFreqMhz: 1575.42 };
    }
    if (upper.includes('BEIDOU')) {
      return { category: 'GNSS', downlinkLabel: '1561.1 MHz B1I', nominalFreqMhz: 1561.1 };
    }
    return { category: 'GNSS', downlinkLabel: '1575.42 MHz L1 C/A', nominalFreqMhz: 1575.42 };
  }

  if (
    hintGroup === 'weather' ||
    /NOAA|METEOR|GOES|METOP|FENGYUN|SUOMI|JPSS|HIMAWARI/.test(upper)
  ) {
    if (/NOAA\s*(15|18|19)/.test(upper)) {
      return { category: 'Weather', downlinkLabel: '137.1–137.9 MHz APT', nominalFreqMhz: 137.62 };
    }
    if (upper.includes('METEOR')) {
      return { category: 'Weather', downlinkLabel: '137.1–137.9 MHz LRPT', nominalFreqMhz: 137.9 };
    }
    return { category: 'Weather', downlinkLabel: '1698–1710 MHz HRPT', nominalFreqMhz: 1702.5 };
  }

  if (hintGroup === 'stations' || /ISS|ZARYA|CSS|TIANHE|TIANGONG/.test(upper)) {
    return { category: 'Station', downlinkLabel: '145.80 MHz / 437.80 MHz APRS', nominalFreqMhz: 145.8 };
  }

  if (upper.includes('STARLINK')) {
    return { category: 'Amateur / Satcom', downlinkLabel: '10.7–12.7 GHz Ku Beacon', nominalFreqMhz: 11325 };
  }
  if (upper.includes('IRIDIUM')) {
    return { category: 'Amateur / Satcom', downlinkLabel: '1626.0 MHz L-Band', nominalFreqMhz: 1626.0 };
  }

  return { category: 'Amateur / Satcom', downlinkLabel: '435.0–437.8 MHz Telemetry', nominalFreqMhz: 436.5 };
}

/**
 * Interprets pass quality and RX feasibility from elevation angle and orbital altitude.
 */
export function interpretSatellitePass(
  elevationDeg: number,
  altitudeKm: number,
  category: SatelliteCategory
): {
  visibility: SatelliteVisibilityClass;
  interpretation: string;
} {
  const orbitBand =
    altitudeKm < 2000 ? 'LEO' : altitudeKm < 25000 ? 'MEO' : 'GEO / HEO';

  if (elevationDeg >= 35) {
    return {
      visibility: 'overhead-high-gain',
      interpretation: `High-elevation ${orbitBand} pass (${elevationDeg.toFixed(0)}°) — strong line-of-sight ${category} lock.`,
    };
  }
  if (elevationDeg >= 0) {
    return {
      visibility: 'above-horizon',
      interpretation: `Above horizon in ${orbitBand} (${elevationDeg.toFixed(0)}°) — trackable orbital corridor.`,
    };
  }
  return {
    visibility: 'below-horizon',
    interpretation: `Below local horizon (${elevationDeg.toFixed(0)}° el) in ${orbitBand} — earth-occluded.`,
  };
}

/**
 * Computes Greenwich Mean Sidereal Time in radians for a UTC millisecond timestamp.
 */
export function computeGmstRad(utcMs: number): number {
  const julianDate = utcMs / 86400000 + 2440587.5;
  const d = julianDate - 2451545.0;
  const gmstDeg = wrap360(280.46061837 + 360.98564736629 * d);
  return gmstDeg * DEG_TO_RAD;
}

/**
 * Converts geodetic observer (latDeg, lonDeg, altKm) to ECEF coordinates in km.
 */
export function geodeticToEcefKm(
  latDeg: number,
  lonDeg: number,
  altKm = 0.05
): [number, number, number] {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const n = EARTH_RADIUS_KM / Math.sqrt(1 - EARTH_E2 * sinLat * sinLat);
  const x = (n + altKm) * cosLat * Math.cos(lon);
  const y = (n + altKm) * cosLat * Math.sin(lon);
  const z = (n * (1 - EARTH_E2) + altKm) * sinLat;
  return [x, y, z];
}

/**
 * Computes observer topocentric azimuth (deg), elevation (deg), slant range (km),
 * and radial velocity (km/s) given satellite ECEF position & velocity vectors.
 */
export function computeObserverLookAngles(
  observerLatDeg: number,
  observerLonDeg: number,
  satEcefKm: [number, number, number],
  satVelEcefKmS: [number, number, number] = [0, 0, 0]
): {
  azimuthDeg: number;
  elevationDeg: number;
  slantRangeKm: number;
  radialVelKmS: number;
} {
  const [ox, oy, oz] = geodeticToEcefKm(observerLatDeg, observerLonDeg, 0.05);
  const rx = satEcefKm[0] - ox;
  const ry = satEcefKm[1] - oy;
  const rz = satEcefKm[2] - oz;

  const lat = observerLatDeg * DEG_TO_RAD;
  const lon = observerLonDeg * DEG_TO_RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const east = -sinLon * rx + cosLon * ry;
  const north = -sinLat * cosLon * rx - sinLat * sinLon * ry + cosLat * rz;
  const up = cosLat * cosLon * rx + cosLat * sinLon * ry + sinLat * rz;

  const slantRangeKm = Math.max(0.1, Math.sqrt(east * east + north * north + up * up));
  const horiz = Math.sqrt(east * east + north * north);
  const elevationDeg = Math.atan2(up, horiz) * RAD_TO_DEG;
  const azimuthDeg = wrap360(Math.atan2(east, north) * RAD_TO_DEG);

  const radialVelKmS =
    (rx * satVelEcefKmS[0] + ry * satVelEcefKmS[1] + rz * satVelEcefKmS[2]) / slantRangeKm;

  return {
    azimuthDeg: Math.round(azimuthDeg * 10) / 10,
    elevationDeg: Math.round(elevationDeg * 10) / 10,
    slantRangeKm: Math.round(slantRangeKm),
    radialVelKmS: Math.round(radialVelKmS * 1000) / 1000,
  };
}

/**
 * Propagates a live CelesTrak GP element set to timestamp `nowMs` and computes
 * geodetic position, orbital velocity, observer azimuth/elevation, slant range & Doppler.
 */
export function propagateCelesTrakGpRecord(
  gp: CelesTrakGpRecord,
  observerLatDeg: number,
  observerLonDeg: number,
  nowMs: number = Date.now(),
  hintGroup?: SatelliteGroupFilter
): LiveSatelliteTrack | null {
  const meanMotionRevPerDay = Number(gp.MEAN_MOTION);
  const noradId = Number(gp.NORAD_CAT_ID);
  const name = String(gp.OBJECT_NAME ?? '').trim();
  if (!name || !Number.isFinite(meanMotionRevPerDay) || meanMotionRevPerDay <= 0 || !Number.isFinite(noradId)) {
    return null;
  }

  const epochMs = gp.EPOCH ? Date.parse(gp.EPOCH) : NaN;
  if (!Number.isFinite(epochMs)) return null;

  const ecc = Math.max(0, Math.min(0.95, Number(gp.ECCENTRICITY) || 0));
  const incRad = (Number(gp.INCLINATION) || 0) * DEG_TO_RAD;
  const raan0Rad = (Number(gp.RA_OF_ASC_NODE) || 0) * DEG_TO_RAD;
  const argp0Rad = (Number(gp.ARG_OF_PERICENTER) || 0) * DEG_TO_RAD;
  const m0Rad = (Number(gp.MEAN_ANOMALY) || 0) * DEG_TO_RAD;

  const nRadPerSec = (meanMotionRevPerDay * 2 * Math.PI) / 86400;
  const aKm = Math.cbrt(MU_EARTH_KM3_S2 / (nRadPerSec * nRadPerSec));
  if (!Number.isFinite(aKm) || aKm < EARTH_RADIUS_KM + 80) return null;

  const dtSec = (nowMs - epochMs) / 1000;

  // J2 nodal precession & apsidal drift approximation for multi-day GP accuracy
  const j2 = 1.08262668e-3;
  const pKm = aKm * (1 - ecc * ecc);
  const cosInc = Math.cos(incRad);
  const factor = -1.5 * j2 * Math.pow(EARTH_RADIUS_KM / pKm, 2) * nRadPerSec;
  const raanDot = factor * cosInc;
  const argpDot = 0.75 * j2 * Math.pow(EARTH_RADIUS_KM / pKm, 2) * nRadPerSec * (5 * cosInc * cosInc - 1);

  const raanRad = raan0Rad + raanDot * dtSec;
  const argpRad = argp0Rad + argpDot * dtSec;
  const meanAnom = (m0Rad + nRadPerSec * dtSec) % (2 * Math.PI);

  // Solve Kepler's Equation M = E - e sin(E)
  let E = meanAnom;
  for (let i = 0; i < 6; i++) {
    const f = E - ecc * Math.sin(E) - meanAnom;
    const fp = 1 - ecc * Math.cos(E);
    E -= f / (Math.abs(fp) > 1e-8 ? fp : 1);
  }

  const sinE = Math.sin(E);
  const cosE = Math.cos(E);
  const sqrtOneMinusE2 = Math.sqrt(Math.max(1e-8, 1 - ecc * ecc));
  const rKm = aKm * (1 - ecc * cosE);
  const trueAnom = Math.atan2(sqrtOneMinusE2 * sinE, cosE - ecc);
  const uRad = argpRad + trueAnom;

  const cosO = Math.cos(raanRad);
  const sinO = Math.sin(raanRad);
  const cosU = Math.cos(uRad);
  const sinU = Math.sin(uRad);
  const sinI = Math.sin(incRad);

  // ECI position (km)
  const xEci = rKm * (cosO * cosU - sinO * sinU * cosInc);
  const yEci = rKm * (sinO * cosU + cosO * sinU * cosInc);
  const zEci = rKm * (sinU * sinI);

  // Orbital velocity magnitude (km/s) & perifocal velocity transformed to ECI
  const speedKms = Math.sqrt(Math.max(0, MU_EARTH_KM3_S2 * (2 / rKm - 1 / aKm)));
  const h = Math.sqrt(MU_EARTH_KM3_S2 * pKm);
  const vxPerifocal = (-MU_EARTH_KM3_S2 / h) * Math.sin(trueAnom);
  const vyPerifocal = (MU_EARTH_KM3_S2 / h) * (ecc + Math.cos(trueAnom));
  const cosW = Math.cos(argpRad);
  const sinW = Math.sin(argpRad);
  const p1 = cosO * cosW - sinO * sinW * cosInc;
  const p2 = -cosO * sinW - sinO * cosW * cosInc;
  const q1 = sinO * cosW + cosO * sinW * cosInc;
  const q2 = -sinO * sinW + cosO * cosW * cosInc;
  const s1 = sinW * sinI;
  const s2 = cosW * sinI;

  const vxEci = p1 * vxPerifocal + p2 * vyPerifocal;
  const vyEci = q1 * vxPerifocal + q2 * vyPerifocal;
  const vzEci = s1 * vxPerifocal + s2 * vyPerifocal;

  // Rotate ECI -> ECEF via GMST
  const gmst = computeGmstRad(nowMs);
  const cosG = Math.cos(gmst);
  const sinG = Math.sin(gmst);

  const xEcef = cosG * xEci + sinG * yEci;
  const yEcef = -sinG * xEci + cosG * yEci;
  const zEcef = zEci;

  const vxEcef = cosG * vxEci + sinG * vyEci + OMEGA_EARTH_RAD_S * yEcef;
  const vyEcef = -sinG * vxEci + cosG * vyEci - OMEGA_EARTH_RAD_S * xEcef;
  const vzEcef = vzEci;

  const lonDeg = wrap180(Math.atan2(yEcef, xEcef) * RAD_TO_DEG);
  const latDeg = Math.atan2(zEcef, Math.sqrt(xEcef * xEcef + yEcef * yEcef)) * RAD_TO_DEG;
  const altitudeKm = Math.max(120, Math.round(rKm - EARTH_RADIUS_KM));

  const look = computeObserverLookAngles(
    observerLatDeg,
    observerLonDeg,
    [xEcef, yEcef, zEcef],
    [vxEcef, vyEcef, vzEcef]
  );

  const mission = classifySatelliteMission(name, hintGroup);
  const dopplerKhz =
    Math.round(((-look.radialVelKmS / SPEED_OF_LIGHT_KM_S) * mission.nominalFreqMhz * 1000) * 10) / 10;
  const pass = interpretSatellitePass(look.elevationDeg, altitudeKm, mission.category);

  return {
    id: `sat-norad-${noradId}`,
    noradId,
    name,
    category: mission.category,
    downlinkLabel: mission.downlinkLabel,
    nominalFreqMhz: mission.nominalFreqMhz,
    lat: Math.round(latDeg * 1000) / 1000,
    lon: Math.round(lonDeg * 1000) / 1000,
    altitudeKm,
    speedKms: Math.round(speedKms * 100) / 100,
    azimuthDeg: look.azimuthDeg,
    elevationDeg: look.elevationDeg,
    slantRangeKm: look.slantRangeKm,
    dopplerKhz,
    visibility: pass.visibility,
    interpretation: pass.interpretation,
    source: 'celestrak-gp',
  };
}

/**
 * Converts live `api.wheretheiss.at/v1/satellites/25544` telemetry into a resolved satellite track.
 */
export function buildTrackFromWhereTheIss(
  iss: IssWhereTelemetry,
  observerLatDeg: number,
  observerLonDeg: number
): LiveSatelliteTrack | null {
  const lat = Number(iss.latitude);
  const lon = Number(iss.longitude);
  const altKm = Number(iss.altitude);
  const velKmh = Number(iss.velocity);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altKm)) {
    return null;
  }

  const satEcef = geodeticToEcefKm(lat, lon, altKm);
  const look = computeObserverLookAngles(observerLatDeg, observerLonDeg, satEcef);
  const pass = interpretSatellitePass(look.elevationDeg, altKm, 'Station');

  return {
    id: `sat-norad-${iss.id ?? 25544}`,
    noradId: Number(iss.id) || 25544,
    name: String(iss.name || 'ISS (ZARYA)').toUpperCase(),
    category: 'Station',
    downlinkLabel: '145.80 MHz / 437.80 MHz APRS',
    nominalFreqMhz: 145.8,
    lat: Math.round(lat * 1000) / 1000,
    lon: Math.round(lon * 1000) / 1000,
    altitudeKm: Math.round(altKm),
    speedKms: Number.isFinite(velKmh) ? Math.round((velKmh / 3600) * 100) / 100 : 7.66,
    azimuthDeg: look.azimuthDeg,
    elevationDeg: look.elevationDeg,
    slantRangeKm: look.slantRangeKm,
    dopplerKhz: 0,
    visibility: pass.visibility,
    interpretation: pass.interpretation,
    source: 'wheretheiss-live',
  };
}

/**
 * Converts local GNSS skyview observations (from `gpsd` or host NMEA) into plotted satellite tracks
 * anchored overhead of the observer's coordinates.
 */
export function buildTracksFromLocalGnss(
  observations: LocalGnssSatObservation[],
  observerLatDeg: number,
  observerLonDeg: number,
  source: 'gpsd-local' | 'nmea-local' = 'gpsd-local'
): LiveSatelliteTrack[] {
  const MEO_ALT_KM = 20200;
  return observations
    .filter((o) => Number.isFinite(o.elevationDeg) && Number.isFinite(o.azimuthDeg) && o.elevationDeg >= 0)
    .map((o) => {
      const elRad = o.elevationDeg * DEG_TO_RAD;
      const azRad = o.azimuthDeg * DEG_TO_RAD;
      // Approximate sub-satellite ground footprint offset along azimuth for sky plotting
      const centralAngleDeg = Math.max(0, 76 - o.elevationDeg) * 0.85;
      const lat = Math.max(
        -85,
        Math.min(85, observerLatDeg + centralAngleDeg * Math.cos(azRad))
      );
      const lon = wrap180(
        observerLonDeg + (centralAngleDeg * Math.sin(azRad)) / Math.max(0.2, Math.cos(observerLatDeg * DEG_TO_RAD))
      );
      const slantRangeKm = Math.round(
        Math.sqrt(
          Math.pow(EARTH_RADIUS_KM * Math.sin(elRad), 2) +
            2 * EARTH_RADIUS_KM * MEO_ALT_KM +
            MEO_ALT_KM * MEO_ALT_KM
        ) -
          EARTH_RADIUS_KM * Math.sin(elRad)
      );
      const pass = interpretSatellitePass(o.elevationDeg, MEO_ALT_KM, 'GNSS');
      return {
        id: `sat-gnss-prn-${o.prn}`,
        noradId: 90000 + o.prn,
        name: `${o.constellation} PRN-${String(o.prn).padStart(2, '0')}`,
        category: 'GNSS',
        downlinkLabel: '1575.42 MHz L1 GNSS',
        nominalFreqMhz: 1575.42,
        lat: Math.round(lat * 1000) / 1000,
        lon: Math.round(lon * 1000) / 1000,
        altitudeKm: MEO_ALT_KM,
        speedKms: 3.87,
        azimuthDeg: Math.round(o.azimuthDeg * 10) / 10,
        elevationDeg: Math.round(o.elevationDeg * 10) / 10,
        slantRangeKm,
        dopplerKhz: 0,
        visibility: pass.visibility,
        interpretation: `${pass.interpretation}${o.usedInFix ? ' Used in active GNSS fix.' : ''}`,
        source,
        snrDb: o.snrDb,
        usedInFix: o.usedInFix,
      };
    });
}
