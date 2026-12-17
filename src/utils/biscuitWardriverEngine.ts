import type { WardriveEntry } from './spectrumWardriveLogic.ts';
import type { FusedGpsFix, FusedRfDetection } from './sensorFusionEngine.ts';
import { classifyRealSignalDevice } from './liveSignalEngine.ts';

export type BiscuitHardwareModel = 'biscuit' | 'biscuit-pro';

export interface BiscuitUsbFilter {
  vendorId: number;
  productId?: number;
  label: string;
}

export const BISCUIT_BOARD_SPECS = {
  models: [
    {
      id: 'biscuit' as BiscuitHardwareModel,
      name: 'Biscuit Wardriver Board',
      mcu: 'ESP32 / ESP32-C3 + GNSS Module',
      usbChips: ['Espressif USB-JTAG/CDC (303a:1001)', 'SiLabs CP2102N (10c4:ea60)', 'WCH CH9102/CH340 (1a86:55d4)'],
      baudRate: 115200,
      capabilities: ['2.4 GHz Wi-Fi Promiscuous', 'BLE Advertising Scan', 'NMEA GNSS', 'SD WiGLE CSV Log'],
    },
    {
      id: 'biscuit-pro' as BiscuitHardwareModel,
      name: 'Biscuit Pro Wardriver Board',
      mcu: 'Dual-MCU ESP32-S3 + Dedicated GNSS + MicroSD',
      usbChips: ['Espressif ESP32-S3 USB-OTG/CDC (303a:1001 / 303a:0002 / 303a:80c2)', 'WCH CH9102 (1a86:55d4)'],
      baudRate: 115200,
      capabilities: ['Concurrent Wi-Fi + BLE Wardrive', 'Multi-Constellation GPS/GLONASS', 'USB-C OTG Serial Telemetry', 'Live WiGLE CSV v1.4 Stream'],
    },
  ],
  defaultBaudRate: 115200,
  alternateBaudRates: [115200, 921600, 57600, 9600] as const,
};

export const BISCUIT_USB_FILTERS: readonly BiscuitUsbFilter[] = [
  { vendorId: 0x303a, productId: 0x1001, label: 'Biscuit / ESP32-S3 USB JTAG/Serial (303a:1001)' },
  { vendorId: 0x303a, productId: 0x0002, label: 'Biscuit Pro ESP32-S2/S3 USB CDC (303a:0002)' },
  { vendorId: 0x303a, productId: 0x80c2, label: 'Biscuit Pro ESP32-S3 Wardriver (303a:80c2)' },
  { vendorId: 0x10c4, productId: 0xea60, label: 'Biscuit Silicon Labs CP210x UART (10c4:ea60)' },
  { vendorId: 0x1a86, productId: 0x55d4, label: 'Biscuit Pro WCH CH9102 UART (1a86:55d4)' },
  { vendorId: 0x1a86, productId: 0x7523, label: 'Biscuit WCH CH340 UART (1a86:7523)' },
];

export const BISCUIT_WEB_SERIAL_FILTERS = BISCUIT_USB_FILTERS.map((f) => ({
  usbVendorId: f.vendorId,
  ...(f.productId !== undefined ? { usbProductId: f.productId } : {}),
}));

export const BISCUIT_UDEV_RULES = [
  '# PlatyPiOS Biscuit & Biscuit Pro Wardriver udev rules',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="1001", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="0002", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="80c2", MODE="0666", GROUP="dialout", SYMLINK+="platypi-biscuit"',
  'SUBSYSTEM=="usb", ATTR{idVendor}=="303a", MODE="0666", GROUP="plugdev"',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", ATTRS{idProduct}=="ea60", MODE="0666", GROUP="dialout"',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", ATTRS{idProduct}=="55d4", MODE="0666", GROUP="dialout"',
  'SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", ATTRS{idProduct}=="7523", MODE="0666", GROUP="dialout"',
].join('\n');

export type BiscuitSerialCommand =
  | 'INFO'
  | 'SCAN START'
  | 'SCAN STOP'
  | 'GPS STATUS'
  | 'EXPORT WIGLE'
  | 'STATUS';

