import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  CloudUpload,
  Compass,
  Crosshair,
  Download,
  FileUp,
  KeyRound,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  Usb,
  Wifi,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildBssidInventoryCsv,
  buildChannelOccupancyBuckets,
  buildSurveyGeoJson,
  classifyBeaconSecurity,
  classifySignalTier,
  computeCoverageStats,
  computeRouteDistanceKm,
  computeSurveyBounds,
  createDefaultSurveyNodes,
  inferBandFromChannel,
  importSurveyLogText,
  parseBleAdvertisementLine,
  parseMgmtFrameLine,
  projectGeoPoint,
  RF_SURVEY_NODE_CATALOG,
  type ActiveSurveyNode,
  type BleAdRecord,
  type MgmtFrameLogEntry,
  type MgmtFrameSubtype,
  type RfBandBucket,
  type SurveyNodeCatalogSpec,
  type SurveyWaypoint,
} from '../utils/mobileRfSurveyEngine';
import {
  buildWardriftPayload,
  buildWigleCsv,
  dedupeWardriveEntries,
  type WardriveEntry,
} from '../utils/spectrumWardriveLogic';
import {
  formatUserLocationBadge,
  type UserSensorLocation,
  type WardriveStatusResponse,
} from '../utils/wardriveCredentialsLogic';
import { downloadTextFile } from '../utils/browserDownload';
import type { RfContact } from '../utils/radarSkymapLogic';

const NODES_STORAGE_KEY = 'platypi_rf_survey_nodes_v1';
const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const NUS_TX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

type LowerWorkbenchTab = 'inventory' | 'mgmt' | 'ble' | 'nodes' | 'upload';

interface MobileRfSurveyLabProps {
  areaRfContacts: RfContact[];
  userLocation?: UserSensorLocation;
  onOpenApiKeysPage?: () => void;
  onEarnSurveyXp?: (rewardKey: string, amount: number, reason: string) => void;
}

interface SerialPortLike {
  open?: (opts: { baudRate: number }) => Promise<void>;
  close?: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
}

function loadStoredNodes(): ActiveSurveyNode[] {
  try {
    const raw = window.localStorage.getItem(NODES_STORAGE_KEY);
    if (!raw) return createDefaultSurveyNodes();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item) => ({
        ...item,
        connected: false,
      })) as ActiveSurveyNode[];
    }
  } catch {
    // Ignore storage read errors
  }
  return createDefaultSurveyNodes();
}

