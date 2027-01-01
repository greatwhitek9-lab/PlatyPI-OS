import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Camera,
  Compass,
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
  Satellite,
  Volume2,
  Wifi,
} from 'lucide-react';
import {
  assessRadarContactsWarningLevel,
  playSoundCue,
  shouldEmitRadarWarningPulse,
} from '../utils/soundEffectsEngine';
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
import {
  ContinuousWifiRecord,
  filterContinuousRecordsByBands,
  summarizeWifiBandCounts,
  WIFI_BAND_ORDER,
  WIFI_BAND_SPECS,
  WifiBandId,
} from '../utils/continuousWifiLogic';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';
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
import { RadarTelemetryChartsPanel } from './RadarTelemetryChartsPanel';
import { SpectrumAnalyzerPanel } from './SpectrumAnalyzerPanel';
import { PassiveWardrivePanel } from './PassiveWardrivePanel';
import { MeshtasticMeshPanel } from './MeshtasticMeshPanel';
import { MobileRfSurveyLab } from './MobileRfSurveyLab';
import { WardriveRelaySummary } from '../utils/meshtasticMeshLogic';
import type { CaptureRecord } from '../data/seedData';
import type { LiveSatelliteTrack, SatelliteGroupFilter } from '../utils/satelliteTrackerEngine';
import {
  resolveHardwareDomainMatrix,
  type HostLocationFix,
} from '../utils/hostHardwareFallback';

type RadarSubSection = '3d-spatial' | 'rf-survey' | 'spectrum' | 'wardrive' | 'meshtastic';

interface RadarSkymapLabProps {
  captures?: CaptureRecord[];
  continuousEnabled?: boolean;
  continuousRecords?: ContinuousWifiRecord[];
  continuousSweepCount?: number;
  continuousIntervalSec?: number;
  continuousIsSweeping?: boolean;
  onToggleContinuousEnabled?: () => void;
  onRunContinuousWifiSweep?: () => void;
  continuousSweepBands?: WifiBandId[];
  continuousPscOnly6Ghz?: boolean;
  continuousIncludeDfs5Ghz?: boolean;
  onToggleContinuousSweepBand?: (band: WifiBandId) => void;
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
  captures = [],
  continuousEnabled = false,
  continuousRecords = [],
  continuousSweepCount = 0,
  continuousIntervalSec = 10,
  continuousIsSweeping = false,
  onToggleContinuousEnabled,
  onRunContinuousWifiSweep,
  continuousSweepBands,
  continuousPscOnly6Ghz = true,
  continuousIncludeDfs5Ghz = true,
  onToggleContinuousSweepBand,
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
  const [liveSatellites, setLiveSatellites] = useState<LiveSatelliteTrack[]>([]);
  const [satelliteGroup, setSatelliteGroup] = useState<SatelliteGroupFilter>('all');
  const [localGnssCount, setLocalGnssCount] = useState<number>(0);
  const [flightFeedSource, setFlightFeedSource] = useState<string>('airplanes.live');
  const [satFeedSource, setSatFeedSource] = useState<string>('celestrak-gp');
  const [meshRelayedSightings, setMeshRelayedSightings] = useState<WardriveRelaySummary[]>([]);
  const [skyListTab, setSkyListTab] = useState<'all' | 'flights' | 'satellites'>('all');

  const [wifiScanStatus, setWifiScanStatus] = useState<string>(
    'Auto-monitoring local wireless signals across attached peripherals or host built-in radios.'
  );
  const [airspaceStatus, setAirspaceStatus] = useState<string>(
    'Resolving host location automatically for live ADS-B flight & satellite tracking.'
  );
  const [satelliteStatus, setSatelliteStatus] = useState<string>(
    'Propagating live CelesTrak orbital & local GNSS satellite telemetry.'
  );
  const [scanningWifi, setScanningWifi] = useState(false);
  const [scanningFusion, setScanningFusion] = useState(false);
  const [pollingAirspace, setPollingAirspace] = useState(false);
  const [pollingSatellites, setPollingSatellites] = useState(false);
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

  const activeSweepBands = useMemo(
    () => (continuousSweepBands && continuousSweepBands.length > 0 ? continuousSweepBands : WIFI_BAND_ORDER),
    [continuousSweepBands]
  );

  const continuousBandCounts = useMemo(
    () => summarizeWifiBandCounts(continuousRecords),
    [continuousRecords]
  );

