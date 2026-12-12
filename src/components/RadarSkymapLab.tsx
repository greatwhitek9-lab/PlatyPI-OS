import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Camera,
  Copy,
  Cpu,
  Download,
  FileText,
  Globe,
  KeyRound,
  Layers,
  MapPin,
  Navigation,
  Plane,
  Power,
  Radar,
  Radio,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import {
  AreaId,
  classifyAirspaceZone,
  filterRfContacts,
  GlobalAircraftTrack,
  LocalSkyContact,
  RadarViewMode,
  RfContact,
  SelectedSkymapEntity,
} from '../utils/radarSkymapLogic';
import {
  classifyRealSignalDevice,
  LiveAircraftRecord,
  liveAircraftToGlobalTrack,
  liveAircraftToLocalSkyContact,
  LiveRfDetection,
  liveDetectionToRfContact,
} from '../utils/liveSignalEngine';
import { ContinuousWifiRecord } from '../utils/continuousWifiLogic';
import {
  buildLocalWirelessReport,
  formatUserLocationBadge,
  normalizeUserLocation,
  parseStoredUserLocation,
  USER_LOCATION_STORAGE_KEY,
  UserSensorLocation,
} from '../utils/wardriveCredentialsLogic';
import {
  continuousWifiRecordsToFusedDetections,
  DetectedOsAdapter,
  filterFusedDetectionsBySource,
  FusedGpsFix,
  FusedRfDetection,
  fuseMultiSourceDetections,
  FusionSourceFilter,
  liveDetectionToFusedDetection,
  SENSOR_SOURCE_LABELS,
  summarizeFusionSources,
} from '../utils/sensorFusionEngine';
import { downloadTextFile } from '../utils/browserDownload';
import { RadarSkymapViewport } from './RadarSkymapViewport';
import { SpectrumAnalyzerPanel } from './SpectrumAnalyzerPanel';
import { PassiveWardrivePanel } from './PassiveWardrivePanel';
import { MeshtasticMeshPanel } from './MeshtasticMeshPanel';
import { WardriveRelaySummary } from '../utils/meshtasticMeshLogic';

type RadarSubSection = '3d-spatial' | 'spectrum' | 'wardrive' | 'meshtastic';

interface RadarSkymapLabProps {
  continuousEnabled?: boolean;
  continuousRecords?: ContinuousWifiRecord[];
  continuousSweepCount?: number;
  continuousIntervalSec?: number;
  continuousIsSweeping?: boolean;
  onToggleContinuousEnabled?: () => void;
  onRunContinuousWifiSweep?: () => void;
  onOpenApiKeysPage?: () => void;
  sharedFusedDetections?: FusedRfDetection[];
  activeFusedGps?: FusedGpsFix | null;
  detectedOsAdapters?: DetectedOsAdapter[];
  onIngestFusedDetections?: (incoming: FusedRfDetection[]) => void;
  onUpdateFusedGps?: (fix: FusedGpsFix) => void;
  onUpdateOsAdapters?: (adapters: DetectedOsAdapter[]) => void;
  onEarnGuardedXp?: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => void;
}

// Internal type key used only for legacy child prop compatibility; all coordinates come from userLocation
const LOCAL_SENSOR_AREA_ID: AreaId = 'sydney-harbour';

