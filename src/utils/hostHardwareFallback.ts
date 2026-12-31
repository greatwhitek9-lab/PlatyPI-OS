import { classifyRealSignalDevice, type LiveRfDetection } from './liveSignalEngine.ts';
import type { DetectedOsAdapter } from './sensorFusionEngine.ts';
import type { LocalGnssSatObservation } from './satelliteTrackerEngine.ts';
import { resolveWifiBandAndFrequency } from './continuousWifiLogic.ts';

export interface HostLocationFix {
  lat: number;
  lon: number;
  accuracyM: number;
  source: 'gpsd-local' | 'host-os-location' | 'termux-gps' | 'host-network-geo';
  label: string;
  city?: string;
  country?: string;
}

export interface HostBleHardwareDevice {
  address: string;
  name: string;
  connected: boolean;
  serviceHint: string;
}

export type TelemetryDomainId = 'wifi' | 'ble' | 'gps' | 'flights' | 'satellites';

export interface DomainHardwareResolution {
  domain: TelemetryDomainId;
  title: string;
  mode: 'external-peripheral' | 'host-builtin' | 'standby';
  activeSourceLabel: string;
  resolvedCount: number;
  detail: string;
}

function buildWifiDetection(
  ssid: string,
  bssid: string,
  rssiDbm: number,
  channelNum: number,
  band: string,
  security: string,
  nowIso: string
): LiveRfDetection {
  const cleanBssid = bssid.toUpperCase();
  const label = ssid.trim() || '<Hidden SSID>';
  const classified = classifyRealSignalDevice({
    transport: 'WIFI',
    nameOrSsid: label,
    mac: cleanBssid,
  });

  return {
    id: `live-wifi-${cleanBssid.replace(/:/g, '').toLowerCase()}`,
    transport: 'WIFI',
    category: classified.category,
    label,
    identifier: cleanBssid,
    vendor: classified.vendorHint,
    band,
    channelOrUuid: `CH ${channelNum}`,
    securityOrClass: security.trim() || 'Open / Unencrypted',
    rssiDbm: Math.max(-100, Math.min(-20, Math.round(rssiDbm))),
    matchedSignature: classified.matchedSignature,
    source: 'os-wifi-scan',
    observedAtIso: nowIso,
  };
}

/**
 * Parses `airport -s` output on macOS (`SSID BSSID RSSI CHANNEL HT CC SECURITY`).
 */
export function parseMacAirportScan(
  output: string,
  nowIso: string = new Date().toISOString()
): LiveRfDetection[] {
  const lines = output.split(/\r?\n/);
  const results: LiveRfDetection[] = [];

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line || /^\s*SSID\s+BSSID/i.test(line)) continue;
    const match = line.match(
      /^\s*(.*?)\s+([0-9a-f]{2}(?::[0-9a-f]{2}){5})\s+(-?\d{1,3})\s+(\S+)\s+\S+\s+\S+\s+(.+?)\s*$/i
    );
    if (!match) continue;
    const ssid = match[1].trim() || '<Hidden SSID>';
    const bssid = match[2].toUpperCase();
    const rssiDbm = Number(match[3]) || -78;
    const channelRaw = match[4].split(',')[0].trim();
    const chNum = Number.parseInt(channelRaw.replace(/[^0-9]/g, ''), 10);
    const resolved = resolveWifiBandAndFrequency({
      channel: Number.isFinite(chNum) ? chNum : undefined,
      bandHint: match[4],
    });
    const security = match[5].trim() || 'Open / Unencrypted';

    results.push(
      buildWifiDetection(ssid, bssid, rssiDbm, resolved.channelNum, resolved.bandLabel, security, nowIso)
    );
  }

  return results;
}

/**
 * Parses macOS `system_profiler SPAirPortDataType` output for associated & nearby Wi-Fi networks.
 */
