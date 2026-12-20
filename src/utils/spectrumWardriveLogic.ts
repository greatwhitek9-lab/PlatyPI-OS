import type { AreaId, MonitoredArea, RfContact } from './radarSkymapLogic.ts';

export type SpectrumBandId =
  | 'subghz-ism'
  | 'wifi-24'
  | 'ble-24'
  | 'wifi-5'
  | 'wifi-6e'
  | 'wideband-sdr';

export interface SpectrumSignalPeak {
  freqMhz: number;
  widthMhz: number;
  powerDbm: number;
  label: string;
  modulation: string;
  hopping?: boolean;
}

export interface SpectrumBandSpec {
  id: SpectrumBandId;
  name: string;
  shortLabel: string;
  startMhz: number;
  endMhz: number;
  rbwKhz: number;
  noiseFloorDbm: number;
  protocolSummary: string;
  peaks: SpectrumSignalPeak[];
}

export interface SpectrumInspection {
  freqMhz: number;
  powerDbm: number;
  peakHoldDbm: number;
  snrDb: number;
  nearestSignal: string;
  modulation: string;
}

export interface WardriveEntry {
  id: string;
  mac: string;
  ssid: string;
  authMode: string;
  firstSeenIso: string;
  channel: string;
  rssiDbm: number;
  lat: number;
  lon: number;
  altitudeM: number;
  accuracyM: number;
  type: 'WIFI' | 'BLE';
  vendor: string;
  sightings: number;
}

