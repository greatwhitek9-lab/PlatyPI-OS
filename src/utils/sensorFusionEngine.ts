import {
  classifyRealSignalDevice,
  type LiveRfDetection,
  type RealSignalCategory,
} from './liveSignalEngine.ts';
import type {
  HeltecBleFrame,
  HeltecFirmwareProfileId,
  HeltecGpsFix,
} from './heltecT114Logic.ts';
import type { ContinuousWifiRecord } from './continuousWifiLogic.ts';

export type SensorSourceId =
  | 'host-internal-wifi'
  | 'host-internal-ble'
  | 'usb-wifi-adapter'
  | 'usb-ble-dongle'
  | 'ubertooth-one'
  | 'biscuit-wardriver'
  | 'heltec-t114-platypus'
  | 'heltec-t114-naughty-companion'
  | 'imported-capture';

export type GpsSourceId =
  | 'phone-internal-gps'
  | 'heltec-t114-gps'
  | 'biscuit-gps'
  | 'manual'
  | 'none';

export interface FusedGpsFix {
  lat: number;
  lon: number;
  altitudeM: number | null;
  accuracyM: number | null;
  satellites: number | null;
  source: GpsSourceId;
  label: string;
  updatedAtIso: string;
}

export interface AdapterReading {
  source: SensorSourceId;
  adapterName: string;
  rssiDbm: number;
  observedAtIso: string;
}

export interface FusedRfDetection extends LiveRfDetection {
  primarySource: SensorSourceId;
  sources: SensorSourceId[];
  sourceReadings: AdapterReading[];
  geoFix: {
    lat: number;
    lon: number;
    altitudeM: number | null;
    accuracyM: number | null;
    gpsSource: GpsSourceId;
  } | null;
}

export interface DetectedOsAdapter {
  id: string;
  name: string;
  kind:
    | 'wifi-internal'
    | 'wifi-usb'
    | 'ble-internal'
    | 'ble-usb'
    | 'ubertooth-one'
    | 'biscuit-wardriver'
    | 'heltec-t114'
    | 'gps';
  transport: 'WIFI' | 'BLE' | 'GPS' | 'SERIAL-BLE';
  interfaceOrPort: string;
  firmwareHint?: string;
  active: boolean;
}

export type FusionSourceFilter =
  | 'all'
  | 'phone-internal'
  | 'usb-adapters'
  | 'heltec-t114'
  | 'multi-source';

export const SENSOR_SOURCE_LABELS: Record<SensorSourceId, string> = {
  'host-internal-wifi': 'Phone / Host Wi-Fi',
  'host-internal-ble': 'Phone / Host BLE',
  'usb-wifi-adapter': 'External USB Wi-Fi',
  'usb-ble-dongle': 'External USB BLE Dongle',
  'ubertooth-one': 'Ubertooth One (1D50:6002)',
  'biscuit-wardriver': 'Biscuit / Biscuit Pro Wardriver',
  'heltec-t114-platypus': 'Heltec T114 v2 (Platypus)',
  'heltec-t114-naughty-companion': 'Heltec T114 v2 (NaughtyPlatypusCompanion)',
  'imported-capture': 'Imported Capture',
};

export function mapFirmwareProfileToSensorSource(
  profileId: HeltecFirmwareProfileId
): SensorSourceId {
  if (profileId === 'platypus-ble-adapter') {
    return 'heltec-t114-platypus';
  }
  if (
    profileId === 'naughty-platypus-companion' ||
    profileId === 'naughty-platypus-bridge'
  ) {
    return 'heltec-t114-naughty-companion';
  }
  return 'usb-ble-dongle';
}

export function heltecGpsToFusedGps(
  gps: HeltecGpsFix,
  firmwareProfileId: HeltecFirmwareProfileId
): FusedGpsFix {
  const fwLabel =
    firmwareProfileId === 'platypus-ble-adapter'
      ? 'Platypus'
      : firmwareProfileId === 'naughty-platypus-companion'
        ? 'NaughtyPlatypusCompanion'
        : 'Heltec T114 v2';
  return {
    lat: gps.lat,
    lon: gps.lon,
    altitudeM: gps.altitudeM,
    accuracyM: gps.accuracyM,
    satellites: gps.satellites,
    source: 'heltec-t114-gps',
    label: `Heltec T114 v2 L76K GNSS (${fwLabel})`,
    updatedAtIso: gps.timestampIso,
  };
}

/**
 * Selects the best real GPS fix across Phone/Host Internal GPS, Heltec T114 v2 L76K GNSS,
 * and manual coordinates. Prefers fresh hardware GNSS/GPS fixes (< 120s old) with highest accuracy.
 */
