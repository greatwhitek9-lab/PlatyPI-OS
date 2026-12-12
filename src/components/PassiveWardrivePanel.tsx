import React, { useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, KeyRound, MapPin, Navigation, Pause, Play, Radio, ShieldCheck } from 'lucide-react';
import { AreaId, RfContact } from '../utils/radarSkymapLogic';
import {
  buildWardriftPayload,
  buildWigleCsv,
  dedupeWardriveEntries,
  haversineDistanceKm,
  rfContactToWardriveEntry,
  WardriveEntry,
} from '../utils/spectrumWardriveLogic';
import { LiveRfDetection, liveDetectionToRfContact } from '../utils/liveSignalEngine';
import { encodeWardriveMeshPacket, WardriveRelaySummary } from '../utils/meshtasticMeshLogic';
import { downloadTextFile } from '../utils/browserDownload';
import {
  formatUserLocationBadge,
  UserSensorLocation,
  WardriveStatusResponse,
} from '../utils/wardriveCredentialsLogic';

interface PassiveWardrivePanelProps {
  areaId: AreaId;
  areaRfContacts: RfContact[];
  userLocation?: UserSensorLocation;
  onRelayToMeshtastic?: (sighting: WardriveRelaySummary) => void;
  onOpenMeshtasticTab?: () => void;
  onOpenApiKeysPage?: () => void;
  onEarnWardriveXp?: (rewardKey: string, amount: number, reason: string) => void;
}