export const SPECTRUM_BANDS: SpectrumBandSpec[] = [
  {
    id: 'subghz-ism',
    name: 'Sub-GHz ISM & Telemetry (300–960 MHz)',
    shortLabel: 'Sub-GHz RF',
    startMhz: 300,
    endMhz: 960,
    rbwKhz: 125,
    noiseFloorDbm: -108,
    protocolSummary: 'LoRaWAN AU915, 433.92 MHz ISM sensors, 315 MHz TPMS, P25/DMR & UHF telemetry',
    peaks: [
      { freqMhz: 315.0, widthMhz: 4.5, powerDbm: -74, label: '315 MHz TPMS / Sensor', modulation: 'OOK / FSK' },
      { freqMhz: 433.92, widthMhz: 6.0, powerDbm: -56, label: '433.92 MHz ISM Weather', modulation: 'ASK / LoRa' },
      { freqMhz: 477.0, widthMhz: 5.0, powerDbm: -68, label: '477 MHz AU UHF CB', modulation: 'NFM Voice' },
      { freqMhz: 868.3, widthMhz: 5.5, powerDbm: -78, label: '868 MHz Telemetry', modulation: 'FSK' },
      { freqMhz: 916.8, widthMhz: 11.0, powerDbm: -51, label: '915–928 MHz AU LoRaWAN', modulation: 'CSS Chirp', hopping: true },
    ],
  },
  {
    id: 'wifi-24',
    name: 'Wi-Fi 2.4 GHz ISM (2400–2484 MHz)',
    shortLabel: 'Wi-Fi 2.4G',
    startMhz: 2400,
    endMhz: 2484,
    rbwKhz: 200,
    noiseFloorDbm: -96,
    protocolSummary: 'IEEE 802.11b/g/n/ax Channels 1–13 (20 MHz OFDM carriers & beacon bursts)',
    peaks: [
      { freqMhz: 2412, widthMhz: 18, powerDbm: -52, label: 'Wi-Fi CH 1 (2412 MHz)', modulation: '802.11ax OFDM' },
      { freqMhz: 2437, widthMhz: 18, powerDbm: -46, label: 'Wi-Fi CH 6 (2437 MHz)', modulation: '802.11n OFDM' },
      { freqMhz: 2462, widthMhz: 18, powerDbm: -58, label: 'Wi-Fi CH 11 (2462 MHz)', modulation: '802.11ax OFDM' },
    ],
  },
  {
    id: 'ble-24',
    name: 'Bluetooth Low Energy (2400–2482 MHz)',
    shortLabel: 'BLE 2.4G',
    startMhz: 2400,
    endMhz: 2482,
    rbwKhz: 100,
    noiseFloorDbm: -98,
    protocolSummary: 'BLE 5.x Primary Advertising Channels 37 (2402), 38 (2426), 39 (2480) + AFH data hops',
    peaks: [
      { freqMhz: 2402, widthMhz: 2.2, powerDbm: -48, label: 'BLE ADV CH 37 (2402 MHz)', modulation: 'GFSK 1M/2M' },
      { freqMhz: 2426, widthMhz: 2.2, powerDbm: -45, label: 'BLE ADV CH 38 (2426 MHz)', modulation: 'GFSK 1M/2M' },
      { freqMhz: 2444, widthMhz: 2.4, powerDbm: -63, label: 'BLE Data AFH Hop', modulation: 'GFSK AFH', hopping: true },
      { freqMhz: 2458, widthMhz: 2.4, powerDbm: -61, label: 'LE Audio Isochronous', modulation: 'GFSK 2M', hopping: true },
      { freqMhz: 2480, widthMhz: 2.2, powerDbm: -49, label: 'BLE ADV CH 39 (2480 MHz)', modulation: 'GFSK 1M/2M' },
    ],
  },
  {
    id: 'wifi-5',
    name: 'Wi-Fi 5 GHz UNII & DFS (5150–5850 MHz)',
    shortLabel: 'Wi-Fi 5G',
    startMhz: 5150,
    endMhz: 5850,
    rbwKhz: 500,
    noiseFloorDbm: -95,
    protocolSummary: 'UNII-1 (CH 36–48), DFS Weather Radar band (CH 52–144), UNII-3 (CH 149–165)',
    peaks: [
      { freqMhz: 5210, widthMhz: 75, powerDbm: -50, label: 'UNII-1 CH 42 (80 MHz)', modulation: '802.11ac/ax' },
      { freqMhz: 5530, widthMhz: 70, powerDbm: -64, label: 'DFS CH 106 (80 MHz)', modulation: '802.11ax DFS' },
      { freqMhz: 5775, widthMhz: 78, powerDbm: -44, label: 'UNII-3 CH 155 (80 MHz)', modulation: '802.11ax OFDM' },
    ],
  },
  {
    id: 'wifi-6e',
    name: 'Wi-Fi 6E 6 GHz Band (5925–7125 MHz)',
    shortLabel: 'Wi-Fi 6E',
    startMhz: 5925,
    endMhz: 7125,
    rbwKhz: 1000,
    noiseFloorDbm: -99,
    protocolSummary: '6 GHz Preferred Scanning Channels (PSC) and ultra-wide 160 MHz clean OFDM channels',
    peaks: [
      { freqMhz: 6185, widthMhz: 140, powerDbm: -49, label: '6E CH 47 (160 MHz PSC)', modulation: '802.11ax 6E' },
      { freqMhz: 6505, widthMhz: 140, powerDbm: -57, label: '6E CH 111 (160 MHz)', modulation: '802.11ax 6E' },
      { freqMhz: 6825, widthMhz: 80, powerDbm: -66, label: '6E CH 175 (80 MHz)', modulation: '802.11be/ax' },
    ],
  },
  {
    id: 'wideband-sdr',
    name: 'Wideband SDR: Airband, ADS-B, GNSS & Cellular (100–2200 MHz)',
    shortLabel: 'SDR / ADS-B',
    startMhz: 100,
    endMhz: 2200,
    rbwKhz: 1000,
    noiseFloorDbm: -104,
    protocolSummary: 'VHF Airband 121.5, NOAA 137.5, LTE 700, ADS-B 1090 MHz, GPS L1 1575.42, 4G/5G 1800/2100 MHz',
    peaks: [
      { freqMhz: 137.5, widthMhz: 16, powerDbm: -72, label: '137.5 MHz NOAA APT Sat', modulation: 'FM APT' },
      { freqMhz: 758.0, widthMhz: 45, powerDbm: -54, label: '700 MHz AU LTE B28', modulation: 'OFDMA 4G/5G' },
      { freqMhz: 1090.0, widthMhz: 24, powerDbm: -46, label: '1090 MHz ADS-B Aviation', modulation: 'PPM Mode-S', hopping: true },
      { freqMhz: 1575.42, widthMhz: 28, powerDbm: -79, label: '1575.42 MHz GPS L1', modulation: 'BPSK Spread' },
      { freqMhz: 1845.0, widthMhz: 65, powerDbm: -51, label: '1800 MHz Cellular DL', modulation: 'OFDMA LTE/NR' },
    ],
  },
];

function pseudoNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates a deterministic FFT power spectral density frame (dBm per bin) for the chosen wireless band.
 */
export function generateSpectrumFrame(
  band: SpectrumBandSpec,
  timeSec: number,
  binCount = 160,
  noiseOffsetDb = 0
): number[] {
  const safeBins = Math.max(16, binCount);
  const span = band.endMhz - band.startMhz;
  const floor = band.noiseFloorDbm + noiseOffsetDb;
  const frame: number[] = new Array(safeBins);

  for (let i = 0; i < safeBins; i++) {
    const freq = band.startMhz + (i / (safeBins - 1)) * span;
    const jitter = (pseudoNoise(i * 1.7 + Math.floor(timeSec * 8) * 3.1) - 0.5) * 4.5;
    let power = floor + jitter;

    for (let p = 0; p < band.peaks.length; p++) {
      const peak = band.peaks[p];
      const hopShift = peak.hopping
        ? Math.sin(timeSec * 1.9 + p * 2.1) * (span * 0.04)
        : 0;
      const center = peak.freqMhz + hopShift;
      const dist = Math.abs(freq - center);
      const halfW = Math.max(0.5, peak.widthMhz * 0.5);

      if (dist < halfW * 2.5) {
        // Flat-top super-Gaussian lobe for OFDM/Wi-Fi, sharper bell for narrowband
        const shapePow = band.id.startsWith('wifi') ? 3.2 : 2.0;
        const envelope = Math.exp(-Math.pow(dist / halfW, shapePow));
        const burst = peak.hopping
          ? 0.72 + 0.28 * Math.abs(Math.sin(timeSec * 3.4 + p))
          : 0.92 + 0.08 * Math.sin(timeSec * 2.1 + p * 1.3);
        const peakDbm = floor + (peak.powerDbm - floor) * envelope * burst;
        if (peakDbm > power) {
          power = peakDbm;
        }
      }
    }

    frame[i] = Math.round(Math.max(-118, Math.min(-22, power)) * 10) / 10;
  }

  return frame;
}

export function computePeakHold(current: number[], previous: number[] | null): number[] {
  if (!previous || previous.length !== current.length) {
    return [...current];
  }
  return current.map((val, idx) => Math.max(val, previous[idx]));
}

export function inspectSpectrumBin(
  band: SpectrumBandSpec,
  binIndex: number,
  frame: number[],
  peakHold: number[]
): SpectrumInspection {
  const safeIdx = Math.max(0, Math.min(frame.length - 1, binIndex));
  const freqMhz =
    band.startMhz + (safeIdx / Math.max(1, frame.length - 1)) * (band.endMhz - band.startMhz);
  const powerDbm = frame[safeIdx] ?? band.noiseFloorDbm;
  const peakHoldDbm = peakHold[safeIdx] ?? powerDbm;
  const snrDb = Math.max(0, Math.round((powerDbm - band.noiseFloorDbm) * 10) / 10);

  let nearest = band.peaks[0];
  let bestDelta = Infinity;
  for (const p of band.peaks) {
    const d = Math.abs(p.freqMhz - freqMhz);
    if (d < bestDelta) {
      bestDelta = d;
      nearest = p;
    }
  }

  const withinSignal = nearest && bestDelta <= nearest.widthMhz * 1.35;
  return {
    freqMhz: Math.round(freqMhz * 100) / 100,
    powerDbm,
    peakHoldDbm,
    snrDb,
    nearestSignal: withinSignal ? nearest.label : 'Noise Floor / Unallocated Gap',
    modulation: withinSignal ? nearest.modulation : 'Background Thermal Noise',
  };
}

