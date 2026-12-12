import type { ContinuousWifiRecord } from './continuousWifiLogic.ts';
import type { LiveRfDetection } from './liveSignalEngine.ts';
import { classifyRealSignalDevice } from './liveSignalEngine.ts';

export const USER_LOCATION_STORAGE_KEY = 'platypi_user_location_v1';

export interface UserSensorLocation {
  lat: number | null;
  lon: number | null;
  source: 'gps' | 'manual' | 'unset';
  label: string;
}

export interface CredentialValidationResult<T> {
  valid: boolean;
  errors: string[];
  sanitized: T;
}

export interface WardriveStatusResponse {
  ok: boolean;
  wigleConfigured: boolean;
  wigleApiName: string;
  wigleTokenHint: string;
  wigleSource: 'runtime' | 'env' | 'none';
  wardriftConfigured: boolean;
  wardriftName: string;
  wardriftUrlHost: string;
  wardriftKeyHint: string;
  wardriftSource: 'runtime' | 'env' | 'none';
}

export function maskSecretPreview(secret: string | undefined | null): string {
  const trimmed = String(secret ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-3)}`;
}

export function validateWigleCredentials(
  rawApiName: unknown,
  rawApiToken: unknown
): CredentialValidationResult<{ apiName: string; apiToken: string }> {
  const apiName = String(rawApiName ?? '').trim();
  const apiToken = String(rawApiToken ?? '').trim();
  const errors: string[] = [];

  if (!apiName) {
    errors.push('WiGLE API Name is required (for example, AID...).');
  } else if (apiName.length > 128) {
    errors.push('WiGLE API Name must be 128 characters or fewer.');
  } else if (/[\s:\r\n\0]/.test(apiName)) {
    errors.push('WiGLE API Name cannot contain spaces, colons, or control characters.');
  }

  if (!apiToken) {
    errors.push('WiGLE API Token is required.');
  } else if (apiToken.length > 256) {
    errors.push('WiGLE API Token must be 256 characters or fewer.');
  } else if (/[\r\n\0\s]/.test(apiToken)) {
    errors.push('WiGLE API Token cannot contain spaces or newline characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { apiName, apiToken },
  };
}

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.startsWith('::ffff:') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }

  // Reject bare single-label hostnames (e.g. "metadata", "redis")
  if (!host.includes('.')) return true;

  return false;
}

export function validateWardriftCredentials(
  rawName: unknown,
  rawApiUrl: unknown,
  rawApiKey: unknown
): CredentialValidationResult<{ name: string; apiUrl: string; apiKey: string; host: string }> {
  const name = String(rawName ?? '').trim().slice(0, 80);
  const apiUrl = String(rawApiUrl ?? '').trim();
  const apiKey = String(rawApiKey ?? '').trim();
  const errors: string[] = [];
  let host = '';

  if (name && /[\r\n\0]/.test(name)) {
    errors.push('Wardrift Name cannot contain newline or control characters.');
  }

  if (!apiUrl) {
    errors.push('Wardrift API Endpoint URL is required (https://...).');
  } else if (apiUrl.length > 512) {
    errors.push('Wardrift API URL is too long.');
  } else {
    try {
      const parsed = new URL(apiUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('Wardrift API URL must use HTTPS (https://).');
      } else if (parsed.username || parsed.password) {
        errors.push('Wardrift API URL must not embed credentials in the URL.');
      } else if (isPrivateOrLocalHostname(parsed.hostname)) {
        errors.push('Wardrift API URL must point to a public internet hostname, not a local or private IP.');
      } else {
        host = parsed.hostname;
      }
    } catch {
      errors.push('Wardrift API URL is not a valid URL.');
    }
  }

  if (!apiKey) {
    errors.push('Wardrift API Key is required.');
  } else if (apiKey.length > 256) {
    errors.push('Wardrift API Key must be 256 characters or fewer.');
  } else if (/[\r\n\0]/.test(apiKey)) {
    errors.push('Wardrift API Key cannot contain newline characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { name, apiUrl, apiKey, host },
  };
}

function sanitizeEnvValue(raw: string): string {
  return raw.replace(/[\r\n\0"]/g, '').trim();
}

export function buildPortableWardriveEnvSnippet(opts: {
  wigleApiName?: string;
  wigleApiToken?: string;
  wardriftName?: string;
  wardriftApiUrl?: string;
  wardriftApiKey?: string;
}): string {
  const lines = [
    '# PlatyPi Portable USB Wardrive API Configuration',
    '# Place this file at E:\\platypi_system\\.env on your flash drive (keep private; never commit to Git).',
    `WIGLE_API_NAME="${sanitizeEnvValue(opts.wigleApiName ?? '')}"`,
    `WIGLE_API_TOKEN="${sanitizeEnvValue(opts.wigleApiToken ?? '')}"`,
    `WARDRIFT_NAME="${sanitizeEnvValue(opts.wardriftName ?? '')}"`,
    `WARDRIFT_API_URL="${sanitizeEnvValue(opts.wardriftApiUrl ?? '')}"`,
    `WARDRIFT_API_KEY="${sanitizeEnvValue(opts.wardriftApiKey ?? '')}"`,
    '',
  ];
  return lines.join('\n');
}

export function normalizeUserLocation(
  lat: number | null,
  lon: number | null,
  source: 'gps' | 'manual' | 'unset',
  label?: string
): UserSensorLocation {
  if (
    lat === null ||
    lon === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return {
      lat: null,
      lon: null,
      source: 'unset',
      label: 'Local Sensor Origin',
    };
  }

  const roundedLat = Math.round(lat * 10000) / 10000;
  const roundedLon = Math.round(lon * 10000) / 10000;
  return {
    lat: roundedLat,
    lon: roundedLon,
    source: source === 'unset' ? 'manual' : source,
    label: label?.trim() || (source === 'gps' ? 'My Live GPS' : 'My Custom Location'),
  };
}

export function parseStoredUserLocation(raw: string | null): UserSensorLocation {
  if (!raw) {
    return { lat: null, lon: null, source: 'unset', label: 'Local Sensor Origin' };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UserSensorLocation>;
    return normalizeUserLocation(
      typeof parsed.lat === 'number' ? parsed.lat : null,
      typeof parsed.lon === 'number' ? parsed.lon : null,
      parsed.source === 'gps' || parsed.source === 'manual' ? parsed.source : 'unset',
      typeof parsed.label === 'string' ? parsed.label : undefined
    );
  } catch {
    return { lat: null, lon: null, source: 'unset', label: 'Local Sensor Origin' };
  }
}

export function formatUserLocationBadge(loc: UserSensorLocation): string {
  if (loc.lat === null || loc.lon === null) {
    return 'Around You · Local Sensor Origin';
  }
  const latHem = loc.lat >= 0 ? 'N' : 'S';
  const lonHem = loc.lon >= 0 ? 'E' : 'W';
  return `${loc.label} (${Math.abs(loc.lat).toFixed(3)}°${latHem}, ${Math.abs(loc.lon).toFixed(3)}°${lonHem})`;
}

/**
 * Maps collected continuous passive Wi-Fi records into LiveRfDetection items so they plot
 * directly around the user's sensor origin on the 3D Local RF Radar.
 */
export function continuousRecordsToLiveDetections(
  records: ContinuousWifiRecord[]
): LiveRfDetection[] {
  return records.map((rec) => {
    const classified = classifyRealSignalDevice({
      transport: 'WIFI',
      nameOrSsid: rec.ssid,
      mac: rec.bssid,
    });
    const securityLabel =
      rec.captiveStatus === 'likely-captive'
        ? `${rec.security} · Captive Portal`
        : rec.captiveStatus === 'open-unencrypted'
          ? `${rec.security} · Open`
          : rec.security;

    return {
      id: `live-wifi-${rec.bssid.replace(/:/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: classified.category,
      label: rec.ssid,
      identifier: rec.bssid.toUpperCase(),
      vendor: classified.vendorHint,
      band: rec.band,
      channelOrUuid: rec.channel,
      securityOrClass: securityLabel,
      rssiDbm: rec.rssiDbm,
      matchedSignature:
        classified.matchedSignature ??
        (rec.captiveStatus === 'likely-captive'
          ? rec.captiveReason || 'Captive portal pattern'
          : null),
      source: 'os-wifi-scan',
      observedAtIso: rec.lastSeenIso,
    };
  });
}