function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const MobileRfSurveyLab: React.FC<MobileRfSurveyLabProps> = ({
  areaRfContacts,
  userLocation,
  onOpenApiKeysPage,
  onEarnSurveyXp,
}) => {
  const [isSurveying, setIsSurveying] = useState(false);
  const [nightDrive, setNightDrive] = useState(false);
  const [fullScreenHud, setFullScreenHud] = useState(false);
  const [activeTab, setActiveTab] = useState<LowerWorkbenchTab>('inventory');
  const [spectrumBand, setSpectrumBand] = useState<RfBandBucket>('2.4ghz');

  // Geospatial map state
  const [mapZoom, setMapZoom] = useState(1);
  const [mapPan, setMapPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [followGps, setFollowGps] = useState(true);
  const [showWifiLayer, setShowWifiLayer] = useState(true);
  const [showBleLayer, setShowBleLayer] = useState(true);
  const [showHeatLayer, setShowHeatLayer] = useState(true);
  const [showPathLayer, setShowPathLayer] = useState(true);
  const [showNodesLayer, setShowNodesLayer] = useState(true);
  const [selectedMapEntity, setSelectedMapEntity] = useState<
    | { kind: 'entry'; data: WardriveEntry }
    | { kind: 'waypoint'; data: SurveyWaypoint }
    | { kind: 'node'; data: ActiveSurveyNode }
    | null
  >(null);

  // Live telemetry state (strictly zero-emulation: starts empty until real scans/imports arrive)
  const [entries, setEntries] = useState<WardriveEntry[]>([]);
  const [mgmtFrames, setMgmtFrames] = useState<MgmtFrameLogEntry[]>([]);
  const [bleAds, setBleAds] = useState<BleAdRecord[]>([]);
  const [waypoints, setWaypoints] = useState<SurveyWaypoint[]>([]);
  const [nodes, setNodes] = useState<ActiveSurveyNode[]>(loadStoredNodes);
  const [gpsFix, setGpsFix] = useState<{
    lat: number | null;
    lon: number | null;
    altitudeM: number | null;
    accuracyM: number | null;
    speedKmh: number;
    headingDeg: number | null;
    sourceLabel: string;
  }>({
    lat: userLocation?.lat ?? null,
    lon: userLocation?.lon ?? null,
    altitudeM: null,
    accuracyM: null,
    speedKmh: 0,
    headingDeg: null,
    sourceLabel: userLocation?.lat !== null && userLocation?.lat !== undefined ? formatUserLocationBadge(userLocation) : 'No GPS Fix',
  });

  // Filters & inputs
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryBandFilter, setInventoryBandFilter] = useState<'all' | '2.4ghz' | '5ghz' | '6ghz' | 'ble'>('all');
  const [inventorySecFilter, setInventorySecFilter] = useState<'all' | 'open' | 'wpa2' | 'wpa3' | 'legacy'>('all');
  const [mgmtFilter, setMgmtFilter] = useState<'ALL' | MgmtFrameSubtype>('ALL');
  const [rawImportText, setRawImportText] = useState('');
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [nodeFilterQuery, setNodeFilterQuery] = useState('');
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'info' | 'ok' | 'warn';
    text: string;
  }>({
    tone: 'info',
    text: 'Ready for passive site survey. Start Survey to stream live GPS + Wi-Fi/BLE, connect a Naughty Platypus / wardriving node, or import a WiGLE/serial log.',
  });
  const [isScanningNow, setIsScanningNow] = useState(false);
  const [apiStatus, setApiStatus] = useState<Partial<WardriveStatusResponse>>({
    wigleConfigured: false,
    wardriftConfigured: false,
  });
  const [uploadingProvider, setUploadingProvider] = useState<'wigle' | 'wardrift' | null>(null);
  const [hoveredChannel, setHoveredChannel] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const sweepTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const serialHandlesRef = useRef<Map<string, { port: SerialPortLike; reader?: ReadableStreamDefaultReader<Uint8Array> }>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Persist user-configured survey node fleet locally
  useEffect(() => {
    try {
      const sanitized = nodes.map((n) => ({ ...n, connected: false }));
      window.localStorage.setItem(NODES_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage write errors
    }
  }, [nodes]);

  // Keep origin synced when userLocation arrives from RadarSkymapLab before GPS lock
  useEffect(() => {
    if (
      gpsFix.lat === null &&
      userLocation?.lat !== null &&
      userLocation?.lat !== undefined &&
      userLocation?.lon !== null &&
      userLocation?.lon !== undefined
    ) {
      setGpsFix((prev) => ({
        ...prev,
        lat: userLocation.lat,
        lon: userLocation.lon,
        sourceLabel: formatUserLocationBadge(userLocation),
      }));
    }
  }, [gpsFix.lat, userLocation]);

  // Fetch WiGLE / Wardrift API configuration status from real server proxy
  useEffect(() => {
    let active = true;
    fetch('/api/wardrive/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setApiStatus(data);
      })
      .catch(() => {
        // Offline / unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  // Ingest any real live detections passed down from RadarSkymapLab
  useEffect(() => {
    if (areaRfContacts.length === 0) return;
    const lat = gpsFix.lat ?? userLocation?.lat ?? null;
    const lon = gpsFix.lon ?? userLocation?.lon ?? null;
    if (lat === null || lon === null) return;
    const ts = new Date().toISOString();

    setEntries((prev) => {
      let next = prev;
      for (const c of areaRfContacts) {
        const incoming: WardriveEntry = {
          id: `rfs-${c.id}`,
          mac: c.identifier.split(' ')[0].toUpperCase(),
          ssid: c.label || '<Hidden>',
          authMode: c.kind === 'wifi-ap' ? `[${c.securityOrClass}][ESS]` : `[BLE][${c.securityOrClass}]`,
          firstSeenIso: ts,
          channel: c.channelOrUuid,
          rssiDbm: c.rssiDbm,
          lat,
          lon,
          altitudeM: gpsFix.altitudeM ?? 0,
          accuracyM: gpsFix.accuracyM ?? 8,
          type: c.kind === 'wifi-ap' ? 'WIFI' : 'BLE',
          vendor: c.vendor,
          sightings: 1,
        };
        next = dedupeWardriveEntries(next, incoming);
      }
      return next;
    });
  }, [areaRfContacts, gpsFix.accuracyM, gpsFix.altitudeM, gpsFix.lat, gpsFix.lon, userLocation?.lat, userLocation?.lon]);

  // Clean up serial readers & timers on unmount
  useEffect(() => {
    const handles = serialHandlesRef.current;
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (sweepTimerRef.current !== null) {
        window.clearInterval(sweepTimerRef.current);
      }
      handles.forEach((h) => {
        h.reader?.cancel().catch(() => {});
        h.port.close?.().catch(() => {});
      });
      handles.clear();
    };
  }, []);

  const ingestIncomingStreamLine = useCallback(
    (line: string, nodeInstanceId: string, nodeLabel: string) => {
      const geo = { lat: gpsFix.lat, lon: gpsFix.lon };
      const ble = parseBleAdvertisementLine(line, nodeLabel, geo);
      if (ble) {
        setBleAds((prev) => {
          const idx = prev.findIndex((item) => item.mac === ble.mac && item.channel === ble.channel);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = {
              ...copy[idx],
              rssiDbm: Math.max(copy[idx].rssiDbm, ble.rssiDbm),
              timestampIso: ble.timestampIso,
              sightings: copy[idx].sightings + 1,
              lat: ble.lat ?? copy[idx].lat,
              lon: ble.lon ?? copy[idx].lon,
            };
            return copy;
          }
          return [ble, ...prev].slice(0, 400);
        });
        if (ble.lat !== null && ble.lon !== null) {
          setEntries((prev) =>
            dedupeWardriveEntries(prev, {
              id: `node-ble-${ble.mac}`,
              mac: ble.mac,
              ssid: ble.name,
              authMode: `[BLE][${ble.classification}]`,
              firstSeenIso: ble.timestampIso,
              channel: `ADV ${ble.channel}`,
              rssiDbm: ble.rssiDbm,
              lat: ble.lat!,
              lon: ble.lon!,
              altitudeM: gpsFix.altitudeM ?? 0,
              accuracyM: gpsFix.accuracyM ?? 8,
              type: 'BLE',
              vendor: ble.vendor,
              sightings: 1,
            })
          );
        }
        setNodes((prev) =>
          prev.map((n) =>
            n.instanceId === nodeInstanceId
              ? { ...n, framesLogged: n.framesLogged + 1, lastSeenIso: new Date().toISOString() }
              : n
          )
        );
        return true;
      }

      const mgmt = parseMgmtFrameLine(line, nodeLabel, geo);
      if (mgmt) {
        setMgmtFrames((prev) => [mgmt, ...prev].slice(0, 500));
        setNodes((prev) =>
          prev.map((n) =>
            n.instanceId === nodeInstanceId
              ? { ...n, framesLogged: n.framesLogged + 1, lastSeenIso: new Date().toISOString() }
              : n
          )
        );
        return true;
      }

      return false;
    },
    [gpsFix.accuracyM, gpsFix.altitudeM, gpsFix.lat, gpsFix.lon]
  );

  const runLiveSweep = useCallback(async () => {
    setIsScanningNow(true);
    try {
      const [wifiRes, bleRes] = await Promise.all([
        fetch('/api/live/wifi-scan?bands=2.4ghz%2C5ghz%2C6ghz').catch(() => null),
        fetch('/api/live/ble-scan').catch(() => null),
      ]);
      const wifiData = wifiRes?.ok ? await wifiRes.json().catch(() => null) : null;
      const bleData = bleRes?.ok ? await bleRes.json().catch(() => null) : null;
      const detections: Array<Record<string, unknown>> = [
        ...(Array.isArray(wifiData?.detections) ? wifiData.detections : []),
        ...(Array.isArray(bleData?.detections) ? bleData.detections : []),
      ];

      if (detections.length > 0) {
        const ts = new Date().toISOString();
        const fallbackLat = gpsFix.lat ?? userLocation?.lat ?? null;
        const fallbackLon = gpsFix.lon ?? userLocation?.lon ?? null;
        const newMgmt: MgmtFrameLogEntry[] = [];
        const newBle: BleAdRecord[] = [];
        const newEntries: WardriveEntry[] = [];

        for (const d of detections) {
          const mac = String(d.mac || d.bssid || d.identifier || '').toUpperCase();
          if (!mac) continue;
          const kindRaw = String(d.kind || d.type || 'wifi-ap').toLowerCase();
          const isBle = kindRaw.includes('ble') || kindRaw.includes('bt');
          const rssi = Number(d.rssiDbm ?? d.rssi ?? -75);
          const chRaw = String(d.channel || (isBle ? 'ADV 37' : 'CH 6'));
          const chNum = Number(chRaw.match(/\d+/)?.[0] ?? (isBle ? 37 : 6));
          const ssid = String(d.ssid || d.label || d.name || (isBle ? 'Unnamed BLE' : '<Hidden>'));
          const auth = String(d.security || d.authMode || d.securityOrClass || (isBle ? 'BLE' : 'WPA2-PSK'));

          if (fallbackLat !== null && fallbackLon !== null) {
            newEntries.push({
              id: `live-${isBle ? 'ble' : 'wifi'}-${mac}`,
              mac,
              ssid,
              authMode: isBle ? `[BLE][${auth}]` : `[${auth}][ESS]`,
              firstSeenIso: ts,
              channel: chRaw,
              rssiDbm: rssi,
              lat: fallbackLat,
              lon: fallbackLon,
              altitudeM: gpsFix.altitudeM ?? 0,
              accuracyM: gpsFix.accuracyM ?? 8,
              type: isBle ? 'BLE' : 'WIFI',
              vendor: String(d.vendor || 'Live Radio'),
              sightings: 1,
            });
          }

          if (isBle) {
            newBle.push({
              id: `live-ble-${mac}-${Date.now()}`,
              timestampIso: ts,
              mac,
              name: ssid,
              channel: chNum === 38 ? 38 : chNum === 39 ? 39 : 37,
              phy: '1M',
              rssiDbm: rssi,
              companyIdHex: '',
              vendor: String(d.vendor || 'Host BLE'),
              serviceUuids: [],
              classification: auth,
              rawHex: '',
              nodeLabel: 'Host BLE Radio',
              lat: fallbackLat,
              lon: fallbackLon,
              sightings: 1,
            });
          } else {
            newMgmt.push({
              id: `live-mgmt-${mac}-${Date.now()}`,
              timestampIso: ts,
              subtype: 'BEACON',
              bssid: mac,
              sourceMac: mac,
              ssid,
              channel: chNum,
              band: inferBandFromChannel(chNum, `${chRaw} ${auth}`),
              rssiDbm: rssi,
              authSummary: classifyBeaconSecurity(auth).label,
              beaconIntervalMs: 100,
              nodeLabel: 'Host Wi-Fi Radio',
              lat: fallbackLat,
              lon: fallbackLon,
              rawSummary: `Beacon BSSID=${mac} CH=${chNum} ${rssi}dBm SSID="${ssid}" ${auth}`,
            });
          }
        }

        if (newEntries.length > 0) {
          setEntries((prev) => newEntries.reduce((acc, item) => dedupeWardriveEntries(acc, item), prev));
        }
        if (newMgmt.length > 0) {
          setMgmtFrames((prev) => [...newMgmt, ...prev].slice(0, 500));
        }
        if (newBle.length > 0) {
          setBleAds((prev) => [...newBle, ...prev].slice(0, 400));
        }
        setNodes((prev) =>
          prev.map((n) =>
            n.transport === 'host-api' && n.active
              ? { ...n, connected: true, lastSeenIso: ts, framesLogged: n.framesLogged + detections.length }
              : n
          )
        );
        setStatusNotice({
          tone: 'ok',
          text: `Live sweep complete: ${detections.length} real signal${detections.length === 1 ? '' : 's'} logged.`,
        });
      } else {
        const note =
          wifiData?.note ||
          bleData?.note ||
          'No physical Wi-Fi/BLE adapter reported nearby frames in this host environment. Connect a Naughty Platypus / USB node or import a WiGLE/serial log.';
        setStatusNotice({ tone: 'warn', text: note });
      }
    } catch {
      setStatusNotice({
        tone: 'warn',
        text: 'Could not reach host live radio endpoints. Node Web Serial/BLE and log import remain active.',
      });
    } finally {
      setIsScanningNow(false);
    }
  }, [gpsFix.accuracyM, gpsFix.altitudeM, gpsFix.lat, gpsFix.lon, userLocation?.lat, userLocation?.lon]);

  // Manage active survey loop (Browser GPS + live sweeps)
  useEffect(() => {
    if (!isSurveying) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (sweepTimerRef.current !== null) {
        window.clearInterval(sweepTimerRef.current);
        sweepTimerRef.current = null;
      }
      return;
    }

    if (navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const speedKmh = pos.coords.speed !== null && Number.isFinite(pos.coords.speed)
            ? Math.round(pos.coords.speed * 3.6 * 10) / 10
            : 0;
          setGpsFix({
            lat,
            lon,
            altitudeM: pos.coords.altitude,
            accuracyM: pos.coords.accuracy,
            speedKmh,
            headingDeg: pos.coords.heading,
            sourceLabel: 'Live GNSS',
          });
          setWaypoints((prev) => {
            const last = prev[prev.length - 1];
            if (last && Math.abs(last.lat - lat) < 0.00008 && Math.abs(last.lon - lon) < 0.00008) {
              return prev;
            }
            const nextWp: SurveyWaypoint = {
              id: `wp-${Date.now()}`,
              label: `WP-${prev.length + 1}`,
              lat,
              lon,
              altitudeM: pos.coords.altitude,
              accuracyM: pos.coords.accuracy,
              speedKmh,
              headingDeg: pos.coords.heading,
              peakRssiDbm: entries.length > 0 ? Math.max(...entries.slice(0, 12).map((e) => e.rssiDbm)) : null,
              apCount: entries.filter((e) => e.type === 'WIFI').length,
              bleCount: Math.max(entries.filter((e) => e.type === 'BLE').length, bleAds.length),
              capturedAtIso: new Date().toISOString(),
            };
            return [...prev, nextWp].slice(-200);
          });
          if (followGps) setMapPan({ x: 0, y: 0 });
        },
        () => {
          setStatusNotice({
            tone: 'warn',
            text: 'Browser GPS permission denied or unavailable. Pair a GNSS node (T114 / Biscuit / AWOK) or set coordinates in Radar Skymap.',
          });
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
      );
    }

    void runLiveSweep();
    sweepTimerRef.current = window.setInterval(() => {
      void runLiveSweep();
    }, 6000);

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (sweepTimerRef.current !== null) {
        window.clearInterval(sweepTimerRef.current);
        sweepTimerRef.current = null;
      }
    };
  }, [bleAds.length, entries, followGps, isSurveying, runLiveSweep]);

  const handleToggleSurvey = () => {
    setIsSurveying((prev) => {
      const next = !prev;
      setStatusNotice({
        tone: next ? 'ok' : 'info',
        text: next
          ? 'Mobile RF Site Survey started (receive-only GPS + Wi-Fi/BLE sweep).'
          : 'Survey paused. All logged BSSIDs, frames, and waypoints retained.',
      });
      if (next) {
        onEarnSurveyXp?.('rf-survey:start', 15, 'Started a passive Mobile RF Site Survey (+15 XP).');
      }
      return next;
    });
  };

  const handlePinWaypoint = () => {
    const lat = gpsFix.lat ?? userLocation?.lat ?? null;
    const lon = gpsFix.lon ?? userLocation?.lon ?? null;
    if (lat === null || lon === null) {
      setStatusNotice({
        tone: 'warn',
        text: 'No GPS coordinates locked yet. Enable Live GPS, connect a GNSS node, or set location in Radar Skymap first.',
      });
      return;
    }
    const wp: SurveyWaypoint = {
      id: `wp-pin-${Date.now()}`,
      label: `PIN-${waypoints.length + 1}`,
      lat,
      lon,
      altitudeM: gpsFix.altitudeM,
      accuracyM: gpsFix.accuracyM,
      speedKmh: gpsFix.speedKmh,
      headingDeg: gpsFix.headingDeg,
      peakRssiDbm: entries.length > 0 ? Math.max(...entries.map((e) => e.rssiDbm)) : null,
      apCount: entries.filter((e) => e.type === 'WIFI').length,
      bleCount: Math.max(entries.filter((e) => e.type === 'BLE').length, bleAds.length),
      capturedAtIso: new Date().toISOString(),
      note: 'Manual driver pin',
    };
    setWaypoints((prev) => [...prev, wp]);
    setSelectedMapEntity({ kind: 'waypoint', data: wp });
    setStatusNotice({
      tone: 'ok',
      text: `Pinned ${wp.label} at ${lat.toFixed(5)}, ${lon.toFixed(5)}.`,
    });
  };

  const handleAddCatalogNode = (spec: SurveyNodeCatalogSpec) => {
    const existingCount = nodes.filter((n) => n.specId === spec.id).length;
    const nextNode: ActiveSurveyNode = {
      instanceId: `node-${spec.id}-${Date.now()}`,
      specId: spec.id,
      label: `${spec.shortName} #${existingCount + 1}`,
      firmware: spec.firmwareOptions[0],
      transport: spec.transports[0],
      active: true,
      connected: false,
      lastSeenIso: null,
      framesLogged: 0,
      portOrHint: spec.usbHint || spec.transports[0],
      role: spec.defaultRole,
      hasGps: spec.hasIntegratedGps,
      lat: gpsFix.lat,
      lon: gpsFix.lon,
    };
    setNodes((prev) => [nextNode, ...prev]);
    setStatusNotice({
      tone: 'ok',
      text: `Added ${nextNode.label} (${spec.chipset}) to your mobile survey fleet.`,
    });
    onEarnSurveyXp?.(`rf-survey:node:${spec.id}`, 10, `Added ${spec.shortName} to Mobile RF Survey fleet (+10 XP).`);
  };

  const handleConnectSerialNode = async (node: ActiveSurveyNode) => {
    const nav = navigator as Navigator & { serial?: { requestPort: () => Promise<SerialPortLike> } };
    if (!nav.serial) {
      setStatusNotice({
        tone: 'warn',
        text: 'Web Serial requires Chrome/Edge over HTTPS or localhost. You can also import serial/WiGLE logs right below.',
      });
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      const spec = RF_SURVEY_NODE_CATALOG.find((s) => s.id === node.specId);
      await port.open?.({ baudRate: spec?.serialBaud ?? 115200 });
      setNodes((prev) =>
        prev.map((n) =>
          n.instanceId === node.instanceId
            ? { ...n, connected: true, active: true, lastSeenIso: new Date().toISOString() }
            : n
        )
      );
      setStatusNotice({ tone: 'ok', text: `Connected ${node.label} via Web Serial.` });

      if (port.readable) {
        const reader = port.readable.getReader();
        serialHandlesRef.current.set(node.instanceId, { port, reader });
        const decoder = new TextDecoder();
        let buffer = '';
        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                ingestIncomingStreamLine(line, node.instanceId, node.label);
              }
            }
          } catch {
            // Stream closed or disconnected
          } finally {
            serialHandlesRef.current.delete(node.instanceId);
            setNodes((prev) =>
              prev.map((n) => (n.instanceId === node.instanceId ? { ...n, connected: false } : n))
            );
          }
        })();
      }
    } catch {
      setStatusNotice({ tone: 'info', text: 'Serial port selection cancelled.' });
    }
  };

  const handleConnectBleNusNode = async (node: ActiveSurveyNode) => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (opts: {
          filters?: Array<{ services: string[] }>;
          acceptAllDevices?: boolean;
          optionalServices: string[];
        }) => Promise<{
          name?: string;
          gatt?: {
            connect: () => Promise<{
              getPrimaryService: (uuid: string) => Promise<{
                getCharacteristic: (uuid: string) => Promise<{
                  startNotifications: () => Promise<void>;
                  addEventListener: (
                    ev: string,
                    cb: (e: { target?: { value?: DataView } }) => void
                  ) => void;
                }>;
              }>;
            }>;
          };
        }>;
      };
    };
    if (!nav.bluetooth) {
      setStatusNotice({
        tone: 'warn',
        text: 'Web Bluetooth NUS requires Chrome/Edge over HTTPS or localhost. Use Web Serial or Import Log instead.',
      });
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: [NUS_SERVICE_UUID] }],
        optionalServices: [NUS_SERVICE_UUID],
      });
      const server = await device.gatt?.connect();
      if (!server) return;
      const service = await server.getPrimaryService(NUS_SERVICE_UUID);
      const txChar = await service.getCharacteristic(NUS_TX_CHAR_UUID);
      await txChar.startNotifications();
      const decoder = new TextDecoder();
      txChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target?.value;
        if (!dv) return;
        const text = decoder.decode(dv.buffer);
        for (const line of text.split(/\r?\n/)) {
          ingestIncomingStreamLine(line, node.instanceId, device.name || node.label);
        }
      });
      setNodes((prev) =>
        prev.map((n) =>
          n.instanceId === node.instanceId
            ? {
                ...n,
                connected: true,
                active: true,
                portOrHint: device.name || 'BLE NUS Connected',
                lastSeenIso: new Date().toISOString(),
              }
            : n
        )
      );
      setStatusNotice({
        tone: 'ok',
        text: `Connected ${device.name || node.label} via Nordic UART BLE Companion.`,
      });
    } catch {
      setStatusNotice({ tone: 'info', text: 'BLE companion pairing cancelled.' });
    }
  };

  const handleImportLogText = (textOverride?: string, sourceLabel = 'Imported Log') => {
    const payload = (textOverride ?? rawImportText).trim();
    if (!payload) {
      setStatusNotice({
        tone: 'warn',
        text: 'Paste WiGLE v1.4 CSV, PLATYPUS|BLE / NPC_BLE lines, or passive 802.11 management frames first.',
      });
      return;
    }
    const result = importSurveyLogText(payload, sourceLabel, {
      lat: gpsFix.lat ?? userLocation?.lat ?? null,
      lon: gpsFix.lon ?? userLocation?.lon ?? null,
    });
    const total = result.entries.length + result.mgmtFrames.length + result.bleAds.length;
    if (total === 0) {
      setStatusNotice({
        tone: 'warn',
        text: 'No valid WiGLE CSV rows, BLE telemetry lines, or 802.11 management frames recognized.',
      });
      return;
    }
    if (result.entries.length > 0) {
      setEntries((prev) => result.entries.reduce((acc, item) => dedupeWardriveEntries(acc, item), prev));
      const firstGeo = result.entries[0];
      if (gpsFix.lat === null && Number.isFinite(firstGeo.lat) && Number.isFinite(firstGeo.lon)) {
        setGpsFix((prev) => ({
          ...prev,
          lat: firstGeo.lat,
          lon: firstGeo.lon,
          sourceLabel: 'Imported Log Origin',
        }));
      }
    }
    if (result.mgmtFrames.length > 0) {
      setMgmtFrames((prev) => [...result.mgmtFrames, ...prev].slice(0, 500));
    }
    if (result.bleAds.length > 0) {
      setBleAds((prev) => [...result.bleAds, ...prev].slice(0, 400));
    }
    setRawImportText('');
    setShowImportDrawer(false);
    setStatusNotice({
      tone: 'ok',
      text: `Imported ${result.entries.length} geo sightings, ${result.mgmtFrames.length} mgmt frames, and ${result.bleAds.length} BLE ads.`,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleImportLogText(String(reader.result || ''), file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApiUpload = async (provider: 'wigle' | 'wardrift') => {
    if (entries.length === 0) {
      setStatusNotice({
        tone: 'warn',
        text: 'No geo-tagged sightings recorded yet. Capture or import RF records before uploading.',
      });
      return;
    }
    setUploadingProvider(provider);
    try {
      const adapterLabel = nodes.filter((n) => n.active).map((n) => n.label).join(' + ') || 'PlatyPi Mobile Survey';
      const csvContent = buildWigleCsv(entries, adapterLabel);
      const wardriftJson = buildWardriftPayload({
        entries,
        areaName: gpsFix.sourceLabel,
        adapterName: adapterLabel,
        distanceKm: routeDistanceKm,
      });
      const res = await fetch('/api/wardrive/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          filename: provider === 'wigle' ? 'platypi_rf_survey_wigle.csv' : 'platypi_rf_survey_wardrift.json',
          csvContent,
          wardriftJson,
          entryCount: entries.length,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusNotice({
          tone: 'warn',
          text:
            data.error ||
            `${provider === 'wigle' ? 'WiGLE' : 'Wardrift'} API credentials are not configured yet. Use API Keys or download the file directly.`,
        });
      } else {
        setStatusNotice({
          tone: 'ok',
          text: data.message || `Uploaded ${entries.length} survey records to ${provider}.`,
        });
      }
    } catch {
      setStatusNotice({ tone: 'warn', text: 'Could not reach the local upload proxy.' });
    } finally {
      setUploadingProvider(null);
    }
  };

  // Derived analytics
  const coverageStats = useMemo(
    () => computeCoverageStats(entries, bleAds, waypoints),
    [bleAds, entries, waypoints]
  );
  const routeDistanceKm = useMemo(() => computeRouteDistanceKm(waypoints), [waypoints]);
  const channelBuckets = useMemo(
    () => buildChannelOccupancyBuckets(entries, bleAds, spectrumBand),
    [bleAds, entries, spectrumBand]
  );
  const maxChannelCount = useMemo(
    () => Math.max(1, ...channelBuckets.map((b) => b.count)),
    [channelBuckets]
  );

  const filteredEntries = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return entries.filter((e) => {
      if (q && !`${e.ssid} ${e.mac} ${e.vendor} ${e.channel}`.toLowerCase().includes(q)) return false;
      if (inventoryBandFilter === 'ble' && e.type !== 'BLE') return false;
      if (inventoryBandFilter !== 'all' && inventoryBandFilter !== 'ble') {
        if (e.type !== 'WIFI') return false;
        const ch = Number(e.channel.match(/\d+/)?.[0] ?? 0);
        if (inferBandFromChannel(ch, `${e.channel} ${e.authMode}`) !== inventoryBandFilter) return false;
      }
      if (inventorySecFilter !== 'all' && e.type === 'WIFI') {
        if (classifyBeaconSecurity(e.authMode).tier !== inventorySecFilter) return false;
      }
      return true;
    });
  }, [entries, inventoryBandFilter, inventorySearch, inventorySecFilter]);

  const filteredMgmtFrames = useMemo(
    () => (mgmtFilter === 'ALL' ? mgmtFrames : mgmtFrames.filter((f) => f.subtype === mgmtFilter)),
    [mgmtFilter, mgmtFrames]
  );

  const filteredCatalog = useMemo(() => {
    const q = nodeFilterQuery.trim().toLowerCase();
    if (!q) return RF_SURVEY_NODE_CATALOG;
    return RF_SURVEY_NODE_CATALOG.filter((spec) =>
      `${spec.name} ${spec.vendor} ${spec.chipset} ${spec.firmwareOptions.join(' ')} ${spec.bands.join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [nodeFilterQuery]);

  // Map projection
  const mapW = 860;
  const mapH = 440;
  const mapPoints = useMemo(() => {
    const pts: Array<{ lat: number; lon: number }> = [];
    for (const e of entries) pts.push({ lat: e.lat, lon: e.lon });
    for (const wp of waypoints) pts.push({ lat: wp.lat, lon: wp.lon });
    if (gpsFix.lat !== null && gpsFix.lon !== null) pts.push({ lat: gpsFix.lat, lon: gpsFix.lon });
    return pts;
  }, [entries, gpsFix.lat, gpsFix.lon, waypoints]);

  const mapBounds = useMemo(
    () => computeSurveyBounds(mapPoints, { lat: gpsFix.lat, lon: gpsFix.lon }, mapZoom),
    [gpsFix.lat, gpsFix.lon, mapPoints, mapZoom]
  );

  const projectedPath = useMemo(
    () =>
      waypoints
        .map((wp) => {
          const p = projectGeoPoint(wp.lat, wp.lon, mapBounds, mapW, mapH, 36);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' '),
    [mapBounds, waypoints]
  );

  const canvasBg = nightDrive ? 'bg-[#04060A]' : 'bg-[#070A0F]';
  const panelBg = nightDrive ? 'bg-[#080C12] border-[#1A2432]' : 'bg-[#0E141D] border-[#1E2B3B]';
  const subtleBg = nightDrive ? 'bg-[#06090F] border-[#16202E]' : 'bg-[#0A0F16] border-[#1A2533]';

  return (
    <section
      data-testid="mobile-rf-survey-lab"
      aria-label="Mobile RF Site Survey and Geospatial Drive Telemetry Dashboard"
      className={`${
        fullScreenHud
          ? 'fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6'
          : 'rounded-xl p-4 sm:p-6'
      } ${canvasBg} border border-[#1E2B3B] text-[#E2E8F0] space-y-5`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt,.log,.json"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Title & Context Line */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#1A2533] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#22D3EE]">
            Receive-Only Mobile RF Audit · {gpsFix.sourceLabel} · {nodes.filter((n) => n.active).length} Active Nodes
          </p>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC] tracking-tight">
            Mobile RF Site Survey &amp; Geospatial Telemetry
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] max-w-3xl">
            Passive beacon parsing, 802.11 management frame logging, BLE advertisement discovery, channel occupancy mapping, and WiGLE / Wardrift export built for dashboard use.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
          <button
            type="button"
            data-testid="rfs-toggle-import"
            onClick={() => setShowImportDrawer((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg font-semibold border border-[#243447] bg-[#0E141D] hover:border-[#22D3EE]/60 text-[#E2E8F0] whitespace-nowrap shrink-0 transition-colors"
          >
            <FileUp className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
            Import Log
          </button>
          <button
            type="button"
            data-testid="rfs-btn-export-wigle"
            onClick={() => {
              if (entries.length === 0) {
                setStatusNotice({ tone: 'warn', text: '0 entries to export yet.' });
                return;
              }
              downloadTextFile(
                buildWigleCsv(entries, 'PlatyPi-Mobile-RF-Survey'),
                'platypi_rf_survey_wigle.csv',
                'text/csv;charset=utf-8'
              );
              setStatusNotice({ tone: 'ok', text: `Downloaded WiGLE v1.4 CSV (${entries.length} records).` });
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg font-semibold border border-[#243447] bg-[#0E141D] hover:border-[#22D3EE]/60 text-[#E2E8F0] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
            WiGLE CSV
          </button>
        </div>
      </div>

      {/* DRIVE-SAFE PRIMARY ACTION DOCK (>= 56px targets) */}
      <div
        data-testid="rfs-drive-dock"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        <button
          type="button"
          data-testid="rfs-btn-toggle-survey"
          onClick={handleToggleSurvey}
          className={`col-span-2 sm:col-span-1 min-h-[60px] px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${
            isSurveying
              ? 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
              : 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
          }`}
        >
          {isSurveying ? (
            <>
              <Pause className="w-5 h-5 shrink-0" aria-hidden="true" />
              Pause Survey
            </>
          ) : (
            <>
              <Play className="w-5 h-5 shrink-0" aria-hidden="true" />
              Start Survey
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="rfs-btn-pin-waypoint"
          onClick={handlePinWaypoint}
          className={`min-h-[60px] px-4 py-3 rounded-xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${panelBg} hover:border-[#22D3EE]/70 text-[#F8FAFC]`}
        >
          <MapPin className="w-5 h-5 text-[#22D3EE] shrink-0" aria-hidden="true" />
          Pin Waypoint
        </button>

        <button
          type="button"
          data-testid="rfs-btn-scan-now"
          disabled={isScanningNow}
          onClick={() => void runLiveSweep()}
          className={`min-h-[60px] px-4 py-3 rounded-xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${panelBg} hover:border-[#10B981]/70 text-[#F8FAFC]`}
        >
          <RefreshCw
            className={`w-5 h-5 text-[#10B981] shrink-0 ${isScanningNow ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isScanningNow ? 'Scanning...' : 'Scan Now'}
        </button>

        <button
          type="button"
          data-testid="rfs-btn-night-drive"
          onClick={() => setNightDrive((p) => !p)}
          aria-pressed={nightDrive}
          className={`min-h-[60px] px-4 py-3 rounded-xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${
            nightDrive
              ? 'bg-[#172130] border-[#F59E0B] text-[#FCD34D]'
              : `${panelBg} hover:border-[#F59E0B]/60 text-[#F8FAFC]`
          }`}
        >
          {nightDrive ? (
            <Sun className="w-5 h-5 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
          )}
          {nightDrive ? 'Day View' : 'Night Drive'}
        </button>

        <button
          type="button"
          data-testid="rfs-btn-fullscreen"
          onClick={() => setFullScreenHud((p) => !p)}
          className={`min-h-[60px] px-4 py-3 rounded-xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${
            fullScreenHud
              ? 'bg-[#0C2730] border-[#22D3EE] text-[#67E8F9]'
              : `${panelBg} hover:border-[#22D3EE]/60 text-[#F8FAFC]`
          }`}
        >
          {fullScreenHud ? (
            <Minimize2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-5 h-5 text-[#22D3EE] shrink-0" aria-hidden="true" />
          )}
          {fullScreenHud ? 'Exit Drive HUD' : 'Drive HUD'}
        </button>
      </div>

      {/* Inline Status Strip */}
      <div
        role="status"
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
          statusNotice.tone === 'ok'
            ? 'bg-[#0B1E19] border-[#10B981]/40 text-[#A7F3D0]'
            : statusNotice.tone === 'warn'
              ? 'bg-[#1F170B] border-[#F59E0B]/40 text-[#FDE68A]'
              : `${subtleBg} text-[#CBD5E1]`
        }`}
      >
        <span>{statusNotice.text}</span>
        <span className="font-mono tabular-nums text-[#94A3B8] shrink-0">
          {routeDistanceKm.toFixed(2)} km · {waypoints.length} waypoints · {mgmtFrames.length} mgmt frames
        </span>
      </div>

      {/* Collapsible Log Import Drawer */}
      {showImportDrawer && (
        <div className={`${panelBg} border rounded-xl p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Import Survey Telemetry (WiGLE v1.4 CSV · Naughty Platypus / Platypus BLE · 802.11 Mgmt)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Paste serial/SD logs from a Heltec T114, Biscuit Pro, The Piglet, Marauder, GhostESP, or Kismet, or upload a file.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#172130] hover:bg-[#1E2C40] border border-[#2C3F56] text-[#F8FAFC] whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
              Choose File
            </button>
          </div>
          <textarea
            data-testid="rfs-import-textarea"
            value={rawImportText}
            onChange={(e) => setRawImportText(e.target.value)}
            rows={4}
            placeholder={'Paste WiGLE CSV rows, NPC_BLE|AA:BB:CC:DD:EE:01|-58|38|Coded-LR|Node|6e400001|5900, or Beacon BSSID=... CH=6 -62dBm SSID="Lab" WPA3-SAE'}
            className="w-full rounded-lg bg-[#070A0F] border border-[#243447] px-3 py-2 text-xs font-mono text-[#E2E8F0] placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImportDrawer(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-[#94A3B8] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="rfs-btn-parse-import"
              onClick={() => handleImportLogText()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#22D3EE] hover:bg-[#06B6D4] text-[#041016]"
            >
              Parse &amp; Plot Log
            </button>
          </div>
        </div>
      )}

      {/* 4-COLUMN TABULAR TELEMETRY STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${panelBg} border rounded-xl p-4 space-y-1`}>
          <p className="text-[11px] font-mono text-[#94A3B8]">Detected Access Points</p>
          <p className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-[#F8FAFC]">
            {coverageStats.totalAps}
            <span className="text-xs font-normal text-[#64748B] ml-1.5">BSSID</span>
          </p>
          <p className="text-[11px] text-[#94A3B8] tabular-nums">
            2.4G: {coverageStats.band24Count} · 5G: {coverageStats.band5Count} · 6G: {coverageStats.band6Count}
          </p>
        </div>

        <div className={`${panelBg} border rounded-xl p-4 space-y-1`}>
          <p className="text-[11px] font-mono text-[#94A3B8]">BLE Advertisements</p>
          <p className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-[#22D3EE]">
            {coverageStats.totalBle}
            <span className="text-xs font-normal text-[#64748B] ml-1.5">ADV</span>
          </p>
          <p className="text-[11px] text-[#94A3B8] tabular-nums">
            CH 37/38/39 · {bleAds.filter((b) => b.phy === 'Coded-LR').length} Coded-LR
          </p>
        </div>

        <div className={`${panelBg} border rounded-xl p-4 space-y-1`}>
          <p className="text-[11px] font-mono text-[#94A3B8]">Peak / Avg Signal</p>
          <p className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-[#10B981]">
            {coverageStats.peakRssiDbm !== null ? coverageStats.peakRssiDbm : '—'}
            <span className="text-xs font-normal text-[#64748B] ml-1.5">dBm</span>
          </p>
          <p className="text-[11px] text-[#94A3B8] tabular-nums">
            Avg {coverageStats.avgRssiDbm !== null ? `${coverageStats.avgRssiDbm} dBm` : '—'} · {coverageStats.openNetworkCount} open
          </p>
        </div>

        <div className={`${panelBg} border rounded-xl p-4 space-y-1`}>
          <p className="text-[11px] font-mono text-[#94A3B8]">GPS Velocity &amp; Position</p>
          <p className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-[#F8FAFC]">
            {gpsFix.speedKmh.toFixed(1)}
            <span className="text-xs font-normal text-[#64748B] ml-1.5">km/h</span>
          </p>
          <p className="text-[11px] font-mono text-[#94A3B8] truncate tabular-nums">
            {gpsFix.lat !== null && gpsFix.lon !== null
              ? `${gpsFix.lat.toFixed(4)}, ${gpsFix.lon.toFixed(4)}`
              : 'Waiting for GNSS lock'}
          </p>
        </div>
      </div>

      {/* ASYMMETRIC MAIN CONSOLE: Geospatial Plotter + Spectrum Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left/Main: Offline-Ready Geospatial RF Telemetry Plotter */}
        <div className={`lg:col-span-8 ${panelBg} border rounded-xl p-4 flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Compass className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
              <span className="font-semibold text-[#F8FAFC]">Geospatial RF Plot</span>
              <span className="text-[#64748B]">·</span>
              <span className="font-mono text-[#94A3B8] tabular-nums">
                {mapZoom.toFixed(1)}x zoom
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[#070A0F] border border-[#1E2B3B] p-1 rounded-lg">
              {(
                [
                  ['Wi-Fi', showWifiLayer, () => setShowWifiLayer((v) => !v)],
                  ['BLE', showBleLayer, () => setShowBleLayer((v) => !v)],
                  ['Heat', showHeatLayer, () => setShowHeatLayer((v) => !v)],
                  ['Path', showPathLayer, () => setShowPathLayer((v) => !v)],
                  ['Nodes', showNodesLayer, () => setShowNodesLayer((v) => !v)],
                ] as const
              ).map(([label, active, toggle]) => (
                <button
                  key={label}
                  type="button"
                  onClick={toggle}
                  aria-pressed={active}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active ? 'bg-[#172838] text-[#67E8F9]' : 'text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative rounded-lg overflow-hidden border border-[#1A2533] bg-[#05080D] flex-1 min-h-[340px]">
            <svg
              viewBox={`0 0 ${mapW} ${mapH}`}
              className="w-full h-full min-h-[340px] cursor-crosshair select-none touch-none"
              role="img"
              aria-label="Geospatial map plotting detected Wi-Fi access points, BLE advertisements, RSSI coverage zones, drive waypoints, and survey nodes"
              onPointerDown={(e) => {
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: mapPan.x,
                  origY: mapPan.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                setFollowGps(false);
                setMapPan({
                  x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                  y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                });
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
            >
              <defs>
                <pattern id="rfs-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                  <path
                    d="M 48 0 L 0 0 0 48"
                    fill="none"
                    stroke="#111C28"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width={mapW} height={mapH} fill="#05080D" />
              <rect width={mapW} height={mapH} fill="url(#rfs-grid)" />

              {/* Polar reference rings around viewport center */}
              <g opacity="0.35">
                <circle cx={mapW / 2} cy={mapH / 2} r={80} fill="none" stroke="#1E3A4C" strokeDasharray="3 5" />
                <circle cx={mapW / 2} cy={mapH / 2} r={160} fill="none" stroke="#1E3A4C" strokeDasharray="3 5" />
                <line x1={mapW / 2} y1={16} x2={mapW / 2} y2={mapH - 16} stroke="#132533" />
                <line x1={16} y1={mapH / 2} x2={mapW - 16} y2={mapH / 2} stroke="#132533" />
              </g>

              <g transform={`translate(${mapPan.x}, ${mapPan.y})`}>
                {/* Coverage Heat Layer */}
                {showHeatLayer &&
                  entries.map((entry) => {
                    const p = projectGeoPoint(entry.lat, entry.lon, mapBounds, mapW, mapH, 36);
                    const tier = classifySignalTier(entry.rssiDbm);
                    const color =
                      tier === 'strong' ? '#10B981' : tier === 'fair' ? '#F59E0B' : '#F43F5E';
                    const radius = tier === 'strong' ? 32 : tier === 'fair' ? 24 : 18;
                    return (
                      <circle
                        key={`heat-${entry.id}`}
                        cx={p.x}
                        cy={p.y}
                        r={radius}
                        fill={color}
                        fillOpacity={nightDrive ? 0.08 : 0.14}
                      />
                    );
                  })}

                {/* Drive Path */}
                {showPathLayer && waypoints.length >= 2 && (
                  <polyline
                    points={projectedPath}
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="2.5"
                    strokeOpacity="0.85"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {/* Waypoint Pins */}
                {showPathLayer &&
                  waypoints.map((wp) => {
                    const p = projectGeoPoint(wp.lat, wp.lon, mapBounds, mapW, mapH, 36);
                    const isDead = wp.peakRssiDbm === null || wp.peakRssiDbm <= -82;
                    return (
                      <circle
                        key={wp.id}
                        cx={p.x}
                        cy={p.y}
                        r={wp.note ? 6 : 3.5}
                        fill={isDead ? '#F43F5E' : '#22D3EE'}
                        stroke="#05080D"
                        strokeWidth="1.5"
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMapEntity({ kind: 'waypoint', data: wp });
                        }}
                      />
                    );
                  })}

                {/* Wi-Fi AP Markers (Diamonds) */}
                {showWifiLayer &&
                  entries
                    .filter((e) => e.type === 'WIFI')
                    .map((entry) => {
                      const p = projectGeoPoint(entry.lat, entry.lon, mapBounds, mapW, mapH, 36);
                      const isOpen = classifyBeaconSecurity(entry.authMode).tier === 'open';
                      const fill = isOpen ? '#F43F5E' : '#22D3EE';
                      return (
                        <polygon
                          key={entry.id}
                          points={`${p.x},${p.y - 7} ${p.x + 7},${p.y} ${p.x},${p.y + 7} ${p.x - 7},${p.y}`}
                          fill={fill}
                          stroke="#05080D"
                          strokeWidth="1.5"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMapEntity({ kind: 'entry', data: entry });
                          }}
                        />
                      );
                    })}

                {/* BLE Advertisement Markers (Triangles) */}
                {showBleLayer &&
                  entries
                    .filter((e) => e.type === 'BLE')
                    .map((entry) => {
                      const p = projectGeoPoint(entry.lat, entry.lon, mapBounds, mapW, mapH, 36);
                      return (
                        <polygon
                          key={entry.id}
                          points={`${p.x},${p.y - 6} ${p.x + 6},${p.y + 5} ${p.x - 6},${p.y + 5}`}
                          fill="#F59E0B"
                          stroke="#05080D"
                          strokeWidth="1.5"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMapEntity({ kind: 'entry', data: entry });
                          }}
                        />
                      );
                    })}

                {/* Survey Nodes with GPS */}
                {showNodesLayer &&
                  nodes
                    .filter((n) => n.active && n.lat !== null && n.lon !== null)
                    .map((node) => {
                      const p = projectGeoPoint(node.lat!, node.lon!, mapBounds, mapW, mapH, 36);
                      return (
                        <g
                          key={node.instanceId}
                          transform={`translate(${p.x}, ${p.y})`}
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMapEntity({ kind: 'node', data: node });
                          }}
                        >
                          <rect x={-7} y={-7} width={14} height={14} rx={2} fill="#10B981" stroke="#05080D" strokeWidth="1.5" />
                        </g>
                      );
                    })}

                {/* Current GPS Origin Reticle */}
                {gpsFix.lat !== null && gpsFix.lon !== null && (() => {
                  const p = projectGeoPoint(gpsFix.lat, gpsFix.lon, mapBounds, mapW, mapH, 36);
                  return (
                    <g transform={`translate(${p.x}, ${p.y})`}>
                      <circle r={11} fill="none" stroke="#E65C2E" strokeWidth="1.5" />
                      <circle r={3.5} fill="#E65C2E" />
                    </g>
                  );
                })()}
              </g>

              {/* Empty state hint inside SVG */}
              {entries.length === 0 && waypoints.length === 0 && (
                <g transform={`translate(${mapW / 2}, ${mapH / 2})`}>
                  <text
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="13"
                    fontFamily="monospace"
                  >
                    Zero-emulation grid awaiting live RF sightings or imported logs
                  </text>
                  <text
                    y="22"
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="11"
                    fontFamily="monospace"
                  >
                    Tap Start Survey, connect a Naughty Platypus / wardriving node, or Import Log
                  </text>
                </g>
              )}

              {/* Compass N indicator */}
              <g transform={`translate(${mapW - 36}, 32)`}>
                <circle r={16} fill="#0A111A" stroke="#243447" />
                <text textAnchor="middle" y={4} fill="#22D3EE" fontSize="11" fontFamily="monospace" fontWeight="700">
                  N
                </text>
              </g>
            </svg>

            {/* Map Overlay Controls */}
            <div className="absolute left-3 top-3 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setMapZoom((z) => Math.min(8, Math.round((z + 0.5) * 10) / 10))}
                className="w-10 h-10 rounded-lg bg-[#0A111A]/90 border border-[#243447] flex items-center justify-center text-[#E2E8F0] hover:border-[#22D3EE]"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setMapZoom((z) => Math.max(0.5, Math.round((z - 0.5) * 10) / 10))}
                className="w-10 h-10 rounded-lg bg-[#0A111A]/90 border border-[#243447] flex items-center justify-center text-[#E2E8F0] hover:border-[#22D3EE]"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Recenter on GPS"
                onClick={() => {
                  setFollowGps(true);
                  setMapPan({ x: 0, y: 0 });
                  setMapZoom(1);
                }}
                className="h-10 px-3 rounded-lg bg-[#0A111A]/90 border border-[#243447] flex items-center gap-1.5 text-xs font-semibold text-[#E2E8F0] hover:border-[#22D3EE]"
              >
                <Crosshair className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                Fit
              </button>
            </div>
          </div>

          {/* Map Legend + Selected Marker Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8]">
            <span>
              Wi-Fi AP (cyan) · Open AP (rose) · BLE Ad (amber) · Waypoint (line) · Node (emerald)
            </span>
            {selectedMapEntity ? (
              <span className="text-[#F8FAFC] truncate max-w-md">
                {selectedMapEntity.kind === 'entry' &&
                  `${selectedMapEntity.data.ssid} · ${selectedMapEntity.data.mac} · ${selectedMapEntity.data.channel} · ${selectedMapEntity.data.rssiDbm} dBm`}
                {selectedMapEntity.kind === 'waypoint' &&
                  `${selectedMapEntity.data.label} · ${selectedMapEntity.data.speedKmh} km/h · APs ${selectedMapEntity.data.apCount}`}
                {selectedMapEntity.kind === 'node' &&
                  `${selectedMapEntity.data.label} · ${selectedMapEntity.data.framesLogged} frames`}
              </span>
            ) : (
              <span>Click any marker to inspect telemetry</span>
            )}
          </div>
        </div>

        {/* Right Rail: Spectrum Channel Occupancy & Coverage Audit */}
        <div className={`lg:col-span-4 ${panelBg} border rounded-xl p-4 flex flex-col gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Activity className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
              <span className="font-semibold text-[#F8FAFC]">Spectrum &amp; Channels</span>
            </div>
            <div className="flex items-center gap-1 bg-[#070A0F] border border-[#1E2B3B] p-0.5 rounded-lg">
              {(
                [
                  ['2.4ghz', '2.4G'],
                  ['5ghz', '5G'],
                  ['6ghz', '6G'],
                  ['ble', 'BLE'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSpectrumBand(id)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    spectrumBand === id
                      ? 'bg-[#22D3EE] text-[#041016]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Channel Density Chart */}
          <div className={`${subtleBg} border rounded-lg p-3 space-y-2`}>
            <div className="h-44 flex items-end gap-1 pt-4">
              {channelBuckets.map((bucket) => {
                const heightPct = bucket.count > 0 ? Math.max(12, (bucket.count / maxChannelCount) * 100) : 4;
                const barColor =
                  bucket.count === 0
                    ? 'bg-[#1A2533]'
                    : bucket.openCount > 0
                      ? 'bg-[#F43F5E]'
                      : spectrumBand === 'ble'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#22D3EE]';
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    aria-label={`${bucket.label}: ${bucket.count} observations`}
                    onMouseEnter={() =>
                      setHoveredChannel(
                        `${bucket.label} (${bucket.freqMhz} MHz) · ${bucket.count} seen${
                          bucket.peakRssiDbm !== null ? ` · Peak ${bucket.peakRssiDbm} dBm` : ''
                        }`
                      )
                    }
                    onFocus={() =>
                      setHoveredChannel(
                        `${bucket.label} (${bucket.freqMhz} MHz) · ${bucket.count} seen${
                          bucket.peakRssiDbm !== null ? ` · Peak ${bucket.peakRssiDbm} dBm` : ''
                        }`
                      )
                    }
                    className="flex-1 h-full flex flex-col justify-end items-center gap-1 group focus:outline-none"
                  >
                    <span
                      className={`w-full rounded-t transition-opacity ${barColor} group-hover:opacity-100 opacity-85`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B] border-t border-[#1A2533] pt-1.5">
              <span>{channelBuckets[0]?.label}</span>
              <span className="text-[#CBD5E1] truncate px-2">
                {hoveredChannel || `${spectrumBand.toUpperCase()} channel occupancy`}
              </span>
              <span>{channelBuckets[channelBuckets.length - 1]?.label}</span>
            </div>
          </div>

          {/* Coverage Audit Summary */}
          <div className="space-y-2.5 text-xs">
            <h3 className="font-semibold text-[#F8FAFC]">Coverage &amp; Security Audit</h3>
            <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
              <div className={`${subtleBg} border rounded-lg px-3 py-2`}>
                <p className="text-[10px] text-[#94A3B8]">Strong (≥ -60 dBm)</p>
                <p className="text-base font-bold text-[#10B981]">{coverageStats.strongCount}</p>
              </div>
              <div className={`${subtleBg} border rounded-lg px-3 py-2`}>
                <p className="text-[10px] text-[#94A3B8]">Fair (-61..-78)</p>
                <p className="text-base font-bold text-[#F59E0B]">{coverageStats.fairCount}</p>
              </div>
              <div className={`${subtleBg} border rounded-lg px-3 py-2`}>
                <p className="text-[10px] text-[#94A3B8]">Weak (≤ -79 dBm)</p>
                <p className="text-base font-bold text-[#F43F5E]">{coverageStats.weakCount}</p>
              </div>
              <div className={`${subtleBg} border rounded-lg px-3 py-2`}>
                <p className="text-[10px] text-[#94A3B8]">Dead-Zone WPs</p>
                <p className="text-base font-bold text-[#F8FAFC]">{coverageStats.deadZoneWaypoints}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono text-[#94A3B8] pt-1 whitespace-nowrap">
              <span>WPA3: {coverageStats.wpa3Count}</span>
              <span aria-hidden="true">·</span>
              <span>Open: {coverageStats.openNetworkCount}</span>
              <span aria-hidden="true">·</span>
              <span>Legacy: {coverageStats.wepLegacyCount}</span>
              <span aria-hidden="true">·</span>
              <span>Hidden: {coverageStats.hiddenSsidCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* LOWER PROTOCOL, HARDWARE FLEET & UPLOAD WORKBENCH */}
      <div className={`${panelBg} border rounded-xl overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-1 p-2 border-b border-[#1A2533] bg-[#0A0F16]">
          {(
            [
              ['inventory', `BSSID Inventory (${entries.length})`, Layers],
              ['mgmt', `802.11 Mgmt (${mgmtFrames.length})`, Wifi],
              ['ble', `BLE Ads (${bleAds.length})`, Bluetooth],
              ['nodes', `Survey Nodes (${nodes.length})`, Radio],
              ['upload', 'WiGLE & Wardrift', CloudUpload],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              data-testid={`rfs-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-[#22D3EE] text-[#041016]'
                  : 'text-[#94A3B8] hover:text-white hover:bg-[#131C28]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5">
          {/* TAB 1: BSSID & AP INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="search"
                      value={inventorySearch}
                      onChange={(e) => setInventorySearch(e.target.value)}
                      placeholder="Filter SSID, BSSID, vendor, channel..."
                      aria-label="Filter BSSID inventory"
                      className="w-full min-h-[42px] pl-9 pr-3 rounded-lg bg-[#070A0F] border border-[#243447] text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <select
                    aria-label="Filter by band"
                    value={inventoryBandFilter}
                    onChange={(e) => setInventoryBandFilter(e.target.value as typeof inventoryBandFilter)}
                    className="min-h-[42px] px-3 rounded-lg bg-[#070A0F] border border-[#243447] text-xs text-[#F8FAFC]"
                  >
                    <option value="all">All Bands</option>
                    <option value="2.4ghz">2.4 GHz</option>
                    <option value="5ghz">5 GHz</option>
                    <option value="6ghz">6 GHz</option>
                    <option value="ble">BLE</option>
                  </select>
                  <select
                    aria-label="Filter by security"
                    value={inventorySecFilter}
                    onChange={(e) => setInventorySecFilter(e.target.value as typeof inventorySecFilter)}
                    className="min-h-[42px] px-3 rounded-lg bg-[#070A0F] border border-[#243447] text-xs text-[#F8FAFC]"
                  >
                    <option value="all">All Security</option>
                    <option value="open">Open</option>
                    <option value="legacy">WEP / Legacy</option>
                    <option value="wpa2">WPA2</option>
                    <option value="wpa3">WPA3 / OWE</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (entries.length === 0) return;
                    downloadTextFile(
                      buildBssidInventoryCsv(entries),
                      'platypi_bssid_inventory.csv',
                      'text/csv;charset=utf-8'
                    );
                  }}
                  disabled={entries.length === 0}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold border border-[#243447] bg-[#0A0F16] hover:border-[#22D3EE] disabled:opacity-50 text-[#F8FAFC] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                  Export CSV
                </button>
              </div>

              <div className="overflow-x-auto border border-[#1A2533] rounded-lg">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#0A0F16] text-[#94A3B8] border-b border-[#1A2533]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium">SSID / Name</th>
                      <th className="py-2.5 px-3 font-medium">BSSID / MAC</th>
                      <th className="py-2.5 px-3 font-medium">Channel</th>
                      <th className="py-2.5 px-3 font-medium">Security</th>
                      <th className="py-2.5 px-3 font-medium text-right">RSSI</th>
                      <th className="py-2.5 px-3 font-medium text-right">Seen</th>
                      <th className="py-2.5 px-3 font-medium">Coordinates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151F2C]">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 px-4 text-center font-sans text-[#94A3B8]">
                          No BSSID or BLE inventory records logged yet. Start Survey, pair a node, or import a WiGLE/serial log.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.slice(0, 120).map((entry) => {
                        const tier = classifySignalTier(entry.rssiDbm);
                        const sec = entry.type === 'BLE' ? 'BLE Adv' : classifyBeaconSecurity(entry.authMode).label;
                        return (
                          <tr
                            key={entry.id}
                            className="hover:bg-[#121B27] cursor-pointer"
                            onClick={() => setSelectedMapEntity({ kind: 'entry', data: entry })}
                          >
                            <td className="py-2.5 px-3 text-[#94A3B8]">{entry.type}</td>
                            <td className="py-2.5 px-3 font-sans font-semibold text-[#F8FAFC] max-w-[200px] truncate">
                              {entry.ssid}
                            </td>
                            <td className="py-2.5 px-3 text-[#CBD5E1]">{entry.mac}</td>
                            <td className="py-2.5 px-3 text-[#22D3EE]">{entry.channel}</td>
                            <td className="py-2.5 px-3 text-[#CBD5E1]">{sec}</td>
                            <td
                              className={`py-2.5 px-3 text-right font-semibold ${
                                tier === 'strong'
                                  ? 'text-[#10B981]'
                                  : tier === 'fair'
                                    ? 'text-[#F59E0B]'
                                    : 'text-[#F43F5E]'
                              }`}
                            >
                              {entry.rssiDbm} dBm
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#94A3B8]">{entry.sightings}</td>
                            <td className="py-2.5 px-3 text-[#94A3B8]">
                              {entry.lat.toFixed(5)}, {entry.lon.toFixed(5)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: 802.11 MANAGEMENT FRAME LOG */}
          {activeTab === 'mgmt' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-[#070A0F] border border-[#1E2B3B] p-1 rounded-lg">
                  {(['ALL', 'BEACON', 'PROBE_REQ', 'PROBE_RESP', 'AUTH', 'ASSOC_REQ', 'ACTION', 'DEAUTH_OBS'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMgmtFilter(st)}
                        className={`px-2.5 py-1.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          mgmtFilter === st
                            ? 'bg-[#22D3EE] text-[#041016]'
                            : 'text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {st === 'ALL' ? 'All Frames' : st.replace('_', ' ')}
                      </button>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportDrawer(true)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#243447] text-[#E2E8F0] hover:border-[#22D3EE]"
                >
                  Paste Mgmt Frame Log
                </button>
              </div>

              <div className="overflow-x-auto border border-[#1A2533] rounded-lg">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#0A0F16] text-[#94A3B8] border-b border-[#1A2533]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Time</th>
                      <th className="py-2.5 px-3 font-medium">Subtype</th>
                      <th className="py-2.5 px-3 font-medium">SSID</th>
                      <th className="py-2.5 px-3 font-medium">BSSID</th>
                      <th className="py-2.5 px-3 font-medium">CH / Band</th>
                      <th className="py-2.5 px-3 font-medium">Auth</th>
                      <th className="py-2.5 px-3 font-medium text-right">RSSI</th>
                      <th className="py-2.5 px-3 font-medium">Node</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151F2C]">
                    {filteredMgmtFrames.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 px-4 text-center font-sans text-[#94A3B8]">
                          No passive 802.11 management frames logged yet. Strictly receive-only beacon, probe, auth, and assoc parsing.
                        </td>
                      </tr>
                    ) : (
                      filteredMgmtFrames.slice(0, 120).map((f) => (
                        <tr key={f.id} className="hover:bg-[#121B27]">
                          <td className="py-2 px-3 text-[#94A3B8]">{formatShortTime(f.timestampIso)}</td>
                          <td className="py-2 px-3 text-[#22D3EE]">{f.subtype}</td>
                          <td className="py-2 px-3 font-sans text-[#F8FAFC] max-w-[180px] truncate">{f.ssid}</td>
                          <td className="py-2 px-3 text-[#CBD5E1]">{f.bssid}</td>
                          <td className="py-2 px-3 text-[#94A3B8]">
                            CH {f.channel} · {f.band}
                          </td>
                          <td className="py-2 px-3 text-[#CBD5E1]">{f.authSummary}</td>
                          <td className="py-2 px-3 text-right text-[#10B981]">{f.rssiDbm} dBm</td>
                          <td className="py-2 px-3 font-sans text-[#94A3B8]">{f.nodeLabel}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: BLE ADVERTISEMENT DISCOVERY */}
          {activeTab === 'ble' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                <span>
                  Primary advertising channels 37 (2402 MHz) · 38 (2426 MHz) · 39 (2480 MHz) · Company ID &amp; tracker tagging
                </span>
                <button
                  type="button"
                  onClick={() => setShowImportDrawer(true)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#243447] text-[#E2E8F0] hover:border-[#22D3EE]"
                >
                  Paste PLATYPUS / NPC_BLE Stream
                </button>
              </div>
              <div className="overflow-x-auto border border-[#1A2533] rounded-lg">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#0A0F16] text-[#94A3B8] border-b border-[#1A2533]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Device</th>
                      <th className="py-2.5 px-3 font-medium">MAC</th>
                      <th className="py-2.5 px-3 font-medium">ADV / PHY</th>
                      <th className="py-2.5 px-3 font-medium">Vendor / Role</th>
                      <th className="py-2.5 px-3 font-medium text-right">RSSI</th>
                      <th className="py-2.5 px-3 font-medium text-right">Seen</th>
                      <th className="py-2.5 px-3 font-medium">Node</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151F2C]">
                    {bleAds.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 px-4 text-center font-sans text-[#94A3B8]">
                          No BLE advertisements discovered yet. Connect a Naughty Platypus T114 v2, Biscuit Pro, or Ubertooth One, or tap Scan Now.
                        </td>
                      </tr>
                    ) : (
                      bleAds.slice(0, 120).map((ad) => (
                        <tr key={ad.id} className="hover:bg-[#121B27]">
                          <td className="py-2 px-3 font-sans font-semibold text-[#F8FAFC]">{ad.name}</td>
                          <td className="py-2 px-3 text-[#CBD5E1]">{ad.mac}</td>
                          <td className="py-2 px-3 text-[#F59E0B]">
                            ADV {ad.channel} · {ad.phy}
                          </td>
                          <td className="py-2 px-3 font-sans text-[#CBD5E1]">
                            {ad.vendor} · {ad.classification}
                          </td>
                          <td className="py-2 px-3 text-right text-[#22D3EE]">{ad.rssiDbm} dBm</td>
                          <td className="py-2 px-3 text-right text-[#94A3B8]">{ad.sightings}</td>
                          <td className="py-2 px-3 font-sans text-[#94A3B8]">{ad.nodeLabel}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: MULTI-NODE HARDWARE FLEET (Naughty Platypus + 11 Researched Devices) */}
          {activeTab === 'nodes' && (
            <div className="space-y-6">
              {/* Active Fleet */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">Active Survey Node Fleet</h3>
                    <p className="text-xs text-[#94A3B8]">
                      Pair Naughty Platypus (Heltec T114 v2) over USB-C Serial or Nordic UART BLE, or combine multiple Wi-Fi, BLE, and Kismet survey nodes.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {nodes.map((node) => {
                    const spec = RF_SURVEY_NODE_CATALOG.find((s) => s.id === node.specId);
                    return (
                      <div
                        key={node.instanceId}
                        className={`${subtleBg} border rounded-xl p-4 space-y-3`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-[#F8FAFC] truncate">{node.label}</p>
                            <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                              {node.firmware} · {node.portOrHint}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-mono font-semibold shrink-0 ${
                              node.connected ? 'text-[#10B981]' : node.active ? 'text-[#F59E0B]' : 'text-[#64748B]'
                            }`}
                          >
                            {node.connected ? 'Connected' : node.active ? 'Armed' : 'Paused'}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#94A3B8]">
                          {spec?.chipset || 'Custom RF Node'} · {node.framesLogged} frames · Last {formatShortTime(node.lastSeenIso)}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          {spec?.transports.includes('web-serial') && (
                            <button
                              type="button"
                              onClick={() => void handleConnectSerialNode(node)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#172130] hover:bg-[#1E2E42] border border-[#2C3F56] text-[#F8FAFC]"
                            >
                              <Usb className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                              USB Serial
                            </button>
                          )}
                          {spec?.transports.includes('web-ble-nus') && (
                            <button
                              type="button"
                              onClick={() => void handleConnectBleNusNode(node)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#172130] hover:bg-[#1E2E42] border border-[#2C3F56] text-[#F8FAFC]"
                            >
                              <Bluetooth className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                              BLE NUS
                            </button>
                          )}
                          {spec?.transports.includes('host-api') && (
                            <button
                              type="button"
                              onClick={() => void runLiveSweep()}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#172130] hover:bg-[#1E2E42] border border-[#2C3F56] text-[#F8FAFC]"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                              Poll Host
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setNodes((prev) =>
                                prev.map((n) =>
                                  n.instanceId === node.instanceId ? { ...n, active: !n.active } : n
                                )
                              )
                            }
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#243447] text-[#CBD5E1] hover:text-white"
                          >
                            {node.active ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${node.label}`}
                            onClick={() =>
                              setNodes((prev) => prev.filter((n) => n.instanceId !== node.instanceId))
                            }
                            className="min-h-[40px] w-10 rounded-lg border border-[#243447] text-[#94A3B8] hover:text-[#F43F5E] hover:border-[#F43F5E]/50 flex items-center justify-center ml-auto"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Researched Add-Node Catalog */}
              <div className="space-y-3 border-t border-[#1A2533] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">
                      Add Supported Survey Nodes ({RF_SURVEY_NODE_CATALOG.length} Researched Devices)
                    </h3>
                    <p className="text-xs text-[#94A3B8]">
                      Naughty Platypus (Heltec T114 v2), Biscuit Pro/Ultra, AWOK Dual C5, The Piglet, LILYGO T-Deck Plus / T-Beam, M5Stack Cardputer, Flipper Zero Wi-Fi, Hak5 WiFi Coconut, Pi 5 + Panda PAU0F, and Ubertooth One.
                    </p>
                  </div>
                  <div className="relative min-w-[270px]">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="search"
                      value={nodeFilterQuery}
                      onChange={(e) => setNodeFilterQuery(e.target.value)}
                      placeholder="Search chip, firmware, device..."
                      aria-label="Search supported survey nodes"
                      className="w-full min-h-[42px] pl-9 pr-3 rounded-lg bg-[#070A0F] border border-[#243447] text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredCatalog.map((spec) => (
                    <div
                      key={spec.id}
                      className={`${subtleBg} border rounded-xl p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-semibold text-[#F8FAFC] leading-snug">{spec.name}</h4>
                        </div>
                        <p className="text-[11px] font-mono text-[#22D3EE]">
                          {spec.chipset}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {spec.bands.join(' · ')}{spec.hasIntegratedGps ? ' · Integrated GNSS' : ''}
                        </p>
                        <p className="text-xs text-[#CBD5E1] leading-relaxed">{spec.notes}</p>
                        <p className="text-[11px] font-mono text-[#64748B]">
                          FW: {spec.firmwareOptions.join(' / ')}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`rfs-add-node-${spec.id}`}
                        onClick={() => handleAddCatalogNode(spec)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[#132130] hover:bg-[#22D3EE] hover:text-[#041016] border border-[#243447] text-[#F8FAFC] transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Add Node
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: WiGLE & WARDRIFT UPLOAD HUB */}
          {activeTab === 'upload' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`${subtleBg} border rounded-xl p-4 space-y-2`}>
                  <p className="text-xs font-mono text-[#94A3B8]">WiGLE v1.4 API Status</p>
                  <p className={`text-sm font-semibold ${apiStatus.wigleConfigured ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                    {apiStatus.wigleConfigured
                      ? `Configured (${apiStatus.wigleApiName || 'WiGLE Key Ready'})`
                      : 'Not configured on server yet'}
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Uploads standard WigleWifi-1.4 CSV logs to api.wigle.net/api/v2/file/upload via the local server proxy.
                  </p>
                </div>

                <div className={`${subtleBg} border rounded-xl p-4 space-y-2`}>
                  <p className="text-xs font-mono text-[#94A3B8]">Wardrift API Status</p>
                  <p className={`text-sm font-semibold ${apiStatus.wardriftConfigured ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                    {apiStatus.wardriftConfigured
                      ? `Configured (${apiStatus.wardriftName || apiStatus.wardriftUrlHost || 'Wardrift Ready'})`
                      : 'Not configured on server yet'}
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Exports structured wardrift.passive.v1 JSON observations with route distance and band summaries.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="rfs-upload-wigle"
                  disabled={uploadingProvider !== null}
                  onClick={() => void handleApiUpload('wigle')}
                  className="inline-flex items-center gap-2 min-h-[52px] px-5 py-3 rounded-xl text-sm font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="w-5 h-5" aria-hidden="true" />
                  {uploadingProvider === 'wigle' ? 'Uploading WiGLE...' : 'Upload to WiGLE'}
                </button>

                <button
                  type="button"
                  data-testid="rfs-upload-wardrift"
                  disabled={uploadingProvider !== null}
                  onClick={() => void handleApiUpload('wardrift')}
                  className="inline-flex items-center gap-2 min-h-[52px] px-5 py-3 rounded-xl text-sm font-semibold bg-[#172838] hover:bg-[#1E364B] border border-[#22D3EE]/50 text-[#67E8F9] disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="w-5 h-5" aria-hidden="true" />
                  {uploadingProvider === 'wardrift' ? 'Uploading Wardrift...' : 'Upload to Wardrift'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (entries.length === 0) {
                      setStatusNotice({ tone: 'warn', text: '0 entries to export yet.' });
                      return;
                    }
                    downloadTextFile(
                      buildWardriftPayload({
                        entries,
                        areaName: gpsFix.sourceLabel,
                        adapterName: 'PlatyPi-Mobile-RF-Survey',
                        distanceKm: routeDistanceKm,
                      }),
                      'platypi_rf_survey_wardrift.json',
                      'application/json;charset=utf-8'
                    );
                  }}
                  className="inline-flex items-center gap-2 min-h-[52px] px-4 py-3 rounded-xl text-sm font-semibold border border-[#243447] text-[#F8FAFC] hover:border-[#22D3EE] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                  Wardrift JSON
                </button>

                <button
                  type="button"
                  onClick={() => {
                    downloadTextFile(
                      buildSurveyGeoJson({ entries, waypoints, nodes }),
                      'platypi_rf_survey.geojson',
                      'application/geo+json;charset=utf-8'
                    );
                    setStatusNotice({ tone: 'ok', text: 'Downloaded GeoJSON survey file.' });
                  }}
                  className="inline-flex items-center gap-2 min-h-[52px] px-4 py-3 rounded-xl text-sm font-semibold border border-[#243447] text-[#F8FAFC] hover:border-[#22D3EE] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
                  Survey GeoJSON
                </button>

                {onOpenApiKeysPage && (
                  <button
                    type="button"
                    onClick={onOpenApiKeysPage}
                    className="inline-flex items-center gap-2 min-h-[52px] px-4 py-3 rounded-xl text-sm font-semibold border border-[#243447] text-[#CBD5E1] hover:text-white whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                    Configure API Keys
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