const ALLOWED_SERIAL_COMMANDS = new Set<BiscuitSerialCommand>([
  'INFO',
  'SCAN START',
  'SCAN STOP',
  'GPS STATUS',
  'EXPORT WIGLE',
  'STATUS',
]);

export const BISCUIT_HOST_SERIAL_CANDIDATES = [
  '/dev/platypi-biscuit',
  '/dev/ttyACM0',
  '/dev/ttyACM1',
  '/dev/ttyUSB0',
  '/dev/ttyUSB1',
] as const;

export function validateBiscuitSerialPortPath(rawPath: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  const trimmed = String(rawPath || '').trim();
  if (!trimmed) {
    return { valid: false, sanitized: '', error: 'Serial port path is required.' };
  }
  if (/^\/dev\/(platypi-biscuit|ttyACM\d{1,2}|ttyUSB\d{1,2}|cu\.usb[A-Za-z0-9._-]+|tty\.usb[A-Za-z0-9._-]+)$/.test(trimmed)) {
    return { valid: true, sanitized: trimmed };
  }
  if (/^COM\d{1,3}$/i.test(trimmed)) {
    return { valid: true, sanitized: trimmed.toUpperCase() };
  }
  return {
    valid: false,
    sanitized: '',
    error: 'Invalid Biscuit serial port path. Use /dev/platypi-biscuit, /dev/ttyACM*, /dev/ttyUSB*, /dev/cu.usb*, or COM*.',
  };
}

export function buildBiscuitSerialCommand(command: BiscuitSerialCommand): string {
  if (!ALLOWED_SERIAL_COMMANDS.has(command)) {
    throw new Error(`Unsupported Biscuit serial command: ${String(command)}`);
  }
  return `${command}\r\n`;
}

export interface BiscuitTelemetryParseResult {
  entries: WardriveEntry[];
  gpsFix: FusedGpsFix | null;
  statusLines: string[];
  modelDetected: BiscuitHardwareModel | null;
}

function nmeaCoordToDecimal(raw: string, hemi: string): number | null {
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num) || raw.length < 4) return null;
  const degLen = raw.indexOf('.') >= 5 ? 3 : 2;
  const degrees = Number.parseInt(raw.slice(0, degLen), 10);
  const minutes = Number.parseFloat(raw.slice(degLen));
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes)) return null;
  let dec = degrees + minutes / 60;
  if (hemi === 'S' || hemi === 'W') dec = -dec;
  return Number(dec.toFixed(6));
}

export function parseNmeaGpsSentence(
  line: string,
  observedAtIso: string = new Date().toISOString()
): FusedGpsFix | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('$')) return null;
  const core = trimmed.split('*')[0];
  const parts = core.split(',');
  const sentence = parts[0].toUpperCase();

  // $GPGGA / $GNGGA
  if (sentence.endsWith('GGA') && parts.length >= 10) {
    const fixQuality = Number.parseInt(parts[6] || '0', 10);
    if (!Number.isFinite(fixQuality) || fixQuality <= 0) return null;
    const lat = nmeaCoordToDecimal(parts[2] || '', parts[3] || '');
    const lon = nmeaCoordToDecimal(parts[4] || '', parts[5] || '');
    if (lat === null || lon === null || (lat === 0 && lon === 0)) return null;
    const sats = Number.parseInt(parts[7] || '', 10);
    const hdop = Number.parseFloat(parts[8] || '');
    const alt = Number.parseFloat(parts[9] || '');
    return {
      lat,
      lon,
      altitudeM: Number.isFinite(alt) ? alt : null,
      accuracyM: Number.isFinite(hdop) ? Number((hdop * 4).toFixed(1)) : null,
      satellites: Number.isFinite(sats) ? sats : null,
      source: 'biscuit-gps',
      label: 'Biscuit / Biscuit Pro Onboard GNSS (NMEA)',
      updatedAtIso: observedAtIso,
    };
  }

  // $GPRMC / $GNRMC
  if (sentence.endsWith('RMC') && parts.length >= 7) {
    if ((parts[2] || '').toUpperCase() !== 'A') return null;
    const lat = nmeaCoordToDecimal(parts[3] || '', parts[4] || '');
    const lon = nmeaCoordToDecimal(parts[5] || '', parts[6] || '');
    if (lat === null || lon === null || (lat === 0 && lon === 0)) return null;
    return {
      lat,
      lon,
      altitudeM: null,
      accuracyM: null,
      satellites: null,
      source: 'biscuit-gps',
      label: 'Biscuit / Biscuit Pro Onboard GNSS (RMC)',
      updatedAtIso: observedAtIso,
    };
  }

  return null;
}

function splitCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function normalizeMac(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/-/g, ':');
  return /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/.test(cleaned) ? cleaned : null;
}

function resolveVendorHint(label: string, mac: string, transport: 'WIFI' | 'BLE'): string {
  const cls = classifyRealSignalDevice({
    transport,
    nameOrSsid: label,
    mac,
  });
  return cls.vendorHint || 'Unknown Vendor';
}

/**
 * Parses real output/logs streamed over USB-C Serial or saved to MicroSD by Biscuit & Biscuit Pro boards:
 * - WiGLE v1.4 CSV rows (`MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,Lat,Lon,Alt,Accuracy,Type`)
 * - NMEA 0183 GPS sentences (`$GPGGA`, `$GNGGA`, `$GPRMC`, `$GNRMC`)
 * - Biscuit Pro JSON lines (`{"bssid":...,"ssid":...,"rssi":...,"lat":...,"lon":...}`)
 * - Pipe-delimited serial telemetry (`WD|WIFI|MAC|SSID|AUTH|CH|RSSI|LAT|LON|ALT|ACC`)
 */
export function parseBiscuitTelemetryStream(
  rawText: string,
  observedAtIso: string = new Date().toISOString()
): BiscuitTelemetryParseResult {
  const lines = rawText.split(/\r?\n/);
  const entries: WardriveEntry[] = [];
  const statusLines: string[] = [];
  let latestGps: FusedGpsFix | null = null;
  let modelDetected: BiscuitHardwareModel | null = null;
  let seq = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/biscuit\s*pro/i.test(line)) {
      modelDetected = 'biscuit-pro';
    } else if (/biscuit/i.test(line) && !modelDetected) {
      modelDetected = 'biscuit';
    }

    // 1. NMEA GPS line
    if (line.startsWith('$')) {
      const gps = parseNmeaGpsSentence(line, observedAtIso);
      if (gps) latestGps = gps;
      continue;
    }

    // 2. Skip WiGLE header rows
    if (/^WigleWifi-/i.test(line) || /^MAC,SSID,AuthMode/i.test(line)) {
      statusLines.push(line);
      continue;
    }

    // 3. JSON line telemetry
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        const obj = JSON.parse(line) as Record<string, unknown>;
        const lat = Number(obj.lat ?? obj.latitude);
        const lon = Number(obj.lon ?? obj.longitude);
        const alt = Number(obj.alt ?? obj.altitude ?? 0);
        const acc = Number(obj.accuracy ?? obj.hdop ?? 8);
        const sats = Number(obj.sats ?? obj.satellites);
        if (Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0)) {
          latestGps = {
            lat,
            lon,
            altitudeM: Number.isFinite(alt) ? alt : null,
            accuracyM: Number.isFinite(acc) ? acc : null,
            satellites: Number.isFinite(sats) ? sats : null,
            source: 'biscuit-gps',
            label:
              modelDetected === 'biscuit-pro'
                ? 'Biscuit Pro Dual-GNSS'
                : 'Biscuit / Biscuit Pro Onboard GNSS',
            updatedAtIso: observedAtIso,
          };
        }

        const mac = normalizeMac(String(obj.mac ?? obj.bssid ?? obj.identifier ?? ''));
        if (mac) {
          const rssi = Number(obj.rssi ?? obj.rssiDbm ?? -75);
          const channel = String(obj.channel ?? obj.ch ?? '1');
          const label = String(obj.ssid ?? obj.name ?? obj.label ?? '<Hidden>');
          const transportRaw = String(obj.type ?? obj.transport ?? 'WIFI').toUpperCase();
          const type: WardriveEntry['type'] = transportRaw === 'BLE' || transportRaw === 'BT' ? 'BLE' : 'WIFI';
          const authMode = String(obj.auth ?? obj.authMode ?? obj.security ?? '[WPA2-PSK-CCMP][ESS]');
          const entryLat = Number.isFinite(lat) ? lat : latestGps?.lat;
          const entryLon = Number.isFinite(lon) ? lon : latestGps?.lon;
          if (entryLat !== undefined && entryLon !== undefined) {
            seq += 1;
            const modelPrefix = modelDetected === 'biscuit-pro' ? 'Biscuit Pro' : 'Biscuit';
            entries.push({
              id: `biscuit-${seq}-${mac.replace(/:/g, '').toLowerCase()}`,
              mac,
              ssid: label,
              authMode,
              firstSeenIso: String(obj.firstSeenIso ?? observedAtIso),
              channel,
              rssiDbm: Number.isFinite(rssi) ? rssi : -75,
              lat: entryLat,
              lon: entryLon,
              altitudeM: Number.isFinite(alt) ? alt : latestGps?.altitudeM ?? 0,
              accuracyM: Number.isFinite(acc) ? acc : latestGps?.accuracyM ?? 8,
              type,
              vendor: `${resolveVendorHint(label, mac, type)} (${modelPrefix})`,
              sightings: 1,
            });
          }
        } else if (typeof obj.status === 'string' || typeof obj.msg === 'string') {
          statusLines.push(String(obj.status ?? obj.msg));
        }
        continue;
      } catch {
        // fall through to pipe/CSV parser
      }
    }

    // 4. Pipe-delimited Biscuit Serial telemetry: WD|WIFI|AA:BB:CC:11:22:33|SSID|[WPA2]|6|-58|37.77|-122.41|12|5
    if (line.startsWith('WD|') || line.startsWith('BISCUIT|')) {
      const p = line.split('|');
      const kind = (p[1] || 'WIFI').toUpperCase();
      if (kind === 'GPS' && p.length >= 4) {
        const lat = Number.parseFloat(p[2]);
        const lon = Number.parseFloat(p[3]);
        const alt = Number.parseFloat(p[4] ?? '');
        const sats = Number.parseInt(p[5] ?? '', 10);
        if (Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0)) {
          latestGps = {
            lat,
            lon,
            altitudeM: Number.isFinite(alt) ? alt : null,
            accuracyM: 6,
            satellites: Number.isFinite(sats) ? sats : null,
            source: 'biscuit-gps',
            label: 'Biscuit / Biscuit Pro Onboard GNSS',
            updatedAtIso: observedAtIso,
          };
        }
        continue;
      }
      if (p.length >= 9) {
        const mac = normalizeMac(p[2] || '');
        const lat = Number.parseFloat(p[7] || '');
        const lon = Number.parseFloat(p[8] || '');
        if (mac && Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0)) {
          seq += 1;
          const ssid = p[3] || '<Hidden>';
          const entryType: WardriveEntry['type'] = kind === 'BLE' || kind === 'BT' ? 'BLE' : 'WIFI';
          const modelPrefix = modelDetected === 'biscuit-pro' ? 'Biscuit Pro' : 'Biscuit';
          entries.push({
            id: `biscuit-${seq}-${mac.replace(/:/g, '').toLowerCase()}`,
            mac,
            ssid,
            authMode: p[4] || '[ESS]',
            firstSeenIso: observedAtIso,
            channel: p[5] || '1',
            rssiDbm: Number.parseInt(p[6] || '-75', 10) || -75,
            lat,
            lon,
            altitudeM: Number.parseFloat(p[9] || '0') || 0,
            accuracyM: Number.parseFloat(p[10] || '8') || 8,
            type: entryType,
            vendor: `${resolveVendorHint(ssid, mac, entryType)} (${modelPrefix})`,
            sightings: 1,
          });
          latestGps = latestGps ?? {
            lat,
            lon,
            altitudeM: Number.parseFloat(p[9] || '0') || null,
            accuracyM: Number.parseFloat(p[10] || '8') || null,
            satellites: null,
            source: 'biscuit-gps',
            label: 'Biscuit / Biscuit Pro Onboard GNSS',
            updatedAtIso: observedAtIso,
          };
        }
        continue;
      }
    }

    // 5. Standard WiGLE v1.4 CSV row
    const cols = splitCsvRow(line);
    if (cols.length >= 8) {
      const mac = normalizeMac(cols[0] || '');
      const lat = Number.parseFloat(cols[6] || '');
      const lon = Number.parseFloat(cols[7] || '');
      if (mac && Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0)) {
        seq += 1;
        const ssid = cols[1] || '<Hidden>';
        const typeRaw = (cols[10] || 'WIFI').trim().toUpperCase();
        const type: WardriveEntry['type'] = typeRaw === 'BLE' || typeRaw === 'BT' ? 'BLE' : 'WIFI';
        const parsedTime = cols[3] && !Number.isNaN(Date.parse(cols[3])) ? new Date(cols[3]).toISOString() : observedAtIso;
        const modelPrefix = modelDetected === 'biscuit-pro' ? 'Biscuit Pro' : 'Biscuit SD';
        entries.push({
          id: `biscuit-${seq}-${mac.replace(/:/g, '').toLowerCase()}`,
          mac,
          ssid,
          authMode: cols[2] || '[ESS]',
          firstSeenIso: parsedTime,
          channel: cols[4] || '1',
          rssiDbm: Number.parseInt(cols[5] || '-75', 10) || -75,
          lat,
          lon,
          altitudeM: Number.parseFloat(cols[8] || '0') || 0,
          accuracyM: Number.parseFloat(cols[9] || '8') || 8,
          type,
          vendor: `${resolveVendorHint(ssid, mac, type)} (${modelPrefix})`,
          sightings: 1,
        });
        latestGps = latestGps ?? {
          lat,
          lon,
          altitudeM: Number.parseFloat(cols[8] || '0') || null,
          accuracyM: Number.parseFloat(cols[9] || '8') || null,
          satellites: null,
          source: 'biscuit-gps',
          label: 'Biscuit / Biscuit Pro Onboard GNSS',
          updatedAtIso: parsedTime,
        };
        continue;
      }
    }

    statusLines.push(line);
  }

  return { entries, gpsFix: latestGps, statusLines, modelDetected };
}