export interface LocalWirelessReport {
  generatedAtIso: string;
  locationLabel: string;
  totalSignals: number;
  wifiCount: number;
  bleCount: number;
  openOrCaptiveCount: number;
  camerasAndDronesCount: number;
  strongestSignal: { label: string; identifier: string; rssiDbm: number; band: string } | null;
  bandBreakdown: Record<string, number>;
  textSummary: string;
}

export function buildLocalWirelessReport(
  detections: LiveRfDetection[],
  userLocation: UserSensorLocation,
  sweepCount: number,
  nowIso: string = new Date().toISOString()
): LocalWirelessReport {
  const locationLabel = formatUserLocationBadge(userLocation);
  let wifiCount = 0;
  let bleCount = 0;
  let openOrCaptiveCount = 0;
  let camerasAndDronesCount = 0;
  const bandBreakdown: Record<string, number> = {};
  let strongest: LiveRfDetection | null = null;

  for (const d of detections) {
    if (d.transport === 'WIFI') wifiCount += 1;
    else bleCount += 1;

    if (/open|captive|none/i.test(d.securityOrClass)) {
      openOrCaptiveCount += 1;
    }

    if (
      d.category === 'flock-camera' ||
      d.category === 'body-cam' ||
      d.category === 'ip-camera' ||
      d.category === 'drone'
    ) {
      camerasAndDronesCount += 1;
    }

    const bandKey = d.band || 'Unknown';
    bandBreakdown[bandKey] = (bandBreakdown[bandKey] ?? 0) + 1;

    if (!strongest || d.rssiDbm > strongest.rssiDbm) {
      strongest = d;
    }
  }

  const lines = [
    `PlatyPi Live Local Wireless Signal Report`,
    `Timestamp: ${nowIso}`,
    `Sensor Position: ${locationLabel}`,
    `Continuous Sweeps Completed: ${sweepCount}`,
    `Total Signals Plotted Around User: ${detections.length} (Wi-Fi: ${wifiCount}, BLE: ${bleCount})`,
    `Open / Captive Hotspots: ${openOrCaptiveCount}`,
    `Cameras / Remote ID Drones Flagged: ${camerasAndDronesCount}`,
    strongest
      ? `Strongest Signal: ${strongest.label} (${strongest.identifier}) @ ${strongest.rssiDbm} dBm [${strongest.band}]`
      : 'Strongest Signal: None detected yet (connect local Wi-Fi/BLE adapter)',
    '',
    'Detected Signals:',
    ...(detections.length > 0
      ? detections.map(
          (d, idx) =>
            `${idx + 1}. [${d.transport}] ${d.label} | ${d.identifier} | ${d.band} ${d.channelOrUuid} | ${d.rssiDbm} dBm | ${d.securityOrClass}`
        )
      : ['(0 live wireless signals observed yet in this host environment)']),
  ];

  return {
    generatedAtIso: nowIso,
    locationLabel,
    totalSignals: detections.length,
    wifiCount,
    bleCount,
    openOrCaptiveCount,
    camerasAndDronesCount,
    strongestSignal: strongest
      ? {
          label: strongest.label,
          identifier: strongest.identifier,
          rssiDbm: strongest.rssiDbm,
          band: strongest.band,
        }
      : null,
    bandBreakdown,
    textSummary: lines.join('\n'),
  };
}