export const PassiveWardrivePanel: React.FC<PassiveWardrivePanelProps> = ({
  areaId,
  areaRfContacts,
  userLocation,
  onRelayToMeshtastic,
  onOpenMeshtasticTab,
  onOpenApiKeysPage,
  onEarnWardriveXp,
}) => {
  const activeLocationLabel = userLocation
    ? formatUserLocationBadge(userLocation)
    : 'Local Sensor Origin';

  const [isRecording, setIsRecording] = useState(false);
  const [gpsSource, setGpsSource] = useState<'browser-gps' | 'heltec-l76k'>('browser-gps');
  const [adapterLabel, setAdapterLabel] = useState('Heltec Mesh Node T114 (BLE 5.0 + LoRa Mesh)');
  const [hasGpsFix, setHasGpsFix] = useState(false);
  const [currentCoord, setCurrentCoord] = useState<{
    lat: number | null;
    lon: number | null;
    speedKmh: number;
    accuracyM: number | null;
  }>({
    lat: null,
    lon: null,
    speedKmh: 0,
    accuracyM: null,
  });
  const [distanceKm, setDistanceKm] = useState(0);
  // STRICT ZERO EMULATION: Starts empty until real detected contacts or live scan results arrive
  const [entries, setEntries] = useState<WardriveEntry[]>([]);
  const [uploadStatus, setUploadStatus] = useState<{
    kind: 'info' | 'success' | 'warning';
    message: string;
  } | null>({
    kind: 'info',
    message:
      'Zero-emulation mode active. Start Passive Wardrive on your local machine with Live GPS + physical Wi-Fi/BLE/SDR adapter to record real geo-tagged sightings.',
  });
  const [apiStatus, setApiStatus] = useState<Partial<WardriveStatusResponse>>({
    wigleConfigured: false,
    wardriftConfigured: false,
    wigleApiName: '',
    wardriftName: '',
    wardriftUrlHost: '',
  });
  const [uploadingProvider, setUploadingProvider] = useState<'wigle' | 'wardrift' | null>(null);

  const lastCoordRef = useRef<{ lat: number; lon: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Sync any real live detections passed from RadarSkymapLab strictly when a real GPS or selected-area fix exists (never 0, 0)
  useEffect(() => {
    if (areaRfContacts.length === 0) return;
    const lat = currentCoord.lat ?? userLocation?.lat ?? null;
    const lon = currentCoord.lon ?? userLocation?.lon ?? null;
    if (lat === null || lon === null) return;
    setEntries((prev) => {
      let next = prev;
      for (const c of areaRfContacts) {
        next = dedupeWardriveEntries(next, rfContactToWardriveEntry(c, lat, lon, 0));
      }
      return next;
    });
  }, [areaRfContacts, currentCoord.lat, currentCoord.lon, userLocation?.lat, userLocation?.lon]);

  useEffect(() => {
    let active = true;
    fetch('/api/wardrive/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WardriveStatusResponse | null) => {
        if (active && data) {
          setApiStatus(data);
        }
      })
      .catch(() => {
        // Ignore
      });
    return () => {
      active = false;
    };
  }, []);

  // Active REAL passive wardrive loop (Live GPS + real /api/live/wifi-scan — ZERO emulation)
  useEffect(() => {
    if (!isRecording) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (gpsSource === 'browser-gps' && 'geolocation' in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const nextLat = pos.coords.latitude;
          const nextLon = pos.coords.longitude;
          if (lastCoordRef.current) {
            const delta = haversineDistanceKm(
              lastCoordRef.current.lat,
              lastCoordRef.current.lon,
              nextLat,
              nextLon
            );
            setDistanceKm((d) => Math.round((d + delta) * 1000) / 1000);
          }
          lastCoordRef.current = { lat: nextLat, lon: nextLon };
          setHasGpsFix(true);
          setCurrentCoord({
            lat: nextLat,
            lon: nextLon,
            speedKmh: Math.round((pos.coords.speed ?? 0) * 3.6 * 10) / 10,
            accuracyM: Math.round((pos.coords.accuracy || 10) * 10) / 10,
          });
        },
        () => {
          setHasGpsFix(false);
          setUploadStatus({
            kind: 'warning',
            message:
              'Browser GPS permission unavailable or denied (zero simulated GPS used). Allow browser location or connect Heltec T114 L76K GNSS over USB-C.',
          });
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 8000 }
      );
    } else if (gpsSource === 'heltec-l76k') {
      setUploadStatus({
        kind: 'info',
        message:
          'Awaiting live NMEA / L76K GNSS coordinates from connected Heltec T114 over USB-C (zero simulated waypoints).',
      });
    }

    const pollLiveWifi = async () => {
      try {
        const res = await fetch('/api/live/wifi-scan');
        if (!res.ok) return;
        const data = (await res.json()) as {
          hardwareAvailable?: boolean;
          detections?: LiveRfDetection[];
          note?: string;
        };
        const dets = Array.isArray(data.detections) ? data.detections : [];
        if (dets.length === 0) {
          if (data.note) {
            setUploadStatus({ kind: 'warning', message: data.note });
          }
          return;
        }
        const lat = lastCoordRef.current?.lat ?? userLocation?.lat ?? null;
        const lon = lastCoordRef.current?.lon ?? userLocation?.lon ?? null;
        if (lat === null || lon === null) {
          setUploadStatus({
            kind: 'warning',
            message: `Received ${dets.length} live Wi-Fi signal(s), awaiting real GPS or selected-area coordinates before geo-logging (zero 0,0 fallback).`,
          });
          return;
        }
        setEntries((prev) => {
          let next = prev;
          for (const d of dets) {
            const rf = liveDetectionToRfContact(d, areaId, lat, lon);
            next = dedupeWardriveEntries(next, rfContactToWardriveEntry(rf, lat, lon, 0));
          }
          return next;
        });
      } catch {
        // Ignore poll failure
      }
    };

    void pollLiveWifi();
    const timer = window.setInterval(() => {
      void pollLiveWifi();
    }, 5000);

    return () => {
      window.clearInterval(timer);
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isRecording, gpsSource, areaId, userLocation?.lat, userLocation?.lon]);

  const wifiCount = entries.filter((e) => e.type === 'WIFI').length;
  const bleCount = entries.filter((e) => e.type === 'BLE').length;

  const handleToggleDrive = () => {
    const next = !isRecording;
    setIsRecording(next);
    if (next) {
      onEarnWardriveXp?.(
        'wardrive:start:local',
        14,
        'Started real-signal passive wardrive listener (+14 XP one-time).'
      );
    }
  };

  const handleDownloadWigleCsv = () => {
    if (entries.length === 0) {
      setUploadStatus({
        kind: 'warning',
        message: '0 live sightings recorded yet. Capture real wireless signals before exporting WiGLE CSV.',
      });
      return;
    }
    const csv = buildWigleCsv(entries, adapterLabel);
    downloadTextFile(csv, 'platypi_wigle_local.csv', 'text/csv;charset=utf-8');
    setUploadStatus({
      kind: 'success',
      message: `Downloaded WiGLE v1.4 CSV (${entries.length} real Wi-Fi & BLE observations).`,
    });
  };

  const handleDownloadWardriftJson = () => {
    if (entries.length === 0) {
      setUploadStatus({
        kind: 'warning',
        message: '0 live sightings recorded yet. Capture real wireless signals before exporting Wardrift JSON.',
      });
      return;
    }
    const json = buildWardriftPayload({
      entries,
      areaName: activeLocationLabel,
      adapterName: adapterLabel,
      distanceKm,
    });
    downloadTextFile(json, 'platypi_wardrift_local.json', 'application/json;charset=utf-8');
    setUploadStatus({
      kind: 'success',
      message: `Downloaded Wardrift JSON log (${entries.length} real records · ${distanceKm.toFixed(2)} km).`,
    });
  };

  const handleApiUpload = async (provider: 'wigle' | 'wardrift') => {
    if (entries.length === 0) {
      setUploadStatus({
        kind: 'warning',
        message: '0 live sightings recorded yet. Capture real wireless signals before uploading.',
      });
      return;
    }
    setUploadingProvider(provider);
    setUploadStatus(null);
    try {
      const csvContent = buildWigleCsv(entries, adapterLabel);
      const wardriftJson = buildWardriftPayload({
        entries,
        areaName: activeLocationLabel,
        adapterName: adapterLabel,
        distanceKm,
      });

      const res = await fetch('/api/wardrive/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          filename:
            provider === 'wigle'
              ? 'platypi_wigle_local.csv'
              : 'platypi_wardrift_local.json',
          csvContent,
          wardriftJson,
          entryCount: entries.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadStatus({
          kind: 'warning',
          message:
            data.error ||
            `${provider === 'wigle' ? 'WiGLE' : 'Wardrift'} API credentials are not set on the server yet.`,
        });
      } else {
        setUploadStatus({
          kind: 'success',
          message: data.message || `Uploaded ${entries.length} live passive records to ${provider}.`,
        });
      }
    } catch {
      setUploadStatus({
        kind: 'warning',
        message: 'Could not reach local upload proxy.',
      });
    } finally {
      setUploadingProvider(null);
    }
  };

  return (
    <div
      data-testid="passive-wardrive-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Passive Mobile Wardrive Mode · True Signals Only (Zero Emulation)
            </h2>
          </div>
          <p className="text-xs text-[#9FB0C3]">
            Records strictly live geo-tagged Wi-Fi APs, BLE beacons, drones, and camera signatures using your real GPS and physical hardware adapter.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleDrive}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            isRecording
              ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
              : 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
          }`}
        >
          {isRecording ? (
            <>
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              Stop Passive Wardrive
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Start Live Wardrive
            </>
          )}
        </button>
      </div>

      {/* Controls & GPS Source */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <label htmlFor="wardrive-gps-mode" className="text-[11px] text-[#8A9DB2] block">
            Real GPS Location Source
          </label>
          <select
            id="wardrive-gps-mode"
            value={gpsSource}
            onChange={(e) => setGpsSource(e.target.value as 'browser-gps' | 'heltec-l76k')}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
          >
            <option value="browser-gps">Live Browser GPS (Geolocation API)</option>
            <option value="heltec-l76k">Heltec T114 Onboard L76K GNSS (USB-C)</option>
          </select>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <label htmlFor="wardrive-adapter-select" className="text-[11px] text-[#8A9DB2] block">
            Dedicated Receive-Only Hardware Adapter
          </label>
          <select
            id="wardrive-adapter-select"
            value={adapterLabel}
            onChange={(e) => setAdapterLabel(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC]"
          >
            <option value="Heltec Mesh Node T114 (BLE 5.0 + LoRa Mesh)">
              Heltec Mesh Node T114 (nRF52840 BLE + SX1262 LoRa)
            </option>
            <option value="HackRF One / RTL-SDR (Wideband RX)">
              HackRF One / RTL-SDR (Wideband RX)
            </option>
            <option value="Alfa AWUS036ACM (External USB)">Alfa AWUS036ACM (MT7612U)</option>
            <option value="Alfa AWUS036NHA (External USB)">Alfa AWUS036NHA (AR9271)</option>
            <option value="Panda PAU0F (External USB)">Panda PAU0F (RT5372)</option>
            <option value="TP-Link TL-WN722N (External USB)">TP-Link TL-WN722N</option>
          </select>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#8A9DB2] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              WiGLE &amp; Wardrift Keys
            </p>
            {onOpenApiKeysPage && (
              <button
                type="button"
                onClick={onOpenApiKeysPage}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5EEAD4] hover:text-white"
              >
                <KeyRound className="w-3 h-3" aria-hidden="true" />
                Manage Keys
              </button>
            )}
          </div>
          <p className="font-mono text-[11px] text-[#CBD5E1] truncate">
            WiGLE:{' '}
            <span className={apiStatus.wigleConfigured ? 'text-[#4ADE80]' : 'text-[#F59E0B]'}>
              {apiStatus.wigleConfigured
                ? `${apiStatus.wigleApiName || 'Configured'} (${apiStatus.wigleSource})`
                : 'Not set — open API Keys'}
            </span>
          </p>
          <p className="font-mono text-[11px] text-[#CBD5E1] truncate">
            Wardrift:{' '}
            <span className={apiStatus.wardriftConfigured ? 'text-[#4ADE80]' : 'text-[#F59E0B]'}>
              {apiStatus.wardriftConfigured
                ? `${apiStatus.wardriftName || apiStatus.wardriftUrlHost || 'Configured'} (${apiStatus.wardriftSource})`
                : 'Not set — open API Keys'}
            </span>
          </p>
        </div>
      </div>

      {/* Live Odometer & Sightings Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Live GPS Position</p>
          <p className="font-mono text-[#F8FAFC] font-semibold mt-0.5 tabular-nums">
            {hasGpsFix && currentCoord.lat !== null && currentCoord.lon !== null
              ? `${currentCoord.lat.toFixed(4)}, ${currentCoord.lon.toFixed(4)}`
              : userLocation && userLocation.lat !== null && userLocation.lon !== null
                ? `${userLocation.lat.toFixed(4)}, ${userLocation.lon.toFixed(4)}`
                : 'Awaiting GPS Fix'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Speed · Distance</p>
          <p className="font-mono text-[#14B8A6] font-semibold mt-0.5 tabular-nums">
            {currentCoord.speedKmh.toFixed(1)} km/h · {distanceKm.toFixed(2)} km
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Live Wi-Fi / Cameras</p>
          <p className="font-mono text-[#F8FAFC] font-semibold text-base mt-0.5 tabular-nums">
            {wifiCount}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Live BLE / Remote ID</p>
          <p className="font-mono text-[#38BDF8] font-semibold text-base mt-0.5 tabular-nums">
            {bleCount}
          </p>
        </div>
      </div>

      {/* Export, Upload & Mesh Relay Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleDownloadWigleCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC]"
        >
          <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
          Download WiGLE v1.4 .csv
        </button>

        <button
          type="button"
          onClick={handleDownloadWardriftJson}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC]"
        >
          <Download className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
          Download Wardrift .json
        </button>

        <button
          type="button"
          disabled={uploadingProvider !== null}
          onClick={() => handleApiUpload('wigle')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] disabled:opacity-60"
        >
          <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
          {uploadingProvider === 'wigle' ? 'Uploading to WiGLE...' : 'Upload to WiGLE API'}
        </button>

        <button
          type="button"
          disabled={uploadingProvider !== null}
          onClick={() => handleApiUpload('wardrift')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-60"
        >
          <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
          {uploadingProvider === 'wardrift' ? 'Uploading to Wardrift...' : 'Upload to Wardrift API'}
        </button>

        {onRelayToMeshtastic && entries.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const latest = entries[0];
              const encoded = encodeWardriveMeshPacket({
                nodeShortName: 'GD01',
                type: latest.type,
                ssid: latest.ssid,
                mac: latest.mac,
                channel: latest.channel,
                rssiDbm: latest.rssiDbm,
                lat: latest.lat,
                lon: latest.lon,
              });
              onRelayToMeshtastic({
                id: `wd-from-drive-${Date.now()}`,
                fromNodeId: '!t114a01',
                fromShortName: 'GD01',
                type: latest.type,
                ssid: latest.ssid,
                mac: latest.mac,
                channel: latest.channel,
                rssiDbm: latest.rssiDbm,
                lat: latest.lat,
                lon: latest.lon,
                timestampIso: new Date().toISOString(),
                rawPacket: encoded.payload,
              });
              onOpenMeshtasticTab?.();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1C1B] hover:bg-[#102B29] border border-[#14B8A6]/55 text-[#CCFBF1]"
          >
            <Radio className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Relay Latest to T114 LoRa Mesh
          </button>
        )}
      </div>

      {uploadStatus && (
        <div
          role="status"
          className={`p-3 rounded-lg border text-xs ${
            uploadStatus.kind === 'success'
              ? 'bg-[#0B1C1B] border-[#14B8A6]/45 text-[#CCFBF1]'
              : uploadStatus.kind === 'warning'
                ? 'bg-[#1D150D] border-[#F59E0B]/45 text-[#FDE68A]'
                : 'bg-[#0B0F14] border-[#2D3B4B] text-[#CBD5E1]'
          }`}
        >
          {uploadStatus.message}
        </div>
      )}

      {/* Collected Live Mobile Sightings Table */}
      <div className="overflow-x-auto border border-[#222D3A] rounded-lg">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
              <th className="py-2.5 px-3">Type</th>
              <th className="py-2.5 px-3">SSID / Name</th>
              <th className="py-2.5 px-3">MAC / ID</th>
              <th className="py-2.5 px-3">Channel</th>
              <th className="py-2.5 px-3">RSSI</th>
              <th className="py-2.5 px-3">GPS Fix</th>
              <th className="py-2.5 px-3">Sightings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A222D]">
            {entries.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 px-4 text-center text-xs text-[#8A9DB2]">
                  0 live wardrive sightings captured yet (zero emulation). Start Live Wardrive on your Windows/Linux portable USB machine with GPS and your external adapter connected.
                </td>
              </tr>
            ) : (
              entries.slice(0, 20).map((entry) => (
                <tr key={entry.id} className="hover:bg-[#151D27]">
                  <td className="py-2 px-3 font-mono font-semibold">
                    <span className={entry.type === 'WIFI' ? 'text-[#14B8A6]' : 'text-[#38BDF8]'}>
                      {entry.type}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-medium text-[#F8FAFC]">{entry.ssid}</td>
                  <td className="py-2 px-3 font-mono text-[#9FB0C3]">{entry.mac}</td>
                  <td className="py-2 px-3 font-mono text-[#CBD5E1]">{entry.channel}</td>
                  <td className="py-2 px-3 font-mono text-[#F59E0B] tabular-nums">
                    {entry.rssiDbm} dBm
                  </td>
                  <td className="py-2 px-3 font-mono text-[#9FB0C3] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#E65C2E]" aria-hidden="true" />
                      {entry.lat.toFixed(4)}, {entry.lon.toFixed(4)}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono text-[#CBD5E1] tabular-nums">
                    {entry.sightings}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