export function parseMacSystemProfilerAirport(
  output: string,
  nowIso: string = new Date().toISOString()
): LiveRfDetection[] {
  const results: LiveRfDetection[] = [];
  const seen = new Set<string>();
  const lines = output.split(/\r?\n/);

  let inOtherNetworks = false;
  let currentSsid = '';
  let currentChannel = 1;
  let currentBandHint = '';
  let currentRssi = -72;
  let currentSecurity = 'WPA2 Personal';
  let currentBssid = '';

  const flush = () => {
    if (!currentSsid) return;
    const key = (currentBssid || currentSsid).toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    const resolved = resolveWifiBandAndFrequency({
      channel: currentChannel,
      bandHint: currentBandHint,
    });
    const fallbackBssid = `02:00:00:${String(results.length).padStart(2, '0')}:00:01`;
    results.push(
      buildWifiDetection(
        currentSsid,
        currentBssid || fallbackBssid,
        currentRssi,
        resolved.channelNum,
        resolved.bandLabel,
        currentSecurity,
        nowIso
      )
    );
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/Current Network Information:|Other Local Wi-Fi Networks:/i.test(line)) {
      flush();
      inOtherNetworks = true;
      currentSsid = '';
      currentBssid = '';
      currentBandHint = '';
      continue;
    }
    if (!inOtherNetworks) continue;

    const headingMatch = line.match(/^\s{10,16}([^:][^:]*):\s*$/);
    if (headingMatch && !/PHY Mode|BSSID|Channel|Country|Network Type|Security|Signal/i.test(headingMatch[1])) {
      flush();
      currentSsid = headingMatch[1].trim();
      currentChannel = 6;
      currentBandHint = '';
      currentRssi = -72;
      currentSecurity = 'WPA2 Personal';
      currentBssid = '';
      continue;
    }

    const kv = line.match(/^\s*([^:]+):\s*(.+)$/);
    if (!kv || !currentSsid) continue;
    const key = kv[1].trim().toLowerCase();
    const val = kv[2].trim();

    if (key === 'bssid') {
      currentBssid = val.toUpperCase();
    } else if (key === 'channel') {
      currentBandHint = val;
      const ch = Number.parseInt(val, 10);
      if (Number.isFinite(ch)) currentChannel = ch;
    } else if (key === 'security') {
      currentSecurity = val || 'Open / Unencrypted';
    } else if (key.includes('signal / noise') || key === 'signal') {
      const sigMatch = val.match(/(-?\d+)\s*dBm/i);
      if (sigMatch) currentRssi = Number(sigMatch[1]);
    }
  }
  flush();

  return results;
}

/**
 * Parses Linux `iw dev <iface> scan` output as a fallback when `nmcli` is absent.
 */
export function parseLinuxIwScan(
  output: string,
  nowIso: string = new Date().toISOString()
): LiveRfDetection[] {
  const blocks = output.split(/(?=^BSS\s+[0-9a-f:]{17})/im);
  const results: LiveRfDetection[] = [];

  for (const block of blocks) {
    const bssMatch = block.match(/^BSS\s+([0-9a-f]{2}(?::[0-9a-f]{2}){5})/im);
    if (!bssMatch) continue;
    const bssid = bssMatch[1].toUpperCase();
    const ssidMatch = block.match(/^\s*SSID:\s*(.*)$/im);
    const freqMatch = block.match(/^\s*freq:\s*(\d+)/im);
    const sigMatch = block.match(/^\s*signal:\s*(-?\d+(?:\.\d+)?)\s*dBm/im);
    const hasRsn = /RSN:/i.test(block);
    const hasWpa = /WPA:/i.test(block);

    const ssid = (ssidMatch?.[1] ?? '').trim() || '<Hidden SSID>';
    const freqMhz = freqMatch ? Number(freqMatch[1]) : 2437;
    const rssiDbm = sigMatch ? Math.round(Number(sigMatch[1])) : -76;
    const resolved = resolveWifiBandAndFrequency({ frequencyMhz: freqMhz });
    const security = hasRsn ? 'WPA2/WPA3 (RSN)' : hasWpa ? 'WPA' : 'Open / Unencrypted';

    results.push(
      buildWifiDetection(ssid, bssid, rssiDbm, resolved.channelNum, resolved.bandLabel, security, nowIso)
    );
  }

  return results;
}