export function biscuitEntriesToFusedDetections(
  entries: readonly WardriveEntry[],
  model: BiscuitHardwareModel = 'biscuit-pro'
): FusedRfDetection[] {
  const adapterLabel = model === 'biscuit-pro' ? 'Biscuit Pro Wardriver' : 'Biscuit Wardriver';
  return entries.map((entry, idx) => {
    const transport: 'WIFI' | 'BLE' = entry.type === 'WIFI' ? 'WIFI' : 'BLE';
    const cls = classifyRealSignalDevice({
      transport,
      nameOrSsid: entry.ssid,
      mac: entry.mac,
    });
    return {
      id: `biscuit-fused-${idx}-${entry.mac.replace(/:/g, '').toLowerCase()}`,
      transport,
      category: cls.category,
      label: entry.ssid || '<Hidden>',
      identifier: entry.mac,
      vendor: cls.vendorHint,
      band: transport === 'BLE' ? 'BLE 2.4 GHz' : 'Wi-Fi 2.4/5 GHz',
      channelOrUuid: `CH ${entry.channel}`,
      securityOrClass: entry.authMode || cls.matchedSignature || entry.type,
      rssiDbm: entry.rssiDbm,
      matchedSignature: cls.matchedSignature,
      source: 'biscuit-wardriver',
      observedAtIso: entry.firstSeenIso,
      primarySource: 'biscuit-wardriver',
      sources: ['biscuit-wardriver'],
      sourceReadings: [
        {
          source: 'biscuit-wardriver',
          adapterName: adapterLabel,
          rssiDbm: entry.rssiDbm,
          observedAtIso: entry.firstSeenIso,
        },
      ],
      geoFix: {
        lat: entry.lat,
        lon: entry.lon,
        altitudeM: entry.altitudeM,
        accuracyM: entry.accuracyM,
        gpsSource: 'biscuit-gps',
      },
    };
  });
}