export function fuseGpsFixes(
  candidates: readonly (FusedGpsFix | null | undefined)[],
  nowMs: number = Date.now()
): FusedGpsFix | null {
  const valid = candidates.filter((c): c is FusedGpsFix => {
    if (!c) return false;
    return (
      Number.isFinite(c.lat) &&
      Number.isFinite(c.lon) &&
      Math.abs(c.lat) <= 90 &&
      Math.abs(c.lon) <= 180 &&
      !(c.lat === 0 && c.lon === 0)
    );
  });

  if (valid.length === 0) return null;

  const STALE_MS = 120_000;
  const scored = valid.map((fix) => {
    const ts = Date.parse(fix.updatedAtIso);
    const ageMs = Number.isFinite(ts) ? Math.max(0, nowMs - ts) : STALE_MS;
    const isFresh = ageMs <= STALE_MS;
    const basePriority =
      fix.source === 'heltec-t114-gps'
        ? 300
        : fix.source === 'biscuit-gps'
          ? 295
          : fix.source === 'phone-internal-gps'
            ? 290
            : fix.source === 'manual'
              ? 100
              : 10;
    const accuracyBonus =
      fix.accuracyM !== null && Number.isFinite(fix.accuracyM)
        ? Math.max(0, 40 - Math.min(40, fix.accuracyM))
        : 0;
    const satBonus =
      fix.satellites !== null && Number.isFinite(fix.satellites)
        ? Math.min(20, fix.satellites * 2)
        : 0;
    const freshnessScore = isFresh ? 200 : 0;
    const score = basePriority + freshnessScore + accuracyBonus + satBonus - Math.min(50, ageMs / 10_000);
    return { fix, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].fix;
}

export function heltecFrameToFusedDetection(
  frame: HeltecBleFrame,
  profileId: HeltecFirmwareProfileId,
  geoFix: FusedGpsFix | null = null
): FusedRfDetection {
  const source: SensorSourceId =
    frame.firmwareTag === 'platypus'
      ? 'heltec-t114-platypus'
      : frame.firmwareTag === 'naughty-platypus-companion'
        ? 'heltec-t114-naughty-companion'
        : mapFirmwareProfileToSensorSource(profileId);

  const classified = classifyRealSignalDevice({
    transport: 'BLE',
    nameOrSsid: frame.deviceName,
    mac: frame.mac,
    serviceUuid: frame.serviceUuid,
  });

  const adapterName = SENSOR_SOURCE_LABELS[source];
  const normalizedMac = frame.mac.trim().toUpperCase();

  return {
    id: `fused-ble-${normalizedMac.replace(/[^A-F0-9]/g, '').toLowerCase()}`,
    transport: 'BLE',
    category: classified.category,
    label: frame.deviceName || 'Unnamed BLE Beacon',
    identifier: normalizedMac,
    vendor: frame.companyHint || classified.vendorHint,
    band: `BLE 2.4 GHz (${frame.phy})`,
    channelOrUuid: `CH ${frame.channel} · ${frame.serviceUuid}`,
    securityOrClass: classified.matchedSignature || `${frame.pduType} · ${frame.phy}`,
    rssiDbm: frame.rssiDbm,
    matchedSignature: classified.matchedSignature,
    source: 'heltec-t114-serial',
    observedAtIso: frame.timestampIso,
    primarySource: source,
    sources: [source],
    sourceReadings: [
      {
        source,
        adapterName,
        rssiDbm: frame.rssiDbm,
        observedAtIso: frame.timestampIso,
      },
    ],
    geoFix: geoFix
      ? {
          lat: geoFix.lat,
          lon: geoFix.lon,
          altitudeM: geoFix.altitudeM,
          accuracyM: geoFix.accuracyM,
          gpsSource: geoFix.source,
        }
      : null,
  };
}

export function liveDetectionToFusedDetection(
  det: LiveRfDetection & {
    sensorSource?: SensorSourceId;
    adapterName?: string;
  },
  sourceOverride?: SensorSourceId,
  adapterNameOverride?: string,
  geoFix: FusedGpsFix | null = null
): FusedRfDetection {
  const inferredSource: SensorSourceId =
    sourceOverride ??
    det.sensorSource ??
    (det.source === 'heltec-t114-serial'
      ? 'heltec-t114-platypus'
      : det.source === 'web-bluetooth'
        ? 'host-internal-ble'
        : det.source === 'imported-capture'
          ? 'imported-capture'
          : det.transport === 'BLE'
            ? 'host-internal-ble'
            : 'host-internal-wifi');

  const adapterName = adapterNameOverride ?? det.adapterName ?? SENSOR_SOURCE_LABELS[inferredSource];
  const normalizedId = det.identifier.trim().toUpperCase();

  return {
    ...det,
    id: `fused-${det.transport.toLowerCase()}-${normalizedId.replace(/[^A-F0-9]/g, '').toLowerCase()}`,
    identifier: normalizedId,
    primarySource: inferredSource,
    sources: [inferredSource],
    sourceReadings: [
      {
        source: inferredSource,
        adapterName,
        rssiDbm: det.rssiDbm,
        observedAtIso: det.observedAtIso,
      },
    ],
    geoFix: geoFix
      ? {
          lat: geoFix.lat,
          lon: geoFix.lon,
          altitudeM: geoFix.altitudeM,
          accuracyM: geoFix.accuracyM,
          gpsSource: geoFix.source,
        }
      : null,
  };
}

export function continuousWifiRecordsToFusedDetections(
  records: readonly ContinuousWifiRecord[],
  geoFix: FusedGpsFix | null = null
): FusedRfDetection[] {
  return records.map((rec) => {
    const classified = classifyRealSignalDevice({
      transport: 'WIFI',
      nameOrSsid: rec.ssid,
      mac: rec.bssid,
    });
    const source: SensorSourceId = 'host-internal-wifi';
    const normalizedBssid = rec.bssid.trim().toUpperCase();
    return {
      id: `fused-wifi-${normalizedBssid.replace(/[^A-F0-9]/g, '').toLowerCase()}`,
      transport: 'WIFI',
      category: classified.category,
      label: rec.ssid || '<Hidden SSID>',
      identifier: normalizedBssid,
      vendor: rec.vendor || classified.vendorHint,
      band: rec.band,
      channelOrUuid: rec.channel,
      securityOrClass:
        rec.captiveStatus === 'likely-captive'
          ? 'Captive Portal (Open)'
          : rec.captiveStatus === 'open-unencrypted'
            ? 'Open Hotspot (Unencrypted)'
            : rec.security,
      rssiDbm: rec.rssiDbm,
      matchedSignature: classified.matchedSignature,
      source: 'os-wifi-scan',
      observedAtIso: rec.lastSeenIso,
      primarySource: source,
      sources: [source],
      sourceReadings: [
        {
          source,
          adapterName: SENSOR_SOURCE_LABELS[source],
          rssiDbm: rec.rssiDbm,
          observedAtIso: rec.lastSeenIso,
        },
      ],
      geoFix: geoFix
        ? {
            lat: geoFix.lat,
            lon: geoFix.lon,
            altitudeM: geoFix.altitudeM,
            accuracyM: geoFix.accuracyM,
            gpsSource: geoFix.source,
          }
        : null,
    };
  });
}

function isGenericLabel(label: string): boolean {
  const low = label.trim().toLowerCase();
  return (
    !low ||
    low.includes('unnamed') ||
    low.includes('hidden ssid') ||
    low === 'unknown' ||
    low === 'ble peripheral'
  );
}

function categoryPriority(cat: RealSignalCategory): number {
  switch (cat) {
    case 'drone':
      return 6;
    case 'flock-camera':
      return 5;
    case 'body-cam':
      return 4;
    case 'ip-camera':
      return 3;
    case 'ble-device':
      return 2;
    case 'wifi-ap':
      return 1;
  }
}

/**
 * Fuses observations across Phone/Host internal Wi-Fi & BLE, external USB Wi-Fi adapters,
 * external USB BLE dongles, and Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion).
 * Deduplicates by transport + normalized MAC/BSSID while preserving per-adapter RSSI readings,
 * strongest signal, richest label/signature, and best available GPS fix.
 */
export function fuseMultiSourceDetections(
  existing: readonly FusedRfDetection[],
  incoming: readonly FusedRfDetection[],
  activeGeoFix: FusedGpsFix | null = null,
  maxRecords: number = 300
): FusedRfDetection[] {
  const byKey = new Map<string, FusedRfDetection>();

  const ingestOne = (item: FusedRfDetection) => {
    const normMac = item.identifier.trim().toUpperCase();
    if (!normMac) return;
    const key = `${item.transport}:${normMac}`;
    const prev = byKey.get(key);

    const attachedGeo =
      item.geoFix ??
      (activeGeoFix
        ? {
            lat: activeGeoFix.lat,
            lon: activeGeoFix.lon,
            altitudeM: activeGeoFix.altitudeM,
            accuracyM: activeGeoFix.accuracyM,
            gpsSource: activeGeoFix.source,
          }
        : null);

    if (!prev) {
      byKey.set(key, {
        ...item,
        identifier: normMac,
        sources: Array.from(new Set(item.sources.length > 0 ? item.sources : [item.primarySource])),
        sourceReadings: [...item.sourceReadings],
        geoFix: attachedGeo,
      });
      return;
    }

    // Merge per-adapter readings (keeping latest reading per sensor source)
    const readingMap = new Map<SensorSourceId, AdapterReading>();
    for (const r of prev.sourceReadings) {
      readingMap.set(r.source, r);
    }
    for (const r of item.sourceReadings) {
      const prior = readingMap.get(r.source);
      if (!prior || r.observedAtIso >= prior.observedAtIso) {
        readingMap.set(r.source, r);
      }
    }
    const mergedReadings = Array.from(readingMap.values()).sort((a, b) => b.rssiDbm - a.rssiDbm);
    const mergedSources = Array.from(
      new Set<SensorSourceId>([...prev.sources, ...item.sources, item.primarySource])
    );

    const strongestReading = mergedReadings[0];
    const bestRssi = strongestReading ? strongestReading.rssiDbm : Math.max(prev.rssiDbm, item.rssiDbm);
    const primarySource = strongestReading ? strongestReading.source : item.primarySource;
    const latestIso = item.observedAtIso >= prev.observedAtIso ? item.observedAtIso : prev.observedAtIso;

    const bestLabel =
      !isGenericLabel(item.label) && (isGenericLabel(prev.label) || item.observedAtIso >= prev.observedAtIso)
        ? item.label
        : prev.label;
    const bestCategory =
      categoryPriority(item.category) >= categoryPriority(prev.category) ? item.category : prev.category;
    const bestSignature = item.matchedSignature || prev.matchedSignature;
    const bestVendor =
      item.vendor && item.vendor !== 'BLE Peripheral' && item.vendor !== 'Wi-Fi AP'
        ? item.vendor
        : prev.vendor;

    byKey.set(key, {
      ...prev,
      ...item,
      id: prev.id,
      identifier: normMac,
      label: bestLabel,
      category: bestCategory,
      vendor: bestVendor,
      matchedSignature: bestSignature,
      rssiDbm: bestRssi,
      observedAtIso: latestIso,
      primarySource,
      sources: mergedSources,
      sourceReadings: mergedReadings,
      geoFix: attachedGeo ?? prev.geoFix,
    });
  };

  for (const item of existing) ingestOne(item);
  for (const item of incoming) ingestOne(item);

  return Array.from(byKey.values())
    .sort((a, b) => {
      if (b.sources.length !== a.sources.length) return b.sources.length - a.sources.length;
      return b.rssiDbm - a.rssiDbm;
    })
    .slice(0, maxRecords);
}

export function filterFusedDetectionsBySource(
  detections: readonly FusedRfDetection[],
  filter: FusionSourceFilter
): FusedRfDetection[] {
  if (filter === 'all') return [...detections];
  if (filter === 'phone-internal') {
    return detections.filter(
      (d) => d.sources.includes('host-internal-wifi') || d.sources.includes('host-internal-ble')
    );
  }
  if (filter === 'usb-adapters') {
    return detections.filter(
      (d) =>
        d.sources.includes('usb-wifi-adapter') ||
        d.sources.includes('usb-ble-dongle') ||
        d.sources.includes('ubertooth-one') ||
        d.sources.includes('biscuit-wardriver')
    );
  }
  if (filter === 'heltec-t114') {
    return detections.filter(
      (d) =>
        d.sources.includes('heltec-t114-platypus') ||
        d.sources.includes('heltec-t114-naughty-companion')
    );
  }
  return detections.filter((d) => d.sources.length >= 2);
}

export interface FusionSummaryStats {
  totalUnique: number;
  phoneInternalCount: number;
  usbWifiCount: number;
  usbBleDongleCount: number;
  heltecT114Count: number;
  multiAdapterCorrelated: number;
  geoTaggedCount: number;
  activeAdapterCount: number;
}

export function summarizeFusionSources(
  detections: readonly FusedRfDetection[],
  adapters: readonly DetectedOsAdapter[] = []
): FusionSummaryStats {
  let phoneInternalCount = 0;
  let usbWifiCount = 0;
  let usbBleDongleCount = 0;
  let heltecT114Count = 0;
  let multiAdapterCorrelated = 0;
  let geoTaggedCount = 0;

  for (const d of detections) {
    if (d.sources.includes('host-internal-wifi') || d.sources.includes('host-internal-ble')) {
      phoneInternalCount += 1;
    }
    if (d.sources.includes('usb-wifi-adapter') || d.sources.includes('biscuit-wardriver')) usbWifiCount += 1;
    if (d.sources.includes('usb-ble-dongle') || d.sources.includes('ubertooth-one')) {
      usbBleDongleCount += 1;
    }
    if (
      d.sources.includes('heltec-t114-platypus') ||
      d.sources.includes('heltec-t114-naughty-companion')
    ) {
      heltecT114Count += 1;
    }
    if (d.sources.length >= 2) multiAdapterCorrelated += 1;
    if (d.geoFix) geoTaggedCount += 1;
  }

  return {
    totalUnique: detections.length,
    phoneInternalCount,
    usbWifiCount,
    usbBleDongleCount,
    heltecT114Count,
    multiAdapterCorrelated,
    geoTaggedCount,
    activeAdapterCount: adapters.filter((a) => a.active).length,
  };
}