/**
 * Parses macOS `system_profiler SPBluetoothDataType` for Bluetooth devices & controller presence.
 */
export function parseMacBluetoothProfiler(output: string): {
  controllerPresent: boolean;
  devices: HostBleHardwareDevice[];
} {
  const controllerPresent = /Bluetooth Controller|Address:|State:\s*AttribOn|Chipset:/i.test(output);
  const devices: HostBleHardwareDevice[] = [];
  const seen = new Set<string>();
  const lines = output.split(/\r?\n/);

  let currentName = '';
  let currentAddr = '';
  let currentConnected = false;
  let currentClass = 'Bluetooth Device';
  let inControllerSection = false;
  let currentSectionConnected = false;

  const flush = () => {
    if (!currentAddr || inControllerSection) return;
    const mac = currentAddr.toUpperCase();
    if (seen.has(mac)) return;
    seen.add(mac);
    devices.push({
      address: mac,
      name: currentName || `Bluetooth ${mac.slice(-5)}`,
      connected: currentConnected,
      serviceHint: currentClass,
    });
  };

  for (const raw of lines) {
    const heading = raw.match(/^\s{4,16}([^:]+):\s*$/);
    if (heading) {
      const hName = heading[1].trim();
      if (/^Bluetooth Controller$/i.test(hName)) {
        flush();
        inControllerSection = true;
        currentAddr = '';
        continue;
      }
      if (/^Connected$/i.test(hName)) {
        flush();
        inControllerSection = false;
        currentSectionConnected = true;
        currentName = '';
        currentAddr = '';
        continue;
      }
      if (/^(Not Connected|Devices \(Paired, Configured, etc\.\))$/i.test(hName)) {
        flush();
        inControllerSection = false;
        currentSectionConnected = false;
        currentName = '';
        currentAddr = '';
        continue;
      }
      if (!/^(Services|Hardware, Software, and Firmware)$/i.test(hName)) {
        flush();
        inControllerSection = false;
        currentName = hName;
        currentAddr = '';
        currentConnected = currentSectionConnected;
        currentClass = 'Bluetooth LE / Classic';
        continue;
      }
    }

    const kv = raw.match(/^\s*([^:]+):\s*(.+)$/);
    if (!kv || inControllerSection) continue;
    const key = kv[1].trim().toLowerCase();
    const val = kv[2].trim();

    if (key === 'address' && /[0-9a-f]{2}([:-][0-9a-f]{2}){5}/i.test(val)) {
      currentAddr = val.replace(/-/g, ':').toUpperCase();
    } else if (key === 'connected') {
      currentConnected = /^yes$/i.test(val);
    } else if (key === 'minor type' || key === 'major type') {
      currentClass = val;
    }
  }
  flush();

  return { controllerPresent, devices };
}

/**
 * Parses Windows PowerShell Bluetooth PnP output (`Name | InstanceId | Status`).
 */
export function parseWinBluetoothPnp(output: string): {
  controllerPresent: boolean;
  devices: HostBleHardwareDevice[];
} {
  const lines = output.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let controllerPresent = false;
  const devices: HostBleHardwareDevice[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const [namePart, instancePart, statusPart] = line.split('|').map((s) => s.trim());
    if (!namePart) continue;
    if (/Bluetooth|Wireless|Adapter|Radio/i.test(namePart)) {
      controllerPresent = true;
    }
    const macMatch = (instancePart || '').match(/([0-9A-F]{12})/i);
    if (macMatch) {
      const rawHex = macMatch[1].toUpperCase();
      const mac = rawHex.match(/.{2}/g)?.join(':') ?? rawHex;
      if (!seen.has(mac)) {
        seen.add(mac);
        devices.push({
          address: mac,
          name: namePart,
          connected: /ok/i.test(statusPart || ''),
          serviceHint: 'Windows Built-In Bluetooth Stack',
        });
      }
    }
  }

  return { controllerPresent, devices };
}