export const RadarSkymapLab: React.FC<RadarSkymapLabProps> = ({
  continuousEnabled = false,
  continuousRecords = [],
  continuousSweepCount = 0,
  continuousIntervalSec = 10,
  continuousIsSweeping = false,
  onToggleContinuousEnabled,
  onRunContinuousWifiSweep,
  onOpenApiKeysPage,
  sharedFusedDetections = [],
  activeFusedGps = null,
  detectedOsAdapters = [],
  onIngestFusedDetections,
  onUpdateFusedGps,
  onUpdateOsAdapters,
  onEarnGuardedXp,
}) => {
  const [subSection, setSubSection] = useState<RadarSubSection>('3d-spatial');
  const [viewMode, setViewMode] = useState<RadarViewMode>('rf-radar');

  // Anchor on user's real location (saved in localStorage or live GPS — NEVER defaults to Australia)
  const [userLocation, setUserLocation] = useState<UserSensorLocation>(() => {
    try {
      return parseStoredUserLocation(window.localStorage.getItem(USER_LOCATION_STORAGE_KEY));
    } catch {
      return parseStoredUserLocation(null);
    }
  });
  const [latInput, setLatInput] = useState<string>(() =>
    userLocation.lat !== null ? String(userLocation.lat) : ''
  );
  const [lonInput, setLonInput] = useState<string>(() =>
    userLocation.lon !== null ? String(userLocation.lon) : ''
  );
  const [radiusNm, setRadiusNm] = useState<number>(40);

  const [rfFilter, setRfFilter] = useState<'all' | 'wifi-ap' | 'ble-device'>('all');
  const [fusionSourceFilter, setFusionSourceFilter] = useState<FusionSourceFilter>('all');
  const [rfRangeM, setRfRangeM] = useState(180);
  const [skyFilter, setSkyFilter] = useState<'all' | 'drone' | 'helicopter'>('all');
  const [globalFilter, setGlobalFilter] = useState<'all' | 'aircraft' | 'antenna'>('all');

  // STRICTLY REAL SIGNALS ONLY — ZERO EMULATED / FAKE CONTACTS
  const [liveRfDetections, setLiveRfDetections] = useState<LiveRfDetection[]>([]);
  const [liveAreaAircraft, setLiveAreaAircraft] = useState<LiveAircraftRecord[]>([]);
  const [liveGlobalAircraft, setLiveGlobalAircraft] = useState<LiveAircraftRecord[]>([]);
  const [meshRelayedSightings, setMeshRelayedSightings] = useState<WardriveRelaySummary[]>([]);

  const [wifiScanStatus, setWifiScanStatus] = useState<string>(
    'Monitoring local wireless signals across all attached radios (zero emulated devices).'
  );
  const [airspaceStatus, setAirspaceStatus] = useState<string>(
    'Detect your GPS or enter your coordinates to monitor live ADS-B helicopters & aircraft around you.'
  );
  const [scanningWifi, setScanningWifi] = useState(false);
  const [scanningFusion, setScanningFusion] = useState(false);
  const [pollingAirspace, setPollingAirspace] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);

  const [selectedEntity, setSelectedEntity] = useState<SelectedSkymapEntity | null>(null);

  const locationBadge = useMemo(() => formatUserLocationBadge(userLocation), [userLocation]);

  // Persist user's real location across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(USER_LOCATION_STORAGE_KEY, JSON.stringify(userLocation));
    } catch {
      // Ignore storage quota errors
    }
  }, [userLocation]);

  // Sync Radar anchor automatically when a higher-priority Fused GPS fix arrives (e.g. Heltec T114 v2 L76K GNSS or Termux GPS)
  useEffect(() => {
    if (!activeFusedGps) return;
    setUserLocation((prev) => {
      if (
        prev.lat !== null &&
        prev.lon !== null &&
        Math.abs(prev.lat - activeFusedGps.lat) < 0.00001 &&
        Math.abs(prev.lon - activeFusedGps.lon) < 0.00001 &&
        prev.label === activeFusedGps.label
      ) {
        return prev;
      }
      return normalizeUserLocation(
        activeFusedGps.lat,
        activeFusedGps.lon,
        activeFusedGps.source === 'manual' ? 'manual' : 'gps',
        activeFusedGps.label
      );
    });
    setLatInput(String(Number(activeFusedGps.lat.toFixed(6))));
    setLonInput(String(Number(activeFusedGps.lon.toFixed(6))));
  }, [activeFusedGps]);

  // Multi-Source Sensor Fusion: combine Continuous Wi-Fi + Host/USB Wi-Fi & BLE + Heltec T114 v2 Platypus/Companion
  const allFusedDetections: FusedRfDetection[] = useMemo(() => {
    const fromContinuous = continuousWifiRecordsToFusedDetections(
      continuousRecords,
      activeFusedGps
    );
    const fromLocal = liveRfDetections.map((d) =>
      liveDetectionToFusedDetection(d, undefined, undefined, activeFusedGps)
    );
    return fuseMultiSourceDetections(
      fromContinuous,
      [...sharedFusedDetections, ...fromLocal],
      activeFusedGps
    );
  }, [continuousRecords, sharedFusedDetections, liveRfDetections, activeFusedGps]);

  const fusionSummary = useMemo(
    () => summarizeFusionSources(allFusedDetections, detectedOsAdapters),
    [allFusedDetections, detectedOsAdapters]
  );

  const filteredFusedDetections = useMemo(
    () => filterFusedDetectionsBySource(allFusedDetections, fusionSourceFilter),
    [allFusedDetections, fusionSourceFilter]
  );

  const fusedByIdentifier = useMemo(() => {
    const map = new Map<string, FusedRfDetection>();
    for (const det of allFusedDetections) {
      map.set(det.identifier.toUpperCase(), det);
    }
    return map;
  }, [allFusedDetections]);

  const mergedLiveDetections: LiveRfDetection[] = filteredFusedDetections;

  // Convert real fused Wi-Fi/BLE/Drone/Flock/Body-Cam signals using true selected-area coordinates (zero fake bearings)
  const liveRfContacts: RfContact[] = useMemo(() => {
    const maxAreaDistanceM = radiusNm * 1852;
    return mergedLiveDetections
      .map((det) =>
        liveDetectionToRfContact(det, LOCAL_SENSOR_AREA_ID, userLocation.lat, userLocation.lon)
      )
      .filter((c) => !c.hasRealCoordinates || c.distanceM <= maxAreaDistanceM);
  }, [mergedLiveDetections, userLocation.lat, userLocation.lon, radiusNm]);

  const visibleRfContacts = useMemo(
    () => filterRfContacts(liveRfContacts, rfFilter, rfRangeM),
    [liveRfContacts, rfFilter, rfRangeM]
  );

  const wirelessReport = useMemo(
    () => buildLocalWirelessReport(allFusedDetections, userLocation, continuousSweepCount),
    [allFusedDetections, userLocation, continuousSweepCount]
  );

  // Filter strictly to aircraft inside the user's selected area radiusNm
  const filteredAreaAircraft = useMemo(() => {
    const maxDistanceM = radiusNm * 1852;
    return liveAreaAircraft.filter((ac) => ac.distanceM <= maxDistanceM);
  }, [liveAreaAircraft, radiusNm]);

  // Convert real live ADS-B aircraft strictly inside the selected area into true-position 3D contacts
  const liveLocalSkyContacts: LocalSkyContact[] = useMemo(
    () =>
      filteredAreaAircraft
        .slice(0, 48)
        .map((ac) => liveAircraftToLocalSkyContact(ac, LOCAL_SENSOR_AREA_ID, radiusNm)),
    [filteredAreaAircraft, radiusNm]
  );

  const visibleSkyContacts = useMemo(() => {
    return skyFilter === 'all'
      ? liveLocalSkyContacts
      : liveLocalSkyContacts.filter((c) => c.kind === skyFilter);
  }, [liveLocalSkyContacts, skyFilter]);

  const liveGlobalTracks: GlobalAircraftTrack[] = useMemo(() => {
    const maxDistanceM = radiusNm * 1852;
    return liveGlobalAircraft
      .filter((ac) => ac.distanceM <= maxDistanceM)
      .map((ac) => liveAircraftToGlobalTrack(ac));
  }, [liveGlobalAircraft, radiusNm]);

  const visibleAircraft = useMemo(
    () => liveGlobalTracks,
    [liveGlobalTracks]
  );

  // ZERO hardcoded global antenna stations plotted outside/independent of true received data
  const visibleAntennas = useMemo(() => [], []);

  const pollLiveAreaAirspace = useCallback(
    async (lat: number, lon: number, radius: number) => {
      setPollingAirspace(true);
      try {
        const res = await fetch(
          `/api/live/airspace?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&radiusNm=${encodeURIComponent(radius)}`
        );
        const data = (await res.json()) as {
          aircraft?: LiveAircraftRecord[];
          note?: string;
        };
        const maxDistanceM = radius * 1852;
        const list = (Array.isArray(data.aircraft) ? data.aircraft : []).filter(
          (ac) => ac.distanceM <= maxDistanceM
        );
        setLiveAreaAircraft(list);
        setLiveGlobalAircraft(list);
        setAirspaceStatus(
          data.note ||
            `Live ADS-B query returned ${list.length} real aircraft/helicopters inside your ${radius} NM selected area.`
        );
      } catch {
        setLiveAreaAircraft([]);
        setLiveGlobalAircraft([]);
        setAirspaceStatus('Live ADS-B endpoint unreachable (0 aircraft shown — zero simulation).');
      } finally {
        setPollingAirspace(false);
      }
    },
    []
  );

  const pollLiveGlobalAirspace = useCallback(
    async (lat?: number | null, lon?: number | null, radius = 40) => {
      if (lat === null || lat === undefined || lon === null || lon === undefined) {
        setLiveGlobalAircraft([]);
        return;
      }
      try {
        const qs = `?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&radiusNm=${encodeURIComponent(radius)}`;
        const res = await fetch(`/api/live/global-airspace${qs}`);
        const data = (await res.json()) as { aircraft?: LiveAircraftRecord[] };
        const maxDistanceM = radius * 1852;
        const list = (Array.isArray(data.aircraft) ? data.aircraft : []).filter(
          (ac) => ac.distanceM <= maxDistanceM
        );
        setLiveGlobalAircraft(list);
      } catch {
        setLiveGlobalAircraft([]);
      }
    },
    []
  );

  const runLiveFusionScan = useCallback(async () => {
    setScanningFusion(true);
    try {
      const res = await fetch('/api/live/fusion-scan');
      const data = (await res.json()) as {
        adapters?: DetectedOsAdapter[];
        detections?: FusedRfDetection[];
        gpsFix?: {
          lat: number;
          lon: number;
          altitudeM?: number | null;
          accuracyM?: number | null;
          source?: string;
          label?: string;
        } | null;
        gps?: {
          lat: number;
          lon: number;
          altitudeM?: number | null;
          accuracyM?: number | null;
          source?: string;
          label?: string;
        } | null;
        note?: string;
      };

      const adapters = Array.isArray(data.adapters) ? data.adapters : [];
      onUpdateOsAdapters?.(adapters);

      let latestGps = activeFusedGps;
      const incomingGps = data.gpsFix ?? data.gps ?? null;
      if (incomingGps && Number.isFinite(incomingGps.lat) && Number.isFinite(incomingGps.lon)) {
        const gpsFix: FusedGpsFix = {
          lat: incomingGps.lat,
          lon: incomingGps.lon,
          altitudeM: incomingGps.altitudeM ?? null,
          accuracyM: incomingGps.accuracyM ?? null,
          satellites: null,
          source: 'phone-internal-gps',
          label: incomingGps.label || 'Phone / Host Internal GPS',
          updatedAtIso: new Date().toISOString(),
        };
        latestGps = gpsFix;
        onUpdateFusedGps?.(gpsFix);
      }

      const rawDetections = Array.isArray(data.detections) ? data.detections : [];
      const normalizedFused = rawDetections.map((item) =>
        'primarySource' in item && Array.isArray(item.sources)
          ? item
          : liveDetectionToFusedDetection(item, undefined, undefined, latestGps)
      );
      if (normalizedFused.length > 0) {
        onIngestFusedDetections?.(normalizedFused);
      }

      setWifiScanStatus(
        data.note ||
          `Multi-adapter fusion scan inspected ${adapters.length} radio(s) and fused ${normalizedFused.length} live detection(s).`
      );
      if (normalizedFused.length > 0 || adapters.length > 0) {
        onEarnGuardedXp?.(
          'radar:multi-adapter-fusion',
          16,
          'cooldown',
          `Ran Multi-Adapter Sensor Fusion sweep across ${adapters.length} detected radio(s) (+16 XP).`,
          45_000
        );
      }
    } catch {
      setWifiScanStatus('Multi-adapter fusion route unreachable (local server check required).');
    } finally {
      setScanningFusion(false);
    }
  }, [activeFusedGps, onEarnGuardedXp, onIngestFusedDetections, onUpdateFusedGps, onUpdateOsAdapters]);

  const runLiveHostWifiScan = useCallback(async () => {
    setScanningWifi(true);
    try {
      if (onRunContinuousWifiSweep) {
        onRunContinuousWifiSweep();
      }
      const res = await fetch('/api/live/wifi-scan');
      const data = (await res.json()) as {
        detections?: LiveRfDetection[];
        note?: string;
      };
      const detections = Array.isArray(data.detections) ? data.detections : [];
      setLiveRfDetections((prev) => {
        const nonWifi = prev.filter((item) => item.source !== 'os-wifi-scan');
        return [...detections, ...nonWifi];
      });
      if (detections.length > 0 && onIngestFusedDetections) {
        onIngestFusedDetections(
          detections.map((d) =>
            liveDetectionToFusedDetection(d, undefined, undefined, activeFusedGps)
          )
        );
      }
      setWifiScanStatus(
        data.note || `Live Wi-Fi scan detected ${detections.length} nearby access points around you.`
      );
      if (detections.length > 0) {
        onEarnGuardedXp?.(
          'radar:live-wifi-scan',
          14,
          'cooldown',
          `Detected ${detections.length} real nearby wireless signals (+14 XP).`,
          45_000
        );
      }
    } catch {
      setWifiScanStatus('Could not reach host Wi-Fi scan route.');
    } finally {
      setScanningWifi(false);
    }
  }, [activeFusedGps, onEarnGuardedXp, onIngestFusedDetections, onRunContinuousWifiSweep]);

  const handleScanAuthorizedWebBle = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (options: {
          acceptAllDevices: boolean;
          optionalServices: string[];
        }) => Promise<{ id: string; name?: string }>;
      };
    };

    if (!nav.bluetooth) {
      setWifiScanStatus(
        'Web Bluetooth is unavailable in this preview context. Run locally on Chrome/Edge or connect your Heltec T114 v2 over USB-C / OTG for live BLE fusion.'
      );
      return;
    }

    try {
      const dev = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['0000fffa-0000-1000-8000-00805f9b34fb', 'battery_service'],
      });
      const label = dev.name || 'Unnamed Live BLE Device';
      const classified = classifyRealSignalDevice({
        transport: 'BLE',
        nameOrSsid: label,
        mac: dev.id,
      });
      const entry: LiveRfDetection = {
        id: `live-ble-${dev.id}`,
        transport: 'BLE',
        category: classified.category,
        label,
        identifier: dev.id.toUpperCase(),
        vendor: classified.vendorHint,
        band: 'BLE 2.4 GHz',
        channelOrUuid: 'Authorized WebBLE',
        securityOrClass: classified.matchedSignature || 'Live BLE Peripheral',
        rssiDbm: 0,
        matchedSignature: classified.matchedSignature,
        source: 'web-bluetooth',
        observedAtIso: new Date().toISOString(),
      };
      setLiveRfDetections((prev) => [entry, ...prev.filter((d) => d.id !== entry.id)]);
      onIngestFusedDetections?.([
        liveDetectionToFusedDetection(
          entry,
          'host-internal-ble',
          'Phone / Host Internal BLE',
          activeFusedGps
        ),
      ]);
      setWifiScanStatus(`Detected & fused real BLE signal "${label}" (${classified.category}) around you (WebBLE does not expose RSSI).`);
    } catch {
      setWifiScanStatus('Authorized BLE scan cancelled or blocked in embedded preview.');
    }
  };

  const applyUserCoordinates = useCallback(
    (lat: number, lon: number, source: 'gps' | 'manual', label: string, accuracyM: number | null = null) => {
      const next = normalizeUserLocation(lat, lon, source, label);
      setUserLocation(next);
      if (next.lat !== null && next.lon !== null) {
        setLatInput(String(next.lat));
        setLonInput(String(next.lon));
        onUpdateFusedGps?.({
          lat: next.lat,
          lon: next.lon,
          altitudeM: null,
          accuracyM,
          satellites: null,
          source: source === 'gps' ? 'phone-internal-gps' : 'manual',
          label,
          updatedAtIso: new Date().toISOString(),
        });
        void pollLiveAreaAirspace(next.lat, next.lon, radiusNm);
        void pollLiveGlobalAirspace(next.lat, next.lon, radiusNm);
      }
    },
    [onUpdateFusedGps, pollLiveAreaAirspace, pollLiveGlobalAirspace, radiusNm]
  );

  const handleUseMyRealGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setAirspaceStatus(
        'Browser geolocation unavailable here; type your latitude & longitude and click Set My Location.'
      );
      return;
    }
    setAirspaceStatus('Requesting your device GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyUserCoordinates(
          pos.coords.latitude,
          pos.coords.longitude,
          'gps',
          'Phone / Device Live GPS',
          Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null
        );
      },
      () => {
        setAirspaceStatus(
          'Browser GPS unavailable or blocked; type your latitude & longitude above or stream Heltec T114 v2 L76K GNSS.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [applyUserCoordinates]);

  const handleApplyManualCoords = () => {
    const parsedLat = Number(latInput);
    const parsedLon = Number(lonInput);
    if (
      !latInput.trim() ||
      !lonInput.trim() ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLon) ||
      Math.abs(parsedLat) > 90 ||
      Math.abs(parsedLon) > 180
    ) {
      setAirspaceStatus('Enter valid Latitude (-90 to 90) and Longitude (-180 to 180) coordinates.');
      return;
    }
    applyUserCoordinates(parsedLat, parsedLon, 'manual', 'Manual Coordinates');
  };

  // On mount: scan nearby local Wi-Fi adapter and poll airspace ONLY if a real area is selected (never global random data)
  useEffect(() => {
    void runLiveHostWifiScan();

    if (userLocation.lat !== null && userLocation.lon !== null) {
      void pollLiveAreaAirspace(userLocation.lat, userLocation.lon, radiusNm);
      void pollLiveGlobalAirspace(userLocation.lat, userLocation.lon, radiusNm);
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyUserCoordinates(pos.coords.latitude, pos.coords.longitude, 'gps', 'My Live GPS');
        },
        () => {
          setAirspaceStatus(
            'Select your area (click "Use My Real GPS" or enter Lat/Lon + Radius) to receive and plot true live data strictly for that area.'
          );
        },
        { enableHighAccuracy: false, timeout: 5000 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeSwitch = (nextMode: RadarViewMode) => {
    setViewMode(nextMode);
    setSelectedEntity(null);
    if (
      nextMode === 'global-skymap' &&
      liveGlobalAircraft.length === 0 &&
      userLocation.lat !== null &&
      userLocation.lon !== null
    ) {
      void pollLiveGlobalAirspace(userLocation.lat, userLocation.lon, radiusNm);
    }
    onEarnGuardedXp?.(
      `radar:mode:${nextMode}`,
      10,
      'one-time',
      `Explored 3D ${nextMode} real-signal view (+10 XP one-time).`
    );
  };

  const handleAddMeshRelayedSighting = (sighting: WardriveRelaySummary) => {
    setMeshRelayedSightings((prev) => [sighting, ...prev].slice(0, 30));
  };

  const handleCopyWirelessReport = async () => {
    try {
      await navigator.clipboard.writeText(wirelessReport.textSummary);
      setReportCopied(true);
      window.setTimeout(() => setReportCopied(false), 2000);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  const handleDownloadWirelessReport = () => {
    downloadTextFile(
      wirelessReport.textSummary,
      'platypi_local_wireless_report.txt',
      'text/plain;charset=utf-8'
    );
  };

  return (
    <section
      aria-label="User-Centered Live Wireless Radar, Skymaps, SDR Spectrum, Wardrive and Meshtastic Mesh"
      className="space-y-6"
    >
      {/* Header & Top Sub-Workspace Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[#E65C2E]">
            Centered Around You · 100% Real Nearby Wireless Signals · Zero Emulation
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F8FAFC]">
            Live Wireless Radar, Skymap, SDR &amp; Mesh Command
          </h1>
          <p className="text-sm text-[#9FB0C3] max-w-3xl">
            Monitors, reports, and plots real wireless signals around your position—Wi-Fi APs, open/captive hotspots, BLE beacons, Remote ID drones, Flock/ALPR &amp; body-cam signatures, and live ADS-B helicopters &amp; flights around your real GPS coordinates.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 bg-[#11161D] border border-[#24303D] p-1 rounded-xl self-start lg:self-auto shrink-0">
          {(
            [
              ['3d-spatial', '3D Radar & Skymaps', Radar],
              ['spectrum', 'HackRF / RTL-SDR', Activity],
              ['wardrive', 'Passive Wardrive', Navigation],
              ['meshtastic', 'Meshtastic Mesh', Radio],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubSection(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subSection === id
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-VIEW 1: User-Centered Real-Signal 3D Radar, Live Drone/Heli Skymap & Global Earth Skymap */}
      {subSection === '3d-spatial' && (
        <div className="space-y-5">
          {/* User Location & Continuous Wireless Monitor Control Strip */}
          <div
            data-testid="live-signal-controls"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Left: User's Real Location Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseMyRealGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  Use My Real GPS
                </button>

                <label className="inline-flex items-center gap-1 font-mono text-[#CBD5E1]">
                  Lat:
                  <input
                    type="number"
                    step="0.001"
                    placeholder="Your Lat"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className="w-24 px-2 py-1 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#5B6E82]"
                  />
                </label>

                <label className="inline-flex items-center gap-1 font-mono text-[#CBD5E1]">
                  Lon:
                  <input
                    type="number"
                    step="0.001"
                    placeholder="Your Lon"
                    value={lonInput}
                    onChange={(e) => setLonInput(e.target.value)}
                    className="w-24 px-2 py-1 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#5B6E82]"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleApplyManualCoords}
                  className="px-2.5 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
                >
                  Set Location
                </button>

                <label className="inline-flex items-center gap-1 font-mono text-[#CBD5E1]">
                  Radius:
                  <input
                    type="number"
                    min={5}
                    max={150}
                    value={radiusNm}
                    onChange={(e) =>
                      setRadiusNm(Math.max(5, Math.min(150, Number(e.target.value) || 40)))
                    }
                    className="w-14 px-2 py-1 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
                  />
                  NM
                </label>
              </div>

              {/* Right: Continuous Wireless Monitor + On-Demand Scan Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {onToggleContinuousEnabled && (
                  <button
                    type="button"
                    data-testid="radar-continuous-monitor-toggle"
                    onClick={onToggleContinuousEnabled}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                      continuousEnabled
                        ? 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217]'
                        : 'bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/50 text-[#5EEAD4]'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    {continuousEnabled
                      ? `Continuous Monitor ON (${continuousIntervalSec}s)`
                      : 'Start Continuous Radar Monitor'}
                  </button>
                )}

                <button
                  type="button"
                  data-testid="radar-fusion-scan-all"
                  disabled={scanningFusion}
                  onClick={() => void runLiveFusionScan()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#0B1C1B] hover:bg-[#102B29] border border-[#14B8A6]/60 text-[#5EEAD4] disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  {scanningFusion ? 'Scanning All Radios...' : 'Scan All Attached Adapters'}
                </button>

                <button
                  type="button"
                  disabled={scanningWifi || continuousIsSweeping}
                  onClick={() => void runLiveHostWifiScan()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#14B8A6] disabled:opacity-50"
                >
                  <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                  {scanningWifi || continuousIsSweeping ? 'Sweeping Wireless...' : 'Sweep Wireless Now'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleScanAuthorizedWebBle()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#38BDF8]"
                >
                  <Bluetooth className="w-3.5 h-3.5" aria-hidden="true" />
                  Scan Live BLE
                </button>

                <button
                  type="button"
                  disabled={pollingAirspace || userLocation.lat === null || userLocation.lon === null}
                  onClick={() => {
                    if (userLocation.lat !== null && userLocation.lon !== null) {
                      void pollLiveAreaAirspace(userLocation.lat, userLocation.lon, radiusNm);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F59E0B] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${pollingAirspace ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {pollingAirspace ? 'Polling ADS-B...' : 'Poll Local Airspace'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
              <p className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1]">
                Local Wireless Monitor:{' '}
                <span className="text-[#14B8A6]">{wifiScanStatus}</span>
              </p>
              <p className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1]">
                Local Airspace (ADS-B):{' '}
                <span className="text-[#F59E0B]">{airspaceStatus}</span>
              </p>
            </div>
          </div>

          {/* Multi-Source Sensor Fusion Hub (Phone/Host Internal + External USB Wi-Fi/BLE + Heltec T114 v2 Platypus/Companion) */}
          <div
            data-testid="sensor-fusion-hub"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-3 text-xs"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                    Multi-Source Sensor Fusion Bus
                  </h2>
                  <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
                    {fusionSummary.totalUnique} unique · {fusionSummary.multiAdapterCorrelated} multi-radio
                  </span>
                </div>
                <p className="text-[11px] text-[#9FB0C3]">
                  Combines phone/host internal Wi-Fi, BLE &amp; GPS with attached USB Wi-Fi adapters, USB BLE dongles, and Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0B0F14] border border-[#222D3A] shrink-0">
                {(
                  [
                    ['all', 'All Sources'],
                    ['phone-internal', 'Phone Internal'],
                    ['usb-adapters', 'USB Adapters'],
                    ['heltec-t114', 'Heltec T114 v2'],
                    ['multi-source', 'Multi-Radio (2+)'],
                  ] as const
                ).map(([filterId, label]) => (
                  <button
                    key={filterId}
                    type="button"
                    data-testid={`fusion-filter-${filterId}`}
                    onClick={() => setFusionSourceFilter(filterId)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      fusionSourceFilter === filterId
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono text-[11px]">
              <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <span className="text-[#8A9DB2] block">Phone / Host Radios</span>
                <span className="text-sm font-bold text-[#F8FAFC] tabular-nums">
                  {fusionSummary.phoneInternalCount}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <span className="text-[#8A9DB2] block">USB Wi-Fi / BLE</span>
                <span className="text-sm font-bold text-[#38BDF8] tabular-nums">
                  {fusionSummary.usbWifiCount + fusionSummary.usbBleDongleCount}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#14B8A6]/40">
                <span className="text-[#8A9DB2] block">Heltec T114 v2</span>
                <span className="text-sm font-bold text-[#5EEAD4] tabular-nums">
                  {fusionSummary.heltecT114Count}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <span className="text-[#8A9DB2] block">Correlated (2+ Radios)</span>
                <span className="text-sm font-bold text-[#F59E0B] tabular-nums">
                  {fusionSummary.multiAdapterCorrelated}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] col-span-2 sm:col-span-1">
                <span className="text-[#8A9DB2] block">Active Fused GPS</span>
                <span className="text-[11px] font-semibold text-[#4ADE80] block truncate mt-0.5 tabular-nums">
                  {activeFusedGps
                    ? `${activeFusedGps.lat.toFixed(3)}, ${activeFusedGps.lon.toFixed(3)}`
                    : userLocation.lat !== null && userLocation.lon !== null
                      ? `${userLocation.lat.toFixed(3)}, ${userLocation.lon.toFixed(3)}`
                      : 'Awaiting GPS'}
                </span>
                <span className="text-[10px] text-[#8A9DB2] block truncate">
                  {activeFusedGps
                    ? activeFusedGps.label
                    : userLocation.lat !== null
                      ? userLocation.label
                      : 'Phone GPS / T114 L76K'}
                </span>
              </div>
            </div>

            {detectedOsAdapters.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-mono">
                <span className="text-[#8A9DB2]">Detected OS Radios:</span>
                {detectedOsAdapters.map((adapter) => (
                  <span
                    key={adapter.id}
                    className="px-2 py-0.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#CBD5E1]"
                  >
                    {adapter.name} ({adapter.interfaceOrPort})
                  </span>
                ))}
              </div>
            )}
          </div>

          <RadarSkymapViewport
            mode={viewMode}
            userLat={userLocation.lat}
            userLon={userLocation.lon}
            locationBadge={locationBadge}
            continuousMonitoringActive={continuousEnabled}
            rfContacts={visibleRfContacts}
            rfRangeM={rfRangeM}
            skyContacts={visibleSkyContacts}
            aircraftTracks={visibleAircraft}
            antennaSites={visibleAntennas}
            selectedEntity={selectedEntity}
            onSelectEntity={setSelectedEntity}
            onChangeMode={handleModeSwitch}
            rfFilter={rfFilter}
            onChangeRfFilter={setRfFilter}
            onChangeRfRangeM={setRfRangeM}
            skyFilter={skyFilter}
            onChangeSkyFilter={setSkyFilter}
            globalFilter={globalFilter}
            onChangeGlobalFilter={setGlobalFilter}
          />

          {/* Live Wireless Signal Report Strip Around the User */}
          <div
            data-testid="local-wireless-report"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222D3A] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  Live Wireless Signal Report · {locationBadge}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => void handleCopyWirelessReport()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
                >
                  <Copy className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  {reportCopied ? 'Report Copied' : 'Copy Signal Report'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadWirelessReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#5EEAD4]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export .txt Report
                </button>
                {onOpenApiKeysPage && (
                  <button
                    type="button"
                    onClick={onOpenApiKeysPage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#FDBA74]"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                    WiGLE / Wardrift Keys
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono">
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <p className="text-[11px] text-[#8A9DB2]">Plotted Around You</p>
                <p className="text-base font-bold text-[#F8FAFC] mt-0.5 tabular-nums">
                  {wirelessReport.totalSignals}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <p className="text-[11px] text-[#8A9DB2]">Wi-Fi / BLE</p>
                <p className="text-base font-bold text-[#14B8A6] mt-0.5 tabular-nums">
                  {wirelessReport.wifiCount} / {wirelessReport.bleCount}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <p className="text-[11px] text-[#8A9DB2]">Open / Captive</p>
                <p className="text-base font-bold text-[#F59E0B] mt-0.5 tabular-nums">
                  {wirelessReport.openOrCaptiveCount}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
                <p className="text-[11px] text-[#8A9DB2]">Cameras / Drones</p>
                <p className="text-base font-bold text-[#E65C2E] mt-0.5 tabular-nums">
                  {wirelessReport.camerasAndDronesCount}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] col-span-2 sm:col-span-1">
                <p className="text-[11px] text-[#8A9DB2]">Strongest Signal</p>
                <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                  {wirelessReport.strongestSignal
                    ? `${wirelessReport.strongestSignal.label} (${wirelessReport.strongestSignal.rssiDbm} dBm)`
                    : 'Awaiting live RF'}
                </p>
              </div>
            </div>
          </div>

          {/* Below-Viewport Telemetry Inspector & Real Signal Directory */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              data-testid="radar-target-inspector"
              className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#222D3A] pb-3">
                <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  Selected Live Signal Telemetry
                </h2>
                <span className="font-mono text-[11px] text-[#14B8A6]">
                  {userLocation.lat !== null && userLocation.lon !== null
                    ? `${userLocation.lat.toFixed(3)}, ${userLocation.lon.toFixed(3)}`
                    : 'Local Sensor'}
                </span>
              </div>

              {!selectedEntity && (
                <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2 text-xs text-[#9FB0C3]">
                  <p className="font-semibold text-[#F8FAFC]">
                    No live contact selected (Zero-Emulation Mode)
                  </p>
                  <p>
                    Click any real Wi-Fi AP, captive hotspot, BLE beacon, Remote ID drone, Flock/ALPR camera, body-cam telemetry, or live ADS-B flight plotted around you to inspect its raw signal details.
                  </p>
                </div>
              )}

              {selectedEntity?.mode === 'rf-radar' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F8FAFC]">
                      {selectedEntity.contact.kind === 'wifi-ap' ? (
                        <Wifi className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                      ) : (
                        <Bluetooth className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                      )}
                      {selectedEntity.contact.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#F59E0B]">
                      {selectedEntity.contact.securityOrClass}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">BSSID / MAC</dt>
                      <dd className="text-[#F8FAFC] mt-0.5 break-all">
                        {selectedEntity.contact.identifier}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Measured RSSI / Range</dt>
                      <dd className="text-[#14B8A6] mt-0.5">
                        {selectedEntity.contact.rssiMeasured === false
                          ? 'RSSI N/A (WebBLE)'
                          : `${selectedEntity.contact.rssiDbm} dBm · ${selectedEntity.contact.distanceM} m`}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Band / Channel</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.band} · {selectedEntity.contact.channelOrUuid}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Signature / Vendor</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">{selectedEntity.contact.vendor}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {selectedEntity?.mode === 'drone-heli' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F8FAFC]">
                      <Plane className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                      {selectedEntity.contact.callsign}
                    </span>
                    <span className="font-mono text-[11px] text-[#14B8A6]">
                      {selectedEntity.contact.protocol}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Airframe / ICAO Hex</dt>
                      <dd className="text-[#F8FAFC] mt-0.5">{selectedEntity.contact.model}</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Altitude / Ground Speed</dt>
                      <dd className="text-[#F59E0B] mt-0.5">
                        {selectedEntity.contact.altitudeFt} ft · {selectedEntity.contact.speedKnots} kt
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Track Heading</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">{selectedEntity.contact.headingDeg}°</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Squawk &amp; Distance</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.operatorOrSquadron}
                      </dd>
                    </div>
                  </dl>

                  {(() => {
                    const zone = classifyAirspaceZone(
                      selectedEntity.contact.altitudeFt,
                      selectedEntity.contact.orbitRadiusM
                    );
                    return (
                      <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-0.5">
                        <p className="font-mono text-[11px] text-[#E65C2E]">{zone.band}</p>
                        <p className="text-[11px] text-[#9FB0C3]">{zone.advisory}</p>
                      </div>
                    );
                  })()}
                </div>
              )}

              {selectedEntity?.mode === 'global-skymap' && selectedEntity.kind === 'aircraft' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F8FAFC]">
                      <Globe className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                      {selectedEntity.contact.callsign}
                    </span>
                    <span className="font-mono text-[11px] text-[#F59E0B]">
                      Squawk {selectedEntity.contact.squawk}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Feed / Airframe</dt>
                      <dd className="text-[#F8FAFC] mt-0.5">{selectedEntity.contact.aircraftType}</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Altitude / Speed</dt>
                      <dd className="text-[#14B8A6] mt-0.5">
                        {selectedEntity.contact.cruiseAltitudeFt} ft ·{' '}
                        {selectedEntity.contact.groundSpeedKnots} kt
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A] col-span-2">
                      <dt className="text-[#8A9DB2]">Live Position &amp; Heading</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.originCity} · {selectedEntity.contact.destCode}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {selectedEntity?.mode === 'global-skymap' && selectedEntity.kind === 'antenna' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F8FAFC]">
                      <Radio className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                      {selectedEntity.contact.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#38BDF8]">
                      {selectedEntity.contact.category}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Frequency Band</dt>
                      <dd className="text-[#14B8A6] mt-0.5">{selectedEntity.contact.frequencyBand}</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Height / Footprint</dt>
                      <dd className="text-[#F8FAFC] mt-0.5">
                        {selectedEntity.contact.towerHeightM} m · {selectedEntity.contact.coverageKm} km
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Passive Hardware Signature Coverage Note */}
              <div className="pt-3 border-t border-[#222D3A] text-[11px] text-[#9FB0C3] flex items-start gap-2">
                <Camera className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Passive OUI/UUID Signature Engine active around you: flags genuine{' '}
                  <strong className="text-[#EDF2F7]">
                    Flock/ALPR cameras, Axon/Motorola body-cams, IP cameras, and ASTM F3411 Remote ID drones
                  </strong>{' '}
                  detected by your local Wi-Fi adapter, Heltec T114, or RTL-SDR/HackRF ({wirelessReport.camerasAndDronesCount} flagged).
                </span>
              </div>
            </div>

            {/* Interactive Real-Signal Contact Directory */}
            <div className="lg:col-span-7 bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  {viewMode === 'rf-radar'
                    ? `Live Wireless Signals Around You (${visibleRfContacts.length})`
                    : viewMode === 'drone-heli'
                      ? `Live Selected-Area Helicopters, Aircraft & ADS-B UAS (${visibleSkyContacts.length})`
                      : `Live Selected-Area Earth Skymap Flights (${visibleAircraft.length})`}
                </h2>
                <span className="text-[11px] font-mono text-[#4ADE80]">Selected Area · True Signals Only</span>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#1A222D] border border-[#222D3A] rounded-lg bg-[#0B0F14]">
                {viewMode === 'rf-radar' &&
                  (visibleRfContacts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                      <p className="font-semibold text-[#CBD5E1]">
                        0 live local wireless signals detected in this host context yet.
                      </p>
                      <p>
                        Turn ON Continuous Radar Monitor or run PlatyPi locally on your Windows/Linux/Pi 5 device with Wi-Fi, BLE, or Heltec T114 connected to plot every nearby wireless signal around you here.
                      </p>
                    </div>
                  ) : (
                    visibleRfContacts.map((c) => {
                      const active =
                        selectedEntity?.mode === 'rf-radar' && selectedEntity.contact.id === c.id;
                      const fusedMeta = fusedByIdentifier.get(c.identifier.toUpperCase());
                      const sourceSummary = fusedMeta
                        ? fusedMeta.sources.length >= 2
                          ? `${fusedMeta.sources.length} Radios · ${fusedMeta.sources
                              .map((s) => SENSOR_SOURCE_LABELS[s])
                              .join(' + ')}`
                          : SENSOR_SOURCE_LABELS[fusedMeta.primarySource]
                        : null;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedEntity({ mode: 'rf-radar', contact: c })}
                          className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                            active ? 'bg-[#162632] text-white' : 'hover:bg-[#121A24] text-[#CBD5E1]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              <span
                                className={`font-mono text-[10px] mr-2 ${
                                  c.kind === 'wifi-ap' ? 'text-[#14B8A6]' : 'text-[#38BDF8]'
                                }`}
                              >
                                {c.kind === 'wifi-ap' ? 'WIFI' : 'BLE'}
                              </span>
                              {c.label}
                            </p>
                            <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                              {c.identifier} · {c.securityOrClass} · {c.band}
                            </p>
                            {sourceSummary && (
                              <p className="font-mono text-[10px] text-[#5EEAD4] truncate mt-0.5">
                                Source: {sourceSummary}
                              </p>
                            )}
                          </div>
                          <div className="text-right font-mono text-[11px] shrink-0 tabular-nums">
                            <p className="text-[#F59E0B]">
                              {c.rssiMeasured === false ? 'RSSI N/A' : `${c.rssiDbm} dBm`}
                            </p>
                            <p className="text-[#8A9DB2]">
                              {c.hasRealCoordinates
                                ? `${c.distanceM} m · ${c.azimuthDeg}°`
                                : c.rssiMeasured === false
                                  ? 'No GPS fix'
                                  : `~${c.distanceM} m (no bearing)`}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  ))}

                {viewMode === 'drone-heli' &&
                  (visibleSkyContacts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                      <p className="font-semibold text-[#CBD5E1]">
                        {userLocation.lat === null
                          ? 'Set your GPS or Lat/Lon above to monitor live helicopters & aircraft around you.'
                          : `0 live aircraft or helicopters currently reported inside ${radiusNm} NM of your location.`}
                      </p>
                      <p>
                        Click Use My Real GPS or enter your coordinates and click Poll Local Airspace (or connect RTL-SDR dump1090). No emulated helicopters are generated.
                      </p>
                    </div>
                  ) : (
                    visibleSkyContacts.map((c) => {
                      const active =
                        selectedEntity?.mode === 'drone-heli' && selectedEntity.contact.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedEntity({ mode: 'drone-heli', contact: c })}
                          className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                            active ? 'bg-[#162632] text-white' : 'hover:bg-[#121A24] text-[#CBD5E1]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              <span className="font-mono text-[10px] mr-2 text-[#E65C2E]">
                                {c.kind === 'drone' ? 'UAS' : 'LIVE ADS-B'}
                              </span>
                              {c.callsign} · {c.model}
                            </p>
                            <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                              {c.operatorOrSquadron}
                            </p>
                          </div>
                          <div className="text-right font-mono text-[11px] shrink-0 tabular-nums">
                            <p className="text-[#F59E0B]">{c.altitudeFt} ft</p>
                            <p className="text-[#8A9DB2]">{c.speedKnots} kt</p>
                          </div>
                        </button>
                      );
                    })
                  ))}

                {viewMode === 'global-skymap' &&
                  (visibleAircraft.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                      <p className="font-semibold text-[#CBD5E1]">
                        {userLocation.lat === null
                          ? 'Select an area (GPS or Lat/Lon + Radius) to receive and plot live ADS-B aircraft for that area.'
                          : `0 live ADS-B aircraft currently reported inside ${radiusNm} NM of your selected area.`}
                      </p>
                      <p>
                        Zero hardcoded global stations or out-of-area flights are plotted. Every marker reflects true live telemetry from your selected area only.
                      </p>
                    </div>
                  ) : (
                    visibleAircraft.map((ac) => {
                      const active =
                        selectedEntity?.mode === 'global-skymap' &&
                        selectedEntity.kind === 'aircraft' &&
                        selectedEntity.contact.id === ac.id;
                      return (
                        <button
                          key={ac.id}
                          type="button"
                          onClick={() =>
                            setSelectedEntity({
                              mode: 'global-skymap',
                              kind: 'aircraft',
                              contact: ac,
                            })
                          }
                          className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                            active ? 'bg-[#162632] text-white' : 'hover:bg-[#121A24] text-[#CBD5E1]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              <span className="font-mono text-[10px] mr-2 text-[#14B8A6]">
                                LIVE FLIGHT
                              </span>
                              {ac.callsign} · {ac.aircraftType}
                            </p>
                            <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                              {ac.originCity} · {ac.destCode}
                            </p>
                          </div>
                          <div className="text-right font-mono text-[11px] shrink-0 tabular-nums">
                            <p className="text-[#F59E0B]">
                              FL{Math.round(ac.cruiseAltitudeFt / 100)}
                            </p>
                            <p className="text-[#8A9DB2]">{ac.groundSpeedKnots} kt</p>
                          </div>
                        </button>
                      );
                    })
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: Live HackRF One & RTL-SDR Hardware Spectrum Analyzer */}
      {subSection === 'spectrum' && (
        <SpectrumAnalyzerPanel
          areaNoiseFloorOffsetDb={0}
          onLogBandDiscovery={(bandId, label) =>
            onEarnGuardedXp?.(
              `spectrum:band:${bandId}`,
              8,
              'one-time',
              `Captured live ${label} RF spectrum sweep (+8 XP one-time).`
            )
          }
        />
      )}

      {/* SUB-VIEW 3: Zero-Emulation Passive Mobile Wardrive */}
      {subSection === 'wardrive' && (
        <PassiveWardrivePanel
          areaId={LOCAL_SENSOR_AREA_ID}
          areaRfContacts={liveRfContacts}
          userLocation={userLocation}
          onRelayToMeshtastic={(sighting) => {
            handleAddMeshRelayedSighting(sighting);
          }}
          onOpenMeshtasticTab={() => setSubSection('meshtastic')}
          onOpenApiKeysPage={onOpenApiKeysPage}
          onEarnWardriveXp={(rewardKey, amount, reason) =>
            onEarnGuardedXp?.(rewardKey, amount, 'one-time', reason)
          }
        />
      )}

      {/* SUB-VIEW 4: Heltec T114 Onboard Meshtastic LoRa Mesh & Wardrive Relay */}
      {subSection === 'meshtastic' && (
        <MeshtasticMeshPanel
          areaId={LOCAL_SENSOR_AREA_ID}
          areaRfContacts={liveRfContacts}
          userLocation={userLocation}
          externalRelayedSightings={meshRelayedSightings}
          onAddRelayedSighting={handleAddMeshRelayedSighting}
          onEarnMeshXp={onEarnGuardedXp}
        />
      )}
    </section>
  );
};