  // Multi-Source Sensor Fusion: combine Continuous Wi-Fi (filtered to active bands) + Host/USB Wi-Fi & BLE + Heltec T114 v2 Platypus/Companion
  const allFusedDetections: FusedRfDetection[] = useMemo(() => {
    const bandFilteredContinuous = filterContinuousRecordsByBands(
      continuousRecords,
      activeSweepBands
    );
    const fromContinuous = continuousWifiRecordsToFusedDetections(
      bandFilteredContinuous,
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
  }, [continuousRecords, activeSweepBands, sharedFusedDetections, liveRfDetections, activeFusedGps]);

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

  const radarWarningLevel = useMemo(
    () => assessRadarContactsWarningLevel(allFusedDetections),
    [allFusedDetections]
  );
  const prevRadarWarningRef = useRef<'normal' | 'elevated' | 'critical'>('normal');
  const lastRadarWarningPulseMsRef = useRef<number>(0);

  useEffect(() => {
    const prev = prevRadarWarningRef.current;
    prevRadarWarningRef.current = radarWarningLevel;
    if (radarWarningLevel === 'normal') return;
    const nowMs = Date.now();
    if (
      !shouldEmitRadarWarningPulse(
        lastRadarWarningPulseMsRef.current,
        nowMs,
        radarWarningLevel,
        prev
      )
    ) {
      return;
    }
    lastRadarWarningPulseMsRef.current = nowMs;
    playSoundCue(
      radarWarningLevel === 'critical'
        ? 'radar-warning-critical'
        : 'radar-warning-elevated',
      undefined,
      { skipIfSuspended: true }
    );
  }, [radarWarningLevel, allFusedDetections.length]);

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

  const aboveHorizonSatellites = useMemo(
    () => liveSatellites.filter((sat) => sat.elevationDeg >= 0),
    [liveSatellites]
  );

  const domainHardwareMatrix = useMemo(
    () =>
      resolveHardwareDomainMatrix({
        osAdapters: detectedOsAdapters,
        hasWebBleActive: allFusedDetections.some((d) => d.source === 'web-bluetooth'),
        hasSdrExternal: /dump1090|rtl-sdr|hackrf/i.test(flightFeedSource),
        wifiCount: allFusedDetections.filter((d) => d.transport === 'WIFI').length,
        bleCount: allFusedDetections.filter((d) => d.transport === 'BLE').length,
        gpsSource: activeFusedGps?.label ?? (userLocation.lat !== null ? userLocation.label : null),
        hasCoordinates: userLocation.lat !== null && userLocation.lon !== null,
        flightCount: filteredAreaAircraft.length,
        flightSource: flightFeedSource,
        satelliteCount: liveSatellites.length,
        satelliteSource: satFeedSource,
        localGnssCount,
      }),
    [
      detectedOsAdapters,
      allFusedDetections,
      flightFeedSource,
      activeFusedGps,
      userLocation.lat,
      userLocation.label,
      filteredAreaAircraft.length,
      liveSatellites.length,
      satFeedSource,
      localGnssCount,
    ]
  );

  const pollLiveAreaAirspace = useCallback(
    async (lat: number, lon: number, radius: number) => {
      setPollingAirspace(true);
      try {
        const res = await fetch(
          `/api/live/airspace?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&radiusNm=${encodeURIComponent(radius)}`
        );
        const data = (await res.json()) as {
          source?: string;
          aircraft?: LiveAircraftRecord[];
          note?: string;
        };
        const maxDistanceM = radius * 1852;
        const list = (Array.isArray(data.aircraft) ? data.aircraft : []).filter(
          (ac) => ac.distanceM <= maxDistanceM
        );
        if (data.source) setFlightFeedSource(data.source);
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

  const pollLiveSatellites = useCallback(
    async (lat: number, lon: number, group: SatelliteGroupFilter = 'all') => {
      setPollingSatellites(true);
      try {
        const res = await fetch(
          `/api/live/satellites?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&group=${encodeURIComponent(group)}`
        );
        const data = (await res.json()) as {
          source?: string;
          satellites?: LiveSatelliteTrack[];
          localGnssCount?: number;
          aboveHorizonCount?: number;
          note?: string;
        };
        const list = Array.isArray(data.satellites) ? data.satellites : [];
        if (data.source) setSatFeedSource(data.source);
        setLocalGnssCount(Number(data.localGnssCount) || 0);
        setLiveSatellites(list);
        setSatelliteStatus(
          data.note ||
            `Resolved ${list.length} live satellites (${list.filter((s) => s.elevationDeg >= 0).length} above horizon).`
        );
      } catch {
        setSatelliteStatus('Satellite orbital feed temporarily unreachable.');
      } finally {
        setPollingSatellites(false);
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

  const runLiveFusionScan = useCallback(async (opts?: { autoOpen?: boolean }) => {
    setScanningFusion(true);
    const runId = startGotchiRun({
      title: 'Multi-Adapter Sensor Fusion Scan',
      mode: 'multi-tool',
      gotchiName: 'Platygotchi',
      toolName: 'Fusion Radio Scanner',
      tools: ['Host Wi-Fi Radio', 'BLE Adapter', 'GNSS / Location Fix'],
      command: 'GET /api/live/fusion-scan',
      plainEnglishStep: formatPlainEnglishStep(
        'Platygotchi',
        'Fusion Radio Scanner',
        'probing attached Wi-Fi, BLE, and GPS adapters',
        `bands=${activeSweepBands.join(',')}`
      ),
      input: {
        activeBands: activeSweepBands,
        pscOnly6Ghz: continuousPscOnly6Ghz,
        includeDfs5Ghz: continuousIncludeDfs5Ghz,
        hasGpsAnchor: Boolean(activeFusedGps),
      },
      progressTotal: 3,
      autoOpen: opts?.autoOpen ?? false,
    });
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
      logGotchiEvent(runId, {
        kind: 'output',
        toolName: 'Host Adapter Inventory',
        summary: `Detected ${adapters.length} radio/adapter interface(s) on this host.`,
        payload: adapters.map((a) => ({ name: a.name, kind: a.kind, interface: a.interfaceOrPort })),
        progressDone: 1,
      });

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
        logGotchiEvent(runId, {
          kind: 'step',
          toolName: 'GNSS / Location Fix',
          summary: formatPlainEnglishStep(
            'Platygotchi',
            'GNSS / Location Fix',
            'locking coordinates',
            `${gpsFix.lat.toFixed(4)}, ${gpsFix.lon.toFixed(4)}`
          ),
          progressDone: 2,
        });
      }

      const rawDetections = Array.isArray(data.detections) ? data.detections : [];
      const normalizedFused = rawDetections.map((item) =>
        'primarySource' in item && Array.isArray(item.sources)
          ? item
          : liveDetectionToFusedDetection(item, undefined, undefined, latestGps)
      );
      if (normalizedFused.length > 0) {
        onIngestFusedDetections?.(normalizedFused);
        const batchLevel = assessRadarContactsWarningLevel(normalizedFused);
        if (batchLevel !== 'normal') {
          const nowMs = Date.now();
          if (
            shouldEmitRadarWarningPulse(
              lastRadarWarningPulseMsRef.current,
              nowMs,
              batchLevel,
              prevRadarWarningRef.current
            )
          ) {
            lastRadarWarningPulseMsRef.current = nowMs;
            playSoundCue(
              batchLevel === 'critical'
                ? 'radar-warning-critical'
                : 'radar-warning-elevated'
            );
          }
        } else {
          playSoundCue('radar-sweep-contact');
        }
      }

      const summaryNote =
        data.note ||
        `Multi-adapter fusion scan inspected ${adapters.length} radio(s) and fused ${normalizedFused.length} live detection(s).`;
      setWifiScanStatus(summaryNote);
      finishGotchiRun(runId, {
        status: adapters.length > 0 || normalizedFused.length > 0 ? 'completed' : 'warning',
        summary: summaryNote,
        output: {
          adapterCount: adapters.length,
          fusedDetections: normalizedFused.length,
          sample: normalizedFused.slice(0, 6).map((d) => ({
            id: d.identifier,
            label: d.label,
            band: d.band,
            rssiDbm: d.rssiDbm,
          })),
        },
      });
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
      finishGotchiRun(runId, {
        status: 'error',
        summary: 'Platygotchi could not reach /api/live/fusion-scan on the host backend.',
      });
    } finally {
      setScanningFusion(false);
    }
  }, [
    activeFusedGps,
    activeSweepBands,
    continuousIncludeDfs5Ghz,
    continuousPscOnly6Ghz,
    onEarnGuardedXp,
    onIngestFusedDetections,
    onUpdateFusedGps,
    onUpdateOsAdapters,
  ]);

  const runLiveHostWifiScan = useCallback(async (opts?: { autoOpen?: boolean }) => {
    setScanningWifi(true);
    const bandsParam = activeSweepBands.join(',');
    const url = `/api/live/wifi-scan?bands=${encodeURIComponent(bandsParam)}`;
    const runId = startGotchiRun({
      title: 'Live Multi-Band Wi-Fi Sweep',
      mode: 'full-auto',
      gotchiName: 'Platygotchi',
      toolName: 'Host Wi-Fi Radio',
      command: `GET ${url}`,
      plainEnglishStep: formatPlainEnglishStep(
        'Platygotchi',
        'Host Wi-Fi Radio',
        'sweeping live wireless channels',
        activeSweepBands.map((b) => WIFI_BAND_SPECS[b].label).join(' + ')
      ),
      input: {
        bands: activeSweepBands,
        pscOnly6Ghz: continuousPscOnly6Ghz,
        includeDfs5Ghz: continuousIncludeDfs5Ghz,
      },
      progressTotal: 2,
      autoOpen: opts?.autoOpen ?? false,
    });
    try {
      if (onRunContinuousWifiSweep) {
        onRunContinuousWifiSweep();
      }
      const res = await fetch(url);
      const data = (await res.json()) as {
        detections?: LiveRfDetection[];
        bandCounts?: Record<WifiBandId, number>;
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
      const note =
        data.note || `Live Wi-Fi scan detected ${detections.length} nearby access points around you.`;
      setWifiScanStatus(note);
      finishGotchiRun(runId, {
        status: detections.length > 0 ? 'completed' : 'warning',
        summary: note,
        output: {
          detections: detections.length,
          bandCounts: data.bandCounts ?? null,
          sample: detections.slice(0, 6).map((d) => ({
            ssid: d.label,
            bssid: d.identifier,
            band: d.band,
            channelOrUuid: d.channelOrUuid,
            rssiDbm: d.rssiDbm,
          })),
        },
      });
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
      finishGotchiRun(runId, {
        status: 'error',
        summary: 'Platygotchi could not reach the host Wi-Fi scan endpoint.',
      });
    } finally {
      setScanningWifi(false);
    }
  }, [
    activeFusedGps,
    activeSweepBands,
    continuousIncludeDfs5Ghz,
    continuousPscOnly6Ghz,
    onEarnGuardedXp,
    onIngestFusedDetections,
    onRunContinuousWifiSweep,
  ]);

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
      const classifiedRisk = assessRadarContactsWarningLevel([entry]);
      playSoundCue(
        classifiedRisk === 'critical'
          ? 'radar-warning-critical'
          : classifiedRisk === 'elevated'
            ? 'radar-warning-elevated'
            : 'radar-sweep-contact'
      );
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
        void pollLiveSatellites(next.lat, next.lon, satelliteGroup);
      }
    },
    [onUpdateFusedGps, pollLiveAreaAirspace, pollLiveGlobalAirspace, pollLiveSatellites, radiusNm, satelliteGroup]
  );

  const resolveHostBuiltInLocation = useCallback(async () => {
    try {
      const res = await fetch('/api/live/host-location');
      const data = (await res.json()) as {
        ok?: boolean;
        fix?: HostLocationFix | null;
      };
      if (data.fix && Number.isFinite(data.fix.lat) && Number.isFinite(data.fix.lon)) {
        applyUserCoordinates(
          data.fix.lat,
          data.fix.lon,
          'gps',
          data.fix.label,
          data.fix.accuracyM
        );
        return true;
      }
    } catch {
      // Ignore host-location route error
    }
    return false;
  }, [applyUserCoordinates]);

  const handleUseMyRealGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setAirspaceStatus('Browser geolocation unavailable; resolving host built-in GPS / network location...');
      void resolveHostBuiltInLocation();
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
          'Browser GPS unavailable; falling back to host built-in location stack...'
        );
        void resolveHostBuiltInLocation();
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }, [applyUserCoordinates, resolveHostBuiltInLocation]);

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