/**
 * Parses `gpspipe -w` NDJSON output for TPV GPS coordinates and SKY GNSS satellite views.
 */
export function parseGpsdSkyOrTpv(ndjson: string): {
  fix: HostLocationFix | null;
  satellites: LocalGnssSatObservation[];
} {
  let fix: HostLocationFix | null = null;
  const satMap = new Map<number, LocalGnssSatObservation>();

  for (const rawLine of ndjson.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith('{')) continue;
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      if (obj.class === 'TPV') {
        const lat = Number(obj.lat);
        const lon = Number(obj.lon);
        if (
          Number.isFinite(lat) &&
          Number.isFinite(lon) &&
          lat >= -90 &&
          lat <= 90 &&
          lon >= -180 &&
          lon <= 180
        ) {
          const eph = Number(obj.epx ?? obj.epy ?? 12);
          fix = {
            lat: Math.round(lat * 1_000_000) / 1_000_000,
            lon: Math.round(lon * 1_000_000) / 1_000_000,
            accuracyM: Number.isFinite(eph) && eph > 0 ? Math.round(eph) : 12,
            source: 'gpsd-local',
            label: 'Host gpsd GNSS Receiver',
          };
        }
      } else if (obj.class === 'SKY' && Array.isArray(obj.satellites)) {
        for (const item of obj.satellites) {
          if (!item || typeof item !== 'object') continue;
          const s = item as Record<string, unknown>;
          const prn = Number(s.PRN);
          const el = Number(s.el);
          const az = Number(s.az);
          const ss = Number(s.ss ?? 0);
          if (!Number.isFinite(prn) || !Number.isFinite(el) || !Number.isFinite(az) || el < 0) continue;
          const gnssId = Number(s.gnssid);
          const constellation =
            gnssId === 2
              ? 'GALILEO'
              : gnssId === 3
                ? 'BEIDOU'
                : gnssId === 6
                  ? 'GLONASS'
                  : prn >= 65 && prn <= 96
                    ? 'GLONASS'
                    : 'GPS';
          satMap.set(prn, {
            prn,
            constellation,
            elevationDeg: el,
            azimuthDeg: az,
            snrDb: Number.isFinite(ss) ? Math.round(ss) : 0,
            usedInFix: Boolean(s.used),
          });
        }
      }
    } catch {
      // Ignore malformed partial JSON lines
    }
  }

  return { fix, satellites: Array.from(satMap.values()) };
}

/**
 * Parses NMEA `$GPGSV`/`$GNGSV`/`$GLGSV` satellite-in-view sentences and `$GPGGA`/`$GNGGA` coordinates.
 */