/**
 * Great-circle Haversine distance in kilometers between two GPS coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 1000) / 1000;
}

/**
 * Escapes CSV values safely and neutralizes spreadsheet formula injection prefixes (=, +, -, @).
 */
export function escapeSafeCsvField(raw: string): string {
  let value = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@]/.test(value)) {
    value = `'${value}`;
  }
  if (value.includes(',') || value.includes('"')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Builds a genuine WiGLE v1.4 CSV log compatible with api.wigle.net/api/v2/file/upload.
 */
export function buildWigleCsv(
  entries: WardriveEntry[],
  adapterName = 'External-USB-Adapter'
): string {
  const metaHeader = `WigleWifi-1.4,appRelease=PlatyPi-3.0,model=${escapeSafeCsvField(
    adapterName
  )},release=Windows-Portable,device=PlatyPi,display=3D-Cockpit,board=ReceiveOnly,brand=PlatyPi`;
  const colHeader =
    'MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type';

  const rows = entries.map((e) => {
    const firstSeenFormatted = e.firstSeenIso.replace('T', ' ').slice(0, 19);
    const channelDigits = e.channel.match(/\d+/)?.[0] ?? '0';
    return [
      escapeSafeCsvField(e.mac),
      escapeSafeCsvField(e.ssid),
      escapeSafeCsvField(e.authMode),
      escapeSafeCsvField(firstSeenFormatted),
      escapeSafeCsvField(channelDigits),
      String(Math.round(e.rssiDbm)),
      e.lat.toFixed(6),
      e.lon.toFixed(6),
      e.altitudeM.toFixed(1),
      e.accuracyM.toFixed(1),
      e.type,
    ].join(',');
  });

  return [metaHeader, colHeader, ...rows].join('\n');
}

/**
 * Builds a structured Wardrift JSON payload with session summary and passive sightings.
 */
export function buildWardriftPayload(params: {
  entries: WardriveEntry[];
  areaName: string;
  adapterName: string;
  distanceKm: number;
}): string {
  const wifiCount = params.entries.filter((e) => e.type === 'WIFI').length;
  const bleCount = params.entries.filter((e) => e.type === 'BLE').length;
  return JSON.stringify(
    {
      schema: 'wardrift.passive.v1',
      exportedAt: new Date().toISOString(),
      policy: 'receive-only-passive-wardrive',
      area: params.areaName,
      adapter: params.adapterName,
      summary: {
        totalSightings: params.entries.length,
        wifiAccessPoints: wifiCount,
        bleDevices: bleCount,
        distanceKm: Math.round(params.distanceKm * 100) / 100,
      },
      observations: params.entries,
    },
    null,
    2
  );
}

/**
 * Converts a discovered local RF contact into a geo-tagged WardriveEntry.
 */
export function rfContactToWardriveEntry(
  contact: RfContact,
  lat: number,
  lon: number,
  altitudeM: number,
  accuracyM = 8.5
): WardriveEntry {
  return {
    id: `wd-${contact.id}`,
    mac: contact.identifier.split(' ')[0],
    ssid: contact.label,
    authMode:
      contact.kind === 'wifi-ap'
        ? `[${contact.securityOrClass}][ESS]`
        : `[BLE][${contact.securityOrClass}]`,
    firstSeenIso: new Date().toISOString(),
    channel: contact.channelOrUuid,
    rssiDbm: contact.rssiDbm,
    lat,
    lon,
    altitudeM,
    accuracyM,
    type: contact.kind === 'wifi-ap' ? 'WIFI' : 'BLE',
    vendor: contact.vendor,
    sightings: 1,
  };
}

/**
 * Deduplicates passive wardrive sightings by MAC + Type, keeping the strongest RSSI coordinates.
 */
export function dedupeWardriveEntries(
  existing: WardriveEntry[],
  incoming: WardriveEntry
): WardriveEntry[] {
  const key = `${incoming.type}:${incoming.mac.toUpperCase()}`;
  const idx = existing.findIndex((e) => `${e.type}:${e.mac.toUpperCase()}` === key);
  if (idx === -1) {
    return [incoming, ...existing];
  }
  const current = existing[idx];
  const stronger = incoming.rssiDbm > current.rssiDbm;
  const updated: WardriveEntry = {
    ...current,
    rssiDbm: stronger ? incoming.rssiDbm : current.rssiDbm,
    lat: stronger ? incoming.lat : current.lat,
    lon: stronger ? incoming.lon : current.lon,
    sightings: current.sightings + 1,
  };
  const next = [...existing];
  next[idx] = updated;
  return next;
}

/**
 * Computes a realistic moving street waypoint around a monitored area for desktop wardrive testing.
 */
export function generateSimulatedDriveWaypoint(
  area: MonitoredArea,
  step: number
): { lat: number; lon: number; speedKmh: number; headingDeg: number } {
  const theta = step * 0.28;
  const latOffset = Math.sin(theta) * 0.0042 + Math.cos(theta * 0.5) * 0.0014;
  const lonOffset = Math.cos(theta) * 0.0048;
  const lat = Math.round((area.lat + latOffset) * 1e6) / 1e6;
  const lon = Math.round((area.lon + lonOffset) * 1e6) / 1e6;
  const speedKmh = Math.round((34 + Math.sin(step * 0.7) * 11) * 10) / 10;
  const headingDeg = Math.round(((theta * 180) / Math.PI + 90) % 360);
  return { lat, lon, speedKmh, headingDeg };
}

/**
 * Creates a new geo-tagged passive Wi-Fi AP or BLE sighting along the active wardrive coordinate.
 */
export function createMobileWardriveSighting(
  areaId: AreaId,
  step: number,
  lat: number,
  lon: number,
  altitudeM: number
): WardriveEntry {
  const isWifi = step % 2 === 0;
  const hexA = String(((step * 17 + 23) % 89) + 10);
  const hexB = String(((step * 31 + 11) % 89) + 10);
  const prefix = areaId.slice(0, 3).toUpperCase();

  if (isWifi) {
    const chList = ['CH 1', 'CH 6', 'CH 11', 'CH 36', 'CH 149'];
    const vendors = ['Ubiquiti UniFi', 'Cisco Meraki', 'TP-Link', 'Aruba HPE', 'Telstra Gateway'];
    return {
      id: `wd-mob-wifi-${step}-${Date.now()}`,
      mac: `A4:2B:8C:${hexA}:${hexB}:1F`,
      ssid: `${prefix}-DriveAP-${String(step).padStart(2, '0')}`,
      authMode: step % 5 === 0 ? '[WPA2-PSK-CCMP][ESS]' : '[WPA3-SAE-CCMP][ESS]',
      firstSeenIso: new Date().toISOString(),
      channel: chList[step % chList.length],
      rssiDbm: -50 - ((step * 7) % 32),
      lat,
      lon,
      altitudeM,
      accuracyM: 6.5,
      type: 'WIFI',
      vendor: vendors[step % vendors.length],
      sightings: 1,
    };
  }

  const bleKinds = ['BLE Audio Sink', 'EV Infotainment', 'Env Sensor Beacon', 'Fitness Wearable'];
  return {
    id: `wd-mob-ble-${step}-${Date.now()}`,
    mac: `D8:F1:5B:${hexB}:${hexA}:4E`,
    ssid: `${prefix}-BLE-${String(step).padStart(2, '0')}`,
    authMode: `[BLE][${bleKinds[step % bleKinds.length]}]`,
    firstSeenIso: new Date().toISOString(),
    channel: step % 3 === 0 ? 'ADV 37' : step % 3 === 1 ? 'ADV 38' : 'ADV 39',
    rssiDbm: -54 - ((step * 9) % 28),
    lat,
    lon,
    altitudeM,
    accuracyM: 7.2,
    type: 'BLE',
    vendor: step % 2 === 0 ? 'Nordic Semiconductor' : 'Harman / Sony BLE',
    sightings: 1,
  };
}