  const handleAutoCollectAllBuiltIn = useCallback(async () => {
    void runLiveFusionScan({ autoOpen: false });
    void runLiveHostWifiScan({ autoOpen: false });
    if (userLocation.lat !== null && userLocation.lon !== null) {
      await Promise.all([
        pollLiveAreaAirspace(userLocation.lat, userLocation.lon, radiusNm),
        pollLiveSatellites(userLocation.lat, userLocation.lon, satelliteGroup),
      ]);
    } else {
      await resolveHostBuiltInLocation();
    }
  }, [
    pollLiveAreaAirspace,
    pollLiveSatellites,
    radiusNm,
    resolveHostBuiltInLocation,
    runLiveFusionScan,
    runLiveHostWifiScan,
    satelliteGroup,
    userLocation.lat,
    userLocation.lon,
  ]);

  // On mount: automatically fuse built-in/peripheral Wi-Fi + BLE and resolve coordinates -> flights + satellites
  useEffect(() => {
    void runLiveFusionScan({ autoOpen: false });
    void runLiveHostWifiScan({ autoOpen: false });

    if (userLocation.lat !== null && userLocation.lon !== null) {
      void pollLiveAreaAirspace(userLocation.lat, userLocation.lon, radiusNm);
      void pollLiveGlobalAirspace(userLocation.lat, userLocation.lon, radiusNm);
      void pollLiveSatellites(userLocation.lat, userLocation.lon, satelliteGroup);
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyUserCoordinates(pos.coords.latitude, pos.coords.longitude, 'gps', 'My Live GPS');
        },
        () => {
          void resolveHostBuiltInLocation();
        },
        { enableHighAccuracy: false, timeout: 3500 }
      );
    } else {
      void resolveHostBuiltInLocation();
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
    if (
      (nextMode === 'drone-heli' || nextMode === 'global-skymap') &&
      liveSatellites.length === 0 &&
      userLocation.lat !== null &&
      userLocation.lon !== null
    ) {
      void pollLiveSatellites(userLocation.lat, userLocation.lon, satelliteGroup);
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
              ['rf-survey', 'RF Survey', Compass],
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

                {onToggleContinuousSweepBand && (
                  <div
                    role="group"
                    aria-label="Radar Wi-Fi sweep bands"
                    className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F14] border border-[#24303D]"
                  >
                    {WIFI_BAND_ORDER.map((bandId) => {
                      const active = activeSweepBands.includes(bandId);
                      const count = continuousBandCounts[bandId] ?? 0;
                      const shortLabel = bandId === '2.4ghz' ? '2.4G' : bandId === '5ghz' ? '5G' : '6G';
                      return (
                        <button
                          key={bandId}
                          type="button"
                          data-testid={`radar-band-${bandId}`}
                          aria-pressed={active}
                          onClick={() => onToggleContinuousSweepBand(bandId)}
                          title={`Toggle ${WIFI_BAND_SPECS[bandId].label} sweep`}
                          className={`px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#14B8A6]/20 text-[#5EEAD4] border border-[#14B8A6]/60'
                              : 'text-[#64748B] border border-transparent hover:text-[#CBD5E1]'
                          }`}
                        >
                          {shortLabel} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="radar-fusion-scan-all"
                  disabled={scanningFusion}
                  onClick={() => void runLiveFusionScan({ autoOpen: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#0B1C1B] hover:bg-[#102B29] border border-[#14B8A6]/60 text-[#5EEAD4] disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  {scanningFusion ? 'Scanning All Radios...' : 'Scan All Attached Adapters'}
                </button>

                <button
                  type="button"
                  disabled={scanningWifi || continuousIsSweeping}
                  onClick={() => void runLiveHostWifiScan({ autoOpen: true })}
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
                  data-testid="radar-auto-collect-all"
                  disabled={scanningFusion || pollingAirspace || pollingSatellites}
                  onClick={() => void handleAutoCollectAllBuiltIn()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#1B1330] hover:bg-[#261B42] border border-[#8B5CF6]/60 text-[#DDD6FE] disabled:opacity-50"
                >
                  <Satellite className="w-3.5 h-3.5 text-[#A78BFA]" aria-hidden="true" />
                  {pollingSatellites ? 'Collecting All...' : 'Auto-Collect Built-In / All'}
                </button>

                <button
                  type="button"
                  disabled={pollingAirspace || userLocation.lat === null || userLocation.lon === null}
                  onClick={() => {
                    if (userLocation.lat !== null && userLocation.lon !== null) {
                      void pollLiveAreaAirspace(userLocation.lat, userLocation.lon, radiusNm);
                      void pollLiveSatellites(userLocation.lat, userLocation.lon, satelliteGroup);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F59E0B] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${pollingAirspace || pollingSatellites ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {pollingAirspace || pollingSatellites ? 'Syncing Sky...' : 'Poll Flights & Sats'}
                </button>

                <button
                  type="button"
                  data-testid="radar-warning-pulse-test"
                  onClick={() => {
                    playSoundCue(
                      radarWarningLevel === 'critical'
                        ? 'radar-warning-critical'
                        : 'radar-warning-elevated'
                    );
                  }}
                  title="Audition the Web Audio API radar warning pulse chime"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                    radarWarningLevel === 'critical'
                      ? 'bg-[#2A1015] border-[#EF4444]/60 text-[#FCA5A5] hover:bg-[#3B151D]'
                      : radarWarningLevel === 'elevated'
                        ? 'bg-[#241A0B] border-[#F59E0B]/60 text-[#FDE68A] hover:bg-[#31230E]'
                        : 'bg-[#161E28] hover:bg-[#1E2A38] border-[#334155] text-[#CBD5E1]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  Test Radar Pulse
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px]">
              <p className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1]">
                Wi-Fi / BLE Radio:{' '}
                <span className="text-[#14B8A6]">{wifiScanStatus}</span>
              </p>
              <p className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1]">
                Airspace (ADS-B):{' '}
                <span className="text-[#F59E0B]">{airspaceStatus}</span>
              </p>
              <p className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1]">
                Satellites &amp; GNSS:{' '}
                <span className="text-[#A78BFA]">{satelliteStatus}</span>
              </p>
            </div>

            {/* 5-Domain Host Built-In vs External Peripheral Hardware Resolution Matrix */}
            <div
              data-testid="host-builtin-domain-matrix"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1"
            >
              {domainHardwareMatrix.map((entry) => (
                <div
                  key={entry.domain}
                  className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#F8FAFC]">
                      {entry.title}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        entry.mode === 'external-peripheral'
                          ? 'text-[#5EEAD4]'
                          : entry.mode === 'host-builtin'
                            ? 'text-[#38BDF8]'
                            : 'text-[#94A3B8]'
                      }`}
                    >
                      {entry.mode === 'external-peripheral'
                        ? 'EXTERNAL'
                        : entry.mode === 'host-builtin'
                          ? 'HOST BUILT-IN'
                          : 'STANDBY'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#CBD5E1]">
                    <span className="truncate" title={entry.activeSourceLabel}>
                      {entry.activeSourceLabel}
                    </span>
                    <strong className="shrink-0 tabular-nums text-[#F8FAFC]">{entry.resolvedCount}</strong>
                  </div>
                  <p className="text-[10px] text-[#8A9DB2] truncate" title={entry.detail}>
                    {entry.detail}
                  </p>
                </div>
              ))}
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
                  Combines phone/host internal Wi-Fi, BLE &amp; GPS with attached USB Wi-Fi adapters, Ubertooth One (1D50:6002), Biscuit / Biscuit Pro wardrivers, and Heltec T114 v2 (Platypus / NaughtyPlatypusCompanion).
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
            satellites={liveSatellites}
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

          {/* Real-Time Recharts Packet Capture Density & Signal Frequency Strength Telemetry */}
          <RadarTelemetryChartsPanel
            fusedDetections={allFusedDetections}
            areaAircraft={filteredAreaAircraft}
            captures={captures}
            continuousEnabled={continuousEnabled}
            continuousSweepCount={continuousSweepCount}
            satelliteCount={aboveHorizonSatellites.length}
            onTriggerSampleSweep={() => {
              void runLiveHostWifiScan({ autoOpen: true });
            }}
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
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Encryption Safety</dt>
                      <dd
                        className={`mt-0.5 font-semibold ${
                          selectedEntity.contact.encryptionSafe ? 'text-[#4ADE80]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {selectedEntity.contact.encryptionSafe
                          ? 'Protected (WPA2/WPA3 / Standard)'
                          : 'Open / Review Recommended'}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Position / Bearing</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.hasRealCoordinates &&
                        selectedEntity.contact.lat !== undefined &&
                        selectedEntity.contact.lon !== undefined
                          ? `${selectedEntity.contact.lat.toFixed(5)}, ${selectedEntity.contact.lon.toFixed(5)} · Az ${selectedEntity.contact.azimuthDeg}°`
                          : `Omni RSSI ring · Elev ${selectedEntity.contact.elevationM} m`}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {selectedEntity?.mode === 'drone-heli' && !('kind' in selectedEntity) && (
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
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Vertical Rate / Link Band</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.verticalRateFpm >= 0 ? '+' : ''}
                        {selectedEntity.contact.verticalRateFpm} fpm · {selectedEntity.contact.linkBand}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Live Coordinates</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.lat !== undefined &&
                        selectedEntity.contact.lon !== undefined
                          ? `${selectedEntity.contact.lat.toFixed(4)}, ${selectedEntity.contact.lon.toFixed(4)}${
                              selectedEntity.contact.actualDistanceM !== undefined
                                ? ` · ${(selectedEntity.contact.actualDistanceM / 1000).toFixed(2)} km`
                                : ''
                            }`
                          : `Range ${Math.round(selectedEntity.contact.orbitRadiusM)} m`}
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

              {selectedEntity && 'kind' in selectedEntity && selectedEntity.kind === 'satellite' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F8FAFC]">
                      <Satellite className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
                      {selectedEntity.contact.name}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#38BDF8]">
                      NORAD {selectedEntity.contact.noradId} · {selectedEntity.contact.category}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Azimuth / Elevation</dt>
                      <dd className="text-[#38BDF8] mt-0.5 tabular-nums">
                        {selectedEntity.contact.azimuthDeg}° Az · {selectedEntity.contact.elevationDeg}° El
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Slant Range / Altitude</dt>
                      <dd className="text-[#F8FAFC] mt-0.5 tabular-nums">
                        {selectedEntity.contact.slantRangeKm} km · Alt {selectedEntity.contact.altitudeKm} km
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Downlink &amp; Doppler</dt>
                      <dd className="text-[#14B8A6] mt-0.5">
                        {selectedEntity.contact.downlinkLabel} ({selectedEntity.contact.dopplerKhz >= 0 ? '+' : ''}{selectedEntity.contact.dopplerKhz} kHz)
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Orbital Speed / Sub-Point</dt>
                      <dd className="text-[#CBD5E1] mt-0.5 tabular-nums">
                        {selectedEntity.contact.speedKms} km/s · {selectedEntity.contact.lat.toFixed(2)}, {selectedEntity.contact.lon.toFixed(2)}
                      </dd>
                    </div>
                  </dl>
                  <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-0.5">
                    <p className="font-mono text-[11px] text-[#A78BFA]">
                      Source: {selectedEntity.contact.source}
                      {selectedEntity.contact.snrDb ? ` · SNR ${selectedEntity.contact.snrDb} dB` : ''}
                    </p>
                    <p className="text-[11px] text-[#9FB0C3]">
                      {selectedEntity.contact.interpretation}
                    </p>
                  </div>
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
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Airline / Operator</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">{selectedEntity.contact.airline}</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Track Heading</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.headingDeg !== undefined
                          ? `${selectedEntity.contact.headingDeg}°`
                          : 'N/A'}
                      </dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A] col-span-2">
                      <dt className="text-[#8A9DB2]">Live Position &amp; Route</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.originCity} · {selectedEntity.contact.destCode} (
                        {selectedEntity.contact.originLat.toFixed(4)},{' '}
                        {selectedEntity.contact.originLon.toFixed(4)})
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
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Operator</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">{selectedEntity.contact.operator}</dd>
                    </div>
                    <div className="p-2.5 rounded bg-[#0B0F14] border border-[#222D3A]">
                      <dt className="text-[#8A9DB2]">Country / Coords</dt>
                      <dd className="text-[#CBD5E1] mt-0.5">
                        {selectedEntity.contact.country} ({selectedEntity.contact.lat.toFixed(3)},{' '}
                        {selectedEntity.contact.lon.toFixed(3)})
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  {viewMode === 'rf-radar'
                    ? `Live Wireless Signals Around You (${visibleRfContacts.length})`
                    : viewMode === 'drone-heli'
                      ? `Live Area Flights (${visibleSkyContacts.length}) & Overhead Satellites (${aboveHorizonSatellites.length})`
                      : `Live Selected-Area Flights (${visibleAircraft.length}) & Satellites (${liveSatellites.length})`}
                </h2>
                {viewMode !== 'rf-radar' ? (
                  <div className="flex flex-wrap items-center gap-1 bg-[#0B0F14] border border-[#222D3A] p-0.5 rounded-lg text-[11px] font-mono">
                    {(
                      [
                        ['all', 'Flights + Sats'],
                        ['flights', 'Flights'],
                        ['satellites', 'Satellites'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSkyListTab(id)}
                        className={`px-2 py-0.5 rounded font-semibold ${
                          skyListTab === id ? 'bg-[#E65C2E] text-white' : 'text-[#8A9DB2] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                    <select
                      aria-label="Satellite constellation filter"
                      value={satelliteGroup}
                      onChange={(e) => {
                        const nextGroup = e.target.value as SatelliteGroupFilter;
                        setSatelliteGroup(nextGroup);
                        if (userLocation.lat !== null && userLocation.lon !== null) {
                          void pollLiveSatellites(userLocation.lat, userLocation.lon, nextGroup);
                        }
                      }}
                      className="ml-1 px-1.5 py-0.5 rounded bg-[#11161D] border border-[#2C3A4B] text-[#A78BFA]"
                    >
                      <option value="all">All Sats</option>
                      <option value="gnss">GNSS / GPS</option>
                      <option value="weather">Weather NOAA</option>
                      <option value="stations">ISS / Stations</option>
                      <option value="amateur">Amateur / CubeSat</option>
                    </select>
                  </div>
                ) : (
                  <span className="text-[11px] font-mono text-[#4ADE80]">Selected Area · True Signals Only</span>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#1A222D] border border-[#222D3A] rounded-lg bg-[#0B0F14]">
                {viewMode === 'rf-radar' &&
                  (visibleRfContacts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                      <p className="font-semibold text-[#CBD5E1]">
                        0 live local Wi-Fi/BLE beacons exposed in this browser/sandbox context yet.
                      </p>
                      <p>
                        Host GPS, ADS-B Flights, and Orbital Satellites are collected automatically via host built-in fallback. Run locally on Windows/Linux/macOS/Pi/Android or tap Scan Live BLE / Connect Heltec T114 to add nearby RF beacons.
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
                                  : `~${c.distanceM} m (RSSI ring)`}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  ))}

                {viewMode === 'drone-heli' && (
                  <>
                    {skyListTab !== 'satellites' &&
                      visibleSkyContacts.map((c) => {
                        const active =
                          selectedEntity?.mode === 'drone-heli' &&
                          !('kind' in selectedEntity) &&
                          selectedEntity.contact.id === c.id;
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
                      })}

                    {skyListTab !== 'flights' &&
                      aboveHorizonSatellites.map((sat) => {
                        const active =
                          selectedEntity &&
                          'kind' in selectedEntity &&
                          selectedEntity.kind === 'satellite' &&
                          selectedEntity.contact.id === sat.id;
                        return (
                          <button
                            key={sat.id}
                            type="button"
                            onClick={() =>
                              setSelectedEntity({
                                mode: 'drone-heli',
                                kind: 'satellite',
                                contact: sat,
                              })
                            }
                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                              active ? 'bg-[#1A1632] text-white' : 'hover:bg-[#121A24] text-[#CBD5E1]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">
                                <span className="font-mono text-[10px] mr-2 text-[#A78BFA]">
                                  SAT · {sat.category.toUpperCase()}
                                </span>
                                {sat.name}
                              </p>
                              <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                                {sat.downlinkLabel} · {sat.interpretation}
                              </p>
                            </div>
                            <div className="text-right font-mono text-[11px] shrink-0 tabular-nums">
                              <p className="text-[#38BDF8]">{sat.elevationDeg}° El · {sat.azimuthDeg}° Az</p>
                              <p className="text-[#8A9DB2]">{sat.slantRangeKm} km</p>
                            </div>
                          </button>
                        );
                      })}

                    {visibleSkyContacts.length === 0 && aboveHorizonSatellites.length === 0 && (
                      <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                        <p className="font-semibold text-[#CBD5E1]">
                          Awaiting live area flight or overhead satellite resolution.
                        </p>
                        <p>
                          Click Auto-Collect Built-In / All above to resolve host location and fetch live ADS-B flights + CelesTrak orbital passes.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {viewMode === 'global-skymap' && (
                  <>
                    {skyListTab !== 'satellites' &&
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
                      })}

                    {skyListTab !== 'flights' &&
                      liveSatellites.map((sat) => {
                        const active =
                          selectedEntity &&
                          'kind' in selectedEntity &&
                          selectedEntity.kind === 'satellite' &&
                          selectedEntity.contact.id === sat.id;
                        return (
                          <button
                            key={sat.id}
                            type="button"
                            onClick={() =>
                              setSelectedEntity({
                                mode: 'global-skymap',
                                kind: 'satellite',
                                contact: sat,
                              })
                            }
                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                              active ? 'bg-[#1A1632] text-white' : 'hover:bg-[#121A24] text-[#CBD5E1]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">
                                <span className="font-mono text-[10px] mr-2 text-[#A78BFA]">
                                  ORBITAL · {sat.category.toUpperCase()}
                                </span>
                                {sat.name}
                              </p>
                              <p className="font-mono text-[10px] text-[#8A9DB2] truncate">
                                Alt {sat.altitudeKm} km · {sat.downlinkLabel}
                              </p>
                            </div>
                            <div className="text-right font-mono text-[11px] shrink-0 tabular-nums">
                              <p className={sat.elevationDeg >= 0 ? 'text-[#38BDF8]' : 'text-[#64748B]'}>
                                {sat.elevationDeg >= 0 ? `${sat.elevationDeg}° El` : 'Below Horizon'}
                              </p>
                              <p className="text-[#8A9DB2]">{sat.speedKms} km/s</p>
                            </div>
                          </button>
                        );
                      })}

                    {visibleAircraft.length === 0 && liveSatellites.length === 0 && (
                      <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1">
                        <p className="font-semibold text-[#CBD5E1]">
                          {userLocation.lat === null
                            ? 'Resolving host location automatically...'
                            : `0 flights or satellites loaded for ${radiusNm} NM area right now.`}
                        </p>
                        <p>
                          Click Auto-Collect Built-In / All to query real ADS-B and orbital feeds.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Cyberpunk Mobile RF Site Survey & Geospatial Drive Dashboard */}
      {subSection === 'rf-survey' && (
        <MobileRfSurveyLab
          areaRfContacts={liveRfContacts}
          userLocation={userLocation}
          onOpenApiKeysPage={onOpenApiKeysPage}
          onEarnSurveyXp={(rewardKey, amount, reason) =>
            onEarnGuardedXp?.(rewardKey, amount, 'one-time', reason)
          }
        />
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
          onIngestFusedDetections={onIngestFusedDetections}
          onUpdateFusedGps={onUpdateFusedGps}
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