export function parseNmeaGsvGga(nmeaText: string): {
  fix: HostLocationFix | null;
  satellites: LocalGnssSatObservation[];
} {
  let fix: HostLocationFix | null = null;
  const satMap = new Map<number, LocalGnssSatObservation>();

  const parseCoord = (dm: string, hemi: string): number | null => {
    const val = Number.parseFloat(dm);
    if (!Number.isFinite(val)) return null;
    const deg = Math.floor(val / 100);
    const min = val - deg * 100;
    let dec = deg + (min / 60);
    if (hemi === 'S' || hemi === 'W') dec = -dec;
    return Math.round(dec * 1_000_000) / 1_000_000;
  };

  for (const raw of nmeaText.split(/\r?\n/)) {
    const line = raw.trim().split('*')[0];
    if (!line.startsWith('$')) continue;
    const parts = line.split(',');
    const sentence = parts[0].slice(3);

    if (sentence === 'GGA' && parts.length >= 7) {
      const quality = Number.parseInt(parts[6], 10);
      const lat = parseCoord(parts[2], parts[3]);
      const lon = parseCoord(parts[4], parts[5]);
      if (quality > 0 && lat !== null && lon !== null) {
        const hdop = Number.parseFloat(parts[8] || '1.5');
        fix = {
          lat,
          lon,
          accuracyM: Number.isFinite(hdop) ? Math.round(hdop * 6) : 10,
          source: 'gpsd-local',
          label: 'Host NMEA GNSS',
        };
      }
    } else if (sentence === 'GSV' && parts.length >= 8) {
      const talker = parts[0].slice(1, 3);
      const constellation =
        talker === 'GL' ? 'GLONASS' : talker === 'GA' ? 'GALILEO' : talker === 'GB' ? 'BEIDOU' : 'GPS';
      for (let i = 4; i + 3 < parts.length; i += 4) {
        const prn = Number.parseInt(parts[i], 10);
        const el = Number.parseInt(parts[i + 1], 10);
        const az = Number.parseInt(parts[i + 2], 10);
        const snr = Number.parseInt(parts[i + 3] || '0', 10);
        if (Number.isFinite(prn) && Number.isFinite(el) && Number.isFinite(az) && el >= 0) {
          satMap.set(prn, {
            prn,
            constellation,
            elevationDeg: el,
            azimuthDeg: az,
            snrDb: Number.isFinite(snr) ? snr : 0,
            usedInFix: Number.isFinite(snr) && snr > 18,
          });
        }
      }
    }
  }

  return { fix, satellites: Array.from(satMap.values()) };
}

/**
 * Parses `lat,lon,accuracy` output from Windows `GeoCoordinateWatcher` PowerShell helper.
 */
export function parseWinGeoCoordinateOutput(text: string): HostLocationFix | null {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  const acc = match[3] ? Number(match[3]) : 80;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  return {
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lon: Math.round(lon * 1_000_000) / 1_000_000,
    accuracyM: Number.isFinite(acc) ? Math.round(acc) : 80,
    source: 'host-os-location',
    label: 'Windows Built-In Location Service',
  };
}

/**
 * Normalizes public-IP geolocation payloads (`ipwho.is`, `ipapi.co`, `ip-api`) into a validated HostLocationFix.
 */
export function parsePublicIpGeoResponse(raw: Record<string, unknown>): HostLocationFix | null {
  const lat = Number(raw.latitude ?? raw.lat);
  const lon = Number(raw.longitude ?? raw.lon);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180 ||
    (lat === 0 && lon === 0)
  ) {
    return null;
  }
  const city = typeof raw.city === 'string' && raw.city.trim() ? raw.city.trim() : undefined;
  const country =
    typeof raw.country === 'string' && raw.country.trim()
      ? raw.country.trim()
      : typeof raw.country_name === 'string' && raw.country_name.trim()
        ? raw.country_name.trim()
        : undefined;
  const place = [city, country].filter(Boolean).join(', ');
  return {
    lat: Math.round(lat * 10000) / 10000,
    lon: Math.round(lon * 10000) / 10000,
    accuracyM: 4500,
    source: 'host-network-geo',
    label: place ? `Host Network Geo (${place})` : 'Host Built-In Network Location',
    city,
    country,
  };
}

export interface DomainResolutionInput {
  osAdapters: DetectedOsAdapter[];
  hasWebBleActive: boolean;
  hasSdrExternal: boolean;
  wifiCount: number;
  bleCount: number;
  gpsSource: string | null;
  hasCoordinates: boolean;
  flightCount: number;
  flightSource: string;
  satelliteCount: number;
  satelliteSource: string;
  localGnssCount: number;
}

/**
 * Resolves the hardware source status across all 5 PlatyPiOS telemetry domains so operators
 * see at a glance whether external peripherals or host built-in hardware are actively collecting.
 */
export function resolveHardwareDomainMatrix(
  input: DomainResolutionInput
): DomainHardwareResolution[] {
  const externalWifi = input.osAdapters.find((a) => a.kind === 'wifi-usb');
  const externalBle = input.osAdapters.find((a) => a.kind === 'ble-usb' || a.kind === 'heltec-t114');

  const builtinWifi = input.osAdapters.find((a) => a.kind === 'wifi-internal');
  const builtinBle = input.osAdapters.find((a) => a.kind === 'ble-internal');

  const wifiExternal = Boolean(externalWifi);
  const bleExternal = Boolean(externalBle);
  const gpsExternal = Boolean(
    input.gpsSource && /t114|serial|usb|external/i.test(input.gpsSource)
  );
  const flightExternal = input.hasSdrExternal || /dump1090|rtl-sdr|hackrf/i.test(input.flightSource);
  const satExternal =
    input.hasSdrExternal || (input.localGnssCount > 0 && /usb|t114/i.test(input.gpsSource ?? ''));

  return [
    {
      domain: 'wifi',
      title: 'Wi-Fi',
      mode: wifiExternal ? 'external-peripheral' : 'host-builtin',
      activeSourceLabel: wifiExternal
        ? externalWifi!.name
        : builtinWifi
          ? `Built-In (${builtinWifi.interfaceOrPort})`
          : 'Host Built-In Wi-Fi',
      resolvedCount: input.wifiCount,
      detail: wifiExternal
        ? 'External USB monitor adapter active'
        : 'Host built-in NIC omnidirectional RSSI + BSSID resolver',
    },
    {
      domain: 'ble',
      title: 'BLE',
      mode: bleExternal ? 'external-peripheral' : 'host-builtin',
      activeSourceLabel: bleExternal
        ? externalBle!.name
        : input.hasWebBleActive
          ? 'Built-In BLE + WebBLE'
          : builtinBle
            ? `Built-In (${builtinBle.interfaceOrPort})`
            : 'Host Built-In BLE',
      resolvedCount: input.bleCount,
      detail: bleExternal
        ? 'External BLE dongle / T114 passive scanner'
        : 'Host built-in Bluetooth controller & WebBLE fallback',
    },
    {
      domain: 'gps',
      title: 'GPS / GNSS',
      mode: gpsExternal
        ? 'external-peripheral'
        : input.hasCoordinates
          ? 'host-builtin'
          : 'standby',
      activeSourceLabel: gpsExternal
        ? input.gpsSource!
        : input.hasCoordinates
          ? input.gpsSource || 'Host Built-In Fix'
          : 'Resolving Host Fix...',
      resolvedCount: input.hasCoordinates ? 1 : 0,
      detail: gpsExternal
        ? 'External USB / Meshtastic GNSS fix'
        : 'Built-in browser GPS, OS location service, or host network geo',
    },
    {
      domain: 'flights',
      title: 'Flight Info',
      mode: flightExternal
        ? 'external-peripheral'
        : input.hasCoordinates
          ? 'host-builtin'
          : 'standby',
      activeSourceLabel: flightExternal
        ? 'External 1090 MHz SDR'
        : 'Host Network ADS-B',
      resolvedCount: input.flightCount,
      detail: flightExternal
        ? 'Hardware dump1090 SDR decoder'
        : 'Area ADS-B anchored automatically to resolved host GPS',
    },
    {
      domain: 'satellites',
      title: 'Satellites',
      mode: satExternal
        ? 'external-peripheral'
        : input.satelliteCount > 0 || input.hasCoordinates
          ? 'host-builtin'
          : 'standby',
      activeSourceLabel:
        input.localGnssCount > 0
          ? `Host GNSS (${input.localGnssCount} SV) + Orbitals`
          : 'Built-In Orbital Resolver',
      resolvedCount: input.satelliteCount,
      detail:
        input.localGnssCount > 0
          ? 'Host GNSS skyview + CelesTrak Kepler pass solver'
          : 'Host clock + location propagating live CelesTrak & ISS passes',
    },
  ];
}
