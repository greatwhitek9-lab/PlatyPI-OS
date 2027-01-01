/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Wi-Fi Monitor combining live passive PCAP packet capture, Band &
 * Channel Hopper (2.4 / 5 / 6 GHz PSC), EAPOL M1-M4 Handshake extraction, and
 * Real-Time Deauth Detector with automated alert logging & snippet capture.
 * Strictly passive / defensive — zero hardware transmission or injection.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  FileUp,
  KeyRound,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import {
  buildHandshakeSummaries,
  buildPcapBytes,
  computePacketStats,
  decodeBase64ToUint8Array,
  filterPackets,
  PACKET_VIEWER_OPEN_EVENT,
  parsePcapBuffer,
  type DecodedPacket,
  type HandshakeSessionSummary,
  type PacketFilterMode,
  type PacketViewerOpenDetail,
  type UnifiedWifiMonitorView,
} from '../utils/packetViewerEngine';
import {
  loadHardwareSetupStatuses,
  PLATYPI_HARDWARE_SETUP_CHANGED_EVENT,
  type HardwareAutoSetupResult,
} from '../utils/hardwareAutoSetupEngine';
import {
  buildRealBssidTallies,
  createDeauthAlertLogEntry,
  DEAUTH_MONITOR_OPEN_EVENT,
  evaluateRealDeauthWindow,
  exportDeauthAlertsCsv,
  extractDeauthEventsFromPackets,
  loadLocalDeauthAlerts,
  saveLocalDeauthAlerts,
  shouldEmitAutomatedAlert,
  type DeauthAlertLogEntry,
  type DeauthMonitorOpenDetail,
  type DeauthRatePoint,
  type RealDeauthFrameEvent,
} from '../utils/deauthRealtimeEngine';
import {
  advanceHopSequence,
  CHANNEL_HOP_PRESETS,
  getChannelsForBand,
  makeChannelTarget,
  resolveHopSequence,
  type ChannelHopPresetId,
  type WifiBandId,
  type WifiChannelTarget,
} from '../utils/wifiChannelHopper';
import { downloadTextFile } from '../utils/browserDownload';
import { playSoundCue } from '../utils/soundEffectsEngine';
import type { CaptureRecord } from '../data/seedData';
import {
  buildCaptureDownloadSet,
  buildCaptureRecordFromMonitorBuffer,
  encodeUint8ArrayToBase64,
  loadCapturesExportPrefs,
} from '../utils/capturesFolderEngine';
import { UnifiedHandshakesTab } from './UnifiedHandshakesTab';
import { UnifiedDeauthTab } from './UnifiedDeauthTab';

interface CaptureInterfaceOption {
  index: string;
  device: string;
  friendlyName: string;
  isLoopback: boolean;
  isWireless: boolean;
}

const MAX_IMPORT_PCAP_BYTES = 10 * 1024 * 1024;
const MAX_DEAUTH_EVENTS = 600;
const MAX_SPARKLINE_POINTS = 28;

function triggerBinaryDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/vnd.tcpdump.pcap' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface PacketViewerWindowProps {
  onSaveToCapturesFolder?: (capture: CaptureRecord, templateKey: string) => number;
}

export const PacketViewerWindow: React.FC<PacketViewerWindowProps> = ({
  onSaveToCapturesFolder,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeView, setActiveView] = useState<UnifiedWifiMonitorView>('packets');

  const [adapterLabel, setAdapterLabel] = useState<string | null>(null);
  const [adapterModeHint, setAdapterModeHint] = useState<string | null>(null);
  const [setupStatuses, setSetupStatuses] = useState<Record<string, HardwareAutoSetupResult>>(() =>
    loadHardwareSetupStatuses()
  );

  const [interfaces, setInterfaces] = useState<CaptureInterfaceOption[]>([]);
  const [selectedIface, setSelectedIface] = useState<string>('');
  const [tsharkInstalled, setTsharkInstalled] = useState<boolean | null>(null);
  const [isProbing, setIsProbing] = useState(false);

  // Band & Channel Hopper state
  const [hopPreset, setHopPreset] = useState<ChannelHopPresetId>('locked');
  const [lockedBand, setLockedBand] = useState<WifiBandId>('2.4');
  const [lockedChannel, setLockedChannel] = useState<number>(6);
  const [currentTarget, setCurrentTarget] = useState<WifiChannelTarget>(() =>
    makeChannelTarget(6, '2.4')
  );
  const [tunedTarget, setTunedTarget] = useState<WifiChannelTarget | null>(null);
  const [isTuningChannel, setIsTuningChannel] = useState(false);
  const hopIndexRef = useRef<number>(0);

  // Capture stream state
  const [durationSec, setDurationSec] = useState<number>(5);
  const [packetLimit, setPacketLimit] = useState<number>(120);
  const [displayFilter, setDisplayFilter] = useState<string>('');
  const [autoStream, setAutoStream] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const stopRequestedRef = useRef<boolean>(false);

  // Shared decoded packet buffer (powers Packets + Handshakes + Deauth Detector)
  const [packets, setPackets] = useState<DecodedPacket[]>([]);
  const [totalFramesScanned, setTotalFramesScanned] = useState<number>(0);
  const [sourceLabel, setSourceLabel] = useState<string>('No capture loaded yet');
  const [linkTypeLabel, setLinkTypeLabel] = useState<string>('—');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'info' | 'ok' | 'warn' | 'error'>('info');

  // Packets tab filters & selection
  const [filterMode, setFilterMode] = useState<PacketFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPacketNum, setSelectedPacketNum] = useState<number | null>(null);

  // Real-Time Deauth Detector state
  const [thresholdPerSec, setThresholdPerSec] = useState<number>(4);
  const [cooldownSec, setCooldownSec] = useState<number>(10);
  const [autoCaptureSnippet, setAutoCaptureSnippet] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [deauthEvents, setDeauthEvents] = useState<RealDeauthFrameEvent[]>([]);
  const [rateHistory, setRateHistory] = useState<DeauthRatePoint[]>([]);
  const [alerts, setAlerts] = useState<DeauthAlertLogEntry[]>(() => loadLocalDeauthAlerts());
  const [hostSyncAvailable, setHostSyncAvailable] = useState<boolean | null>(null);
  const [storageDir, setStorageDir] = useState<string | null>(null);
  const [offlineDeauthAnchorMs, setOfflineDeauthAnchorMs] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastAlertAtMsRef = useRef<number>(0);
  const prevLevelRef = useRef<'clear' | 'elevated' | 'critical'>('clear');
  const deauthEventsRef = useRef<RealDeauthFrameEvent[]>(deauthEvents);
  deauthEventsRef.current = deauthEvents;
  const thresholdRef = useRef(thresholdPerSec);
  thresholdRef.current = thresholdPerSec;
  const cooldownRef = useRef(cooldownSec);
  cooldownRef.current = cooldownSec;
  const autoSnippetRef = useRef(autoCaptureSnippet);
  autoSnippetRef.current = autoCaptureSnippet;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    saveLocalDeauthAlerts(alerts);
  }, [alerts]);

  useEffect(() => {
    const onSetupChange = () => setSetupStatuses(loadHardwareSetupStatuses());
    window.addEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
    return () => window.removeEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
  }, []);

  const hopSequence = useMemo(
    () => resolveHopSequence(hopPreset, lockedChannel, lockedBand),
    [hopPreset, lockedChannel, lockedBand]
  );

  useEffect(() => {
    hopIndexRef.current = 0;
    setCurrentTarget(hopSequence[0] ?? makeChannelTarget(lockedChannel, lockedBand));
  }, [hopSequence, lockedChannel, lockedBand]);

  const loadHostAlerts = useCallback(async () => {
    try {
      const resp = await fetch('/api/deauth/alerts');
      if (!resp.ok) {
        setHostSyncAvailable(false);
        return;
      }
      const data = await resp.json();
      if (data?.ok && Array.isArray(data.alerts)) {
        setHostSyncAvailable(true);
        setStorageDir(typeof data.storageDir === 'string' ? data.storageDir : null);
        setAlerts((prev) => {
          const byId = new Map<string, DeauthAlertLogEntry>();
          for (const a of prev) byId.set(a.id, a);
          for (const remote of data.alerts as DeauthAlertLogEntry[]) {
            const localMatch = byId.get(remote.id);
            byId.set(remote.id, {
              ...remote,
              pcapSnippetBase64: localMatch?.pcapSnippetBase64 ?? remote.pcapSnippetBase64,
            });
          }
          return Array.from(byId.values())
            .sort((a, b) => (a.timestampIso < b.timestampIso ? 1 : -1))
            .slice(0, 100);
        });
      }
    } catch {
      setHostSyncAvailable(false);
    }
  }, []);

  const probeInterfaces = useCallback(async (preferredIface?: string | null) => {
    setIsProbing(true);
    try {
      const resp = await fetch('/api/packets/interfaces');
      const data = await resp.json();
      if (resp.ok && data?.ok && Array.isArray(data.interfaces)) {
        const list = data.interfaces as CaptureInterfaceOption[];
        setInterfaces(list);
        setTsharkInstalled(Boolean(data.tsharkInstalled || data.dumpcapInstalled));
        setSelectedIface((prev) => {
          if (preferredIface) {
            const match = list.find(
              (i) => i.device === preferredIface || i.friendlyName === preferredIface
            );
            return match ? match.device : preferredIface;
          }
          if (prev && list.some((i) => i.device === prev)) return prev;
          const firstWifi = list.find((i) => i.isWireless);
          const firstNonLoop = list.find((i) => !i.isLoopback);
          return firstWifi?.device ?? firstNonLoop?.device ?? list[0]?.device ?? '';
        });
        if (data.note) {
          setStatusMessage(data.note);
          setStatusTone(data.tsharkInstalled || data.dumpcapInstalled ? 'info' : 'warn');
        }
      }
    } catch {
      setTsharkInstalled(false);
      setStatusMessage(
        'Could not reach local capture service. Use "Open .pcap" to inspect captures, handshakes, and deauth frames offline.'
      );
      setStatusTone('warn');
    } finally {
      setIsProbing(false);
    }
  }, []);

  const persistAlertToHost = useCallback(async (entry: DeauthAlertLogEntry) => {
    try {
      const resp = await fetch('/api/deauth/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (!resp.ok) {
        setHostSyncAvailable(false);
        return;
      }
      const data = await resp.json();
      if (data?.ok && data.alert) {
        setHostSyncAvailable(true);
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === entry.id
              ? {
                  ...a,
                  savedToHost: true,
                  serverDownloadUrl: data.alert.serverDownloadUrl ?? a.serverDownloadUrl,
                }
              : a
          )
        );
      }
    } catch {
      setHostSyncAvailable(false);
    }
  }, []);

  const ingestDeauthCapture = useCallback(
    (
      incomingPackets: DecodedPacket[],
      sourceMode: 'live' | 'pcap-import',
      ifaceLabel: string,
      referenceNowMs?: number
    ): { extractedCount: number; loggedAlert: DeauthAlertLogEntry | null; ratePerSec: number } => {
      const extracted = extractDeauthEventsFromPackets(incomingPackets, sourceMode);
      setTotalFramesScanned((prev) =>
        sourceMode === 'pcap-import' ? incomingPackets.length : prev + incomingPackets.length
      );

      const nextCombined =
        sourceMode === 'pcap-import'
          ? [...extracted]
          : [...extracted, ...deauthEventsRef.current];
      nextCombined.sort((a, b) => b.timestampMs - a.timestampMs);
      const bounded = nextCombined.slice(0, MAX_DEAUTH_EVENTS);
      setDeauthEvents(bounded);

      const evalNowMs =
        referenceNowMs ??
        (extracted.length > 0 ? Math.max(Date.now(), extracted[0].timestampMs) : Date.now());
      const nextAssessment = evaluateRealDeauthWindow({
        events: bounded,
        thresholdPerSec: thresholdRef.current,
        windowDurationSec: 10,
        nowMs: evalNowMs,
      });

      setRateHistory((prev) =>
        [
          ...prev,
          {
            tsMs: evalNowMs,
            ratePerSec: nextAssessment.ratePerSec,
            level: nextAssessment.level,
            hits: nextAssessment.windowCount,
          },
        ].slice(-MAX_SPARKLINE_POINTS)
      );

      const prevLevel = prevLevelRef.current;
      prevLevelRef.current = nextAssessment.level;

      const shouldLog =
        nextAssessment.activeWarning &&
        extracted.length > 0 &&
        (sourceMode === 'pcap-import' ||
          shouldEmitAutomatedAlert({
            lastAlertAtMs: lastAlertAtMsRef.current,
            nowMs: evalNowMs,
            level: nextAssessment.level,
            prevLevel,
            cooldownMs: cooldownRef.current * 1000,
          }));

      let loggedAlert: DeauthAlertLogEntry | null = null;
      if (shouldLog) {
        lastAlertAtMsRef.current = evalNowMs;
        loggedAlert = createDeauthAlertLogEntry({
          assessment: nextAssessment,
          triggerEvents: extracted,
          contextPackets: incomingPackets,
          interfaceName: ifaceLabel,
          thresholdPerSec: thresholdRef.current,
          sourceMode,
          now: new Date(evalNowMs),
          includeBase64: autoSnippetRef.current,
        });
        setAlerts((prev) => [loggedAlert!, ...prev].slice(0, 100));
        void persistAlertToHost(loggedAlert);
        if (soundRef.current) {
          playSoundCue(
            nextAssessment.level === 'critical' ? 'radar-warning-critical' : 'radar-warning-elevated',
            undefined,
            { skipIfSuspended: true }
          );
        }
      }

      return {
        extractedCount: extracted.length,
        loggedAlert,
        ratePerSec: nextAssessment.ratePerSec,
      };
    },
    [persistAlertToHost]
  );

  const loadParsedBufferIntoMonitor = useCallback(
    (
      rawBytes: Uint8Array,
      label: string,
      sourceMode: 'live' | 'pcap-import',
      ifaceNameForAlert: string,
      append: boolean
    ): boolean => {
      const parsed = parsePcapBuffer(rawBytes);
      if (!parsed.ok) {
        setStatusMessage(parsed.error || 'Capture could not be decoded.');
        setStatusTone('error');
        return false;
      }

      setLinkTypeLabel(parsed.linkTypeLabel);
      setSourceLabel(label);
      setPackets((prev) => {
        if (!append || prev.length === 0) {
          return parsed.packets.slice(0, 2500);
        }
        const baseTs = prev[0].timestampSec;
        const offsetNum = prev.length;
        const renumbered = parsed.packets.map((pkt, i) => ({
          ...pkt,
          number: offsetNum + i + 1,
          relativeTimeSec: Math.max(0, pkt.timestampSec - baseTs),
        }));
        const combined = [...prev, ...renumbered];
        return combined.length > 2500 ? combined.slice(combined.length - 2500) : combined;
      });
      if (parsed.packets.length > 0 && (!append || selectedPacketNum === null)) {
        setSelectedPacketNum(parsed.packets[0].number);
      }

      const latestMs =
        sourceMode === 'pcap-import'
          ? parsed.packets.reduce((max, p) => Math.max(max, Math.round(p.timestampSec * 1000)), 0)
          : undefined;
      setOfflineDeauthAnchorMs(latestMs && latestMs > 0 ? latestMs : null);
      const deauthSummary = ingestDeauthCapture(
        parsed.packets,
        sourceMode,
        ifaceNameForAlert,
        latestMs && latestMs > 0 ? latestMs : undefined
      );

      if (deauthSummary.loggedAlert) {
        const a = deauthSummary.loggedAlert;
        setStatusMessage(
          `ALERT LOGGED: ${a.severity.toUpperCase()} deauth spike (${a.ratePerSec.toFixed(1)}/s) · Saved ${a.pcapSnippetPacketCount}-frame PCAP snippet (${a.pcapSnippetBytes.toLocaleString()} B).`
        );
        setStatusTone(a.severity === 'critical' ? 'error' : 'warn');
      } else {
        const hsNote =
          parsed.stats.complete4WayCount > 0
            ? ` · ${parsed.stats.complete4WayCount} complete 4-way handshake(s)`
            : parsed.stats.handshakes > 0
            ? ` · ${parsed.stats.handshakes} EAPOL frame(s)`
            : '';
        const deauthNote =
          deauthSummary.extractedCount > 0
            ? ` · ${deauthSummary.extractedCount} deauth/disassoc frame(s)`
            : '';
        setStatusMessage(
          `${sourceMode === 'pcap-import' ? 'Loaded' : 'Captured'} ${parsed.packets.length} frame(s) (${parsed.linkTypeLabel})${hsNote}${deauthNote}.`
        );
        setStatusTone(
          deauthSummary.extractedCount > 0
            ? 'warn'
            : parsed.stats.handshakes > 0 || sourceMode === 'pcap-import'
            ? 'ok'
            : 'info'
        );
      }

      if (onSaveToCapturesFolder && (parsed.handshakes.length > 0 || sourceMode === 'live')) {
        const record = buildCaptureRecordFromMonitorBuffer({
          packets: parsed.packets,
          handshakes: parsed.handshakes,
          sourceLabel: label,
          interfaceName: ifaceNameForAlert,
          bandLabel: `${currentTarget.band} GHz (Ch ${currentTarget.channel})`,
        });
        onSaveToCapturesFolder(record, `${record.folder}:${record.filename}`);
        const prefs = loadCapturesExportPrefs();
        if (prefs.autoExportOnCapture) {
          const dlSet = buildCaptureDownloadSet(record, prefs.formats);
          dlSet.binaryFiles.forEach((bf) => triggerBinaryDownload(bf.bytes, bf.filename));
          dlSet.textFiles.forEach((tf) => downloadTextFile(tf.content, tf.filename, 'text/plain;charset=utf-8'));
        }
      }
      return true;
    },
    [ingestDeauthCapture, selectedPacketNum, onSaveToCapturesFolder, currentTarget]
  );

  // Listen to both Unified Monitor / Packet Viewer events and legacy Deauth Monitor open events
  useEffect(() => {
    const onPacketViewerOpen = (e: Event) => {
      const detail = (e as CustomEvent<PacketViewerOpenDetail>).detail ?? {};
      setIsOpen(true);
      setActiveView(detail.initialView ?? 'packets');
      if (detail.adapterLabel) setAdapterLabel(detail.adapterLabel);
      if (detail.currentMode !== undefined) setAdapterModeHint(detail.currentMode ?? null);
      if (detail.interfaceName) setSelectedIface(detail.interfaceName);
      if (detail.initialFilter) setFilterMode(detail.initialFilter);
      if (detail.pcapBase64) {
        try {
          loadParsedBufferIntoMonitor(
            decodeBase64ToUint8Array(detail.pcapBase64),
            detail.pcapLabel ? `Snippet: ${detail.pcapLabel}` : 'Saved PCAP Snippet',
            'pcap-import',
            detail.pcapLabel || 'snippet.pcap',
            false
          );
        } catch {
          // Ignore malformed snippet
        }
      }
      void probeInterfaces(detail.interfaceName ?? null);
      void loadHostAlerts();
    };

    const onDeauthOpen = (e: Event) => {
      const detail = (e as CustomEvent<DeauthMonitorOpenDetail>).detail ?? {};
      setIsOpen(true);
      setActiveView('deauth');
      if (detail.adapterLabel) setAdapterLabel(detail.adapterLabel);
      if (detail.currentMode !== undefined) setAdapterModeHint(detail.currentMode ?? null);
      if (detail.interfaceName) setSelectedIface(detail.interfaceName);
      void probeInterfaces(detail.interfaceName ?? null);
      void loadHostAlerts();
    };

    window.addEventListener(PACKET_VIEWER_OPEN_EVENT, onPacketViewerOpen);
    window.addEventListener(DEAUTH_MONITOR_OPEN_EVENT, onDeauthOpen);
    return () => {
      window.removeEventListener(PACKET_VIEWER_OPEN_EVENT, onPacketViewerOpen);
      window.removeEventListener(DEAUTH_MONITOR_OPEN_EVENT, onDeauthOpen);
    };
  }, [probeInterfaces, loadHostAlerts, loadParsedBufferIntoMonitor]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopRequestedRef.current = true;
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const activeAdapterStatus = useMemo(() => {
    const values = Object.values(setupStatuses);
    if (selectedIface) {
      const byIface = values.find((s) => s.interfaceName === selectedIface);
      if (byIface) return byIface;
    }
    return values.find((s) => s.detected && s.category === 'wifi') ?? null;
  }, [setupStatuses, selectedIface]);

  const effectiveModeLabel = activeAdapterStatus?.currentMode ?? adapterModeHint;

  const handshakes: HandshakeSessionSummary[] = useMemo(
    () => buildHandshakeSummaries(packets),
    [packets]
  );

  const stats = useMemo(
    () => computePacketStats(packets, handshakes),
    [packets, handshakes]
  );

  const filteredPackets = useMemo(
    () => filterPackets(packets, filterMode, searchQuery),
    [packets, filterMode, searchQuery]
  );

  const selectedPacket = useMemo(
    () => packets.find((p) => p.number === selectedPacketNum) ?? filteredPackets[0] ?? null,
    [packets, selectedPacketNum, filteredPackets]
  );

  const deauthAssessment = useMemo(() => {
    const nowMs =
      offlineDeauthAnchorMs ??
      (deauthEvents.length > 0 ? Math.max(Date.now(), deauthEvents[0].timestampMs) : Date.now());
    return evaluateRealDeauthWindow({
      events: deauthEvents,
      thresholdPerSec,
      windowDurationSec: 10,
      nowMs,
    });
  }, [deauthEvents, thresholdPerSec, offlineDeauthAnchorMs]);

  const bssidTallies = useMemo(() => buildRealBssidTallies(deauthEvents), [deauthEvents]);

  const handleTuneChannel = async (explicitTarget?: WifiChannelTarget) => {
    if (!selectedIface) {
      setStatusMessage('Select a wireless interface first to tune band/channel.');
      setStatusTone('warn');
      return;
    }
    let target = explicitTarget;
    if (!target) {
      if (hopPreset === 'locked') {
        target = makeChannelTarget(lockedChannel, lockedBand);
      } else {
        const next = advanceHopSequence(hopSequence, hopIndexRef.current);
        hopIndexRef.current = next.nextIndex;
        target = next.target;
      }
    }
    setCurrentTarget(target);
    setIsTuningChannel(true);
    try {
      const resp = await fetch('/api/packets/channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interfaceId: selectedIface,
          channel: target.channel,
          band: target.band,
        }),
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setTunedTarget(target);
        setStatusMessage(
          data.message || `Tuned ${selectedIface} to Ch ${target.channel} (${target.band} GHz · ${target.frequencyMhz} MHz).`
        );
        setStatusTone('ok');
      } else {
        setStatusMessage(
          data?.error ||
            data?.message ||
            `Could not tune ${selectedIface} to Ch ${target.channel}. Run PlatyPi elevated on host.`
        );
        setStatusTone(data?.needsElevation ? 'warn' : 'error');
      }
    } catch {
      setStatusMessage('Channel tuning requires the local PlatyPi host server (Kali/Parrot/Pi 5/Windows).');
      setStatusTone('warn');
    } finally {
      setIsTuningChannel(false);
    }
  };

  const runSingleCapture = useCallback(
    async (append: boolean, targetChannel?: WifiChannelTarget): Promise<boolean> => {
      if (!selectedIface) {
        setStatusMessage('Select a capture interface first or click "Open .pcap" offline.');
        setStatusTone('warn');
        return false;
      }
      try {
        const resp = await fetch('/api/packets/capture', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            interfaceId: selectedIface,
            durationSec,
            packetLimit,
            displayFilter: activeView === 'packets' ? displayFilter.trim() : '',
            monitorMode: (effectiveModeLabel ?? '').toLowerCase() === 'monitor',
            channel: targetChannel?.channel,
            band: targetChannel?.band,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data?.ok) {
          setStatusMessage(
            data?.error ||
              'Live capture unavailable on this host. Use "Open .pcap" to inspect captures offline.'
          );
          setStatusTone('error');
          return false;
        }
        if (typeof data.channel === 'number' && data.frequencyMhz) {
          setTunedTarget(
            makeChannelTarget(
              data.channel,
              data.band === '5' || data.band === '6' ? data.band : '2.4'
            )
          );
        }
        if (!data.pcapBase64) {
          setRateHistory((prev) =>
            [
              ...prev,
              { tsMs: Date.now(), ratePerSec: 0, level: 'clear' as const, hits: 0 },
            ].slice(-MAX_SPARKLINE_POINTS)
          );
          setStatusMessage(
            data.note ||
              `Listening on ${selectedIface}${
                targetChannel ? ` (Ch ${targetChannel.channel} / ${targetChannel.band} GHz)` : ''
              }: 0 frames in ${durationSec}s.`
          );
          setStatusTone('info');
          return true;
        }

        const rawBytes = decodeBase64ToUint8Array(data.pcapBase64);
        return loadParsedBufferIntoMonitor(
          rawBytes,
          `Live: ${selectedIface}${targetChannel ? ` Ch ${targetChannel.channel}` : ''}`,
          'live',
          selectedIface,
          append
        );
      } catch {
        setStatusMessage(
          'Could not reach PlatyPi capture bridge. Use "Open .pcap" for offline inspection.'
        );
        setStatusTone('error');
        return false;
      }
    },
    [
      selectedIface,
      durationSec,
      packetLimit,
      activeView,
      displayFilter,
      effectiveModeLabel,
      loadParsedBufferIntoMonitor,
    ]
  );

  const handleStartCapture = async () => {
    stopRequestedRef.current = false;
    setIsCapturing(true);
    let idx = hopIndexRef.current;

    try {
      let firstChunk = packets.length === 0;
      do {
        const target =
          hopPreset === 'locked'
            ? makeChannelTarget(lockedChannel, lockedBand)
            : hopSequence[idx % Math.max(1, hopSequence.length)] ?? currentTarget;
        setCurrentTarget(target);
        setStatusMessage(
          `Passively listening on ${selectedIface} · Ch ${target.channel} (${target.band} GHz · ${target.frequencyMhz} MHz)...`
        );
        setStatusTone('info');

        const ok = await runSingleCapture(!firstChunk, target);
        firstChunk = false;
        if (!ok || !autoStream || stopRequestedRef.current) break;

        if (hopPreset !== 'locked' && hopSequence.length > 1) {
          const next = advanceHopSequence(hopSequence, idx);
          idx = next.nextIndex;
          hopIndexRef.current = idx;
          setCurrentTarget(next.target);
        }
      } while (autoStream && !stopRequestedRef.current);
    } finally {
      setIsCapturing(false);
    }
  };

  const handleStopCapture = () => {
    stopRequestedRef.current = true;
    setIsCapturing(false);
    setStatusMessage('Monitor stopped.');
    setStatusTone('warn');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_PCAP_BYTES) {
      setStatusMessage('File exceeds the 10 MB browser inspection limit.');
      setStatusTone('error');
      return;
    }
    try {
      const arrayBuf = await file.arrayBuffer();
      loadParsedBufferIntoMonitor(
        new Uint8Array(arrayBuf),
        `File: ${file.name}`,
        'pcap-import',
        file.name,
        false
      );
    } catch {
      setStatusMessage('Unable to read the selected .pcap file.');
      setStatusTone('error');
    }
  };

  const handleDownloadPcap = () => {
    if (packets.length === 0) return;
    const rawPcap = buildPcapBytes(packets, packets[0]?.linkType);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const safePrefix = (selectedIface || 'capture').replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerBinaryDownload(rawPcap, `platypi-${safePrefix}-${stamp}.pcap`);
    setStatusMessage(`Exported ${packets.length} frame(s) as .pcap (${rawPcap.length.toLocaleString()} bytes).`);
    setStatusTone('ok');
  };

  const handleSaveMonitorBufferToCaptures = () => {
    if (packets.length === 0 || !onSaveToCapturesFolder) return;
    const record = buildCaptureRecordFromMonitorBuffer({
      packets,
      handshakes,
      sourceLabel,
      interfaceName: selectedIface || 'wifi-monitor',
      bandLabel: `${currentTarget.band} GHz (Ch ${currentTarget.channel})`,
    });
    const xp = onSaveToCapturesFolder(record, `${record.folder}:${record.filename}`);
    const prefs = loadCapturesExportPrefs();
    let exportedCount = 0;
    if (prefs.autoExportOnCapture) {
      const dlSet = buildCaptureDownloadSet(record, prefs.formats);
      dlSet.binaryFiles.forEach((bf) => triggerBinaryDownload(bf.bytes, bf.filename));
      dlSet.textFiles.forEach((tf) => downloadTextFile(tf.content, tf.filename, 'text/plain;charset=utf-8'));
      exportedCount = dlSet.binaryFiles.length + dlSet.textFiles.length;
    }
    setStatusMessage(
      `Saved ${record.filename} to ${record.folder}${xp > 0 ? ` (+${xp} XP)` : ''}${
        exportedCount > 0 ? ` · Auto-exported ${exportedCount} checked format(s)` : ''
      }.`
    );
    setStatusTone('ok');
  };

  const handleClearAll = () => {
    setPackets([]);
    setSelectedPacketNum(null);
    setDeauthEvents([]);
    setRateHistory([]);
    setOfflineDeauthAnchorMs(null);
    setTotalFramesScanned(0);
    setSourceLabel('Cleared');
    setLinkTypeLabel('—');
    setStatusMessage('Packet, handshake, and live deauth buffers cleared.');
    setStatusTone('info');
  };

  const handleSaveManualSnippet = () => {
    if (deauthEvents.length === 0) return;
    const entry = createDeauthAlertLogEntry({
      assessment: deauthAssessment,
      triggerEvents: deauthEvents.slice(0, 60),
      contextPackets: packets,
      interfaceName: selectedIface || 'offline-buffer',
      thresholdPerSec,
      sourceMode: 'manual',
      includeBase64: true,
    });
    setAlerts((prev) => [entry, ...prev].slice(0, 100));
    void persistAlertToHost(entry);
    setStatusMessage(
      `Saved manual PCAP snippet (${entry.pcapSnippetPacketCount} frames, ${entry.pcapSnippetBytes.toLocaleString()} B).`
    );
    setStatusTone('ok');
  };

  const handleDownloadAlertSnippet = (alert: DeauthAlertLogEntry) => {
    if (alert.pcapSnippetBase64) {
      triggerBinaryDownload(decodeBase64ToUint8Array(alert.pcapSnippetBase64), alert.pcapSnippetFilename);
      return;
    }
    if (alert.serverDownloadUrl) {
      const a = document.createElement('a');
      a.href = alert.serverDownloadUrl;
      a.download = alert.pcapSnippetFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleInspectAlertSnippet = async (alert: DeauthAlertLogEntry) => {
    let bytes: Uint8Array | null = null;
    if (alert.pcapSnippetBase64) {
      bytes = decodeBase64ToUint8Array(alert.pcapSnippetBase64);
    } else if (alert.serverDownloadUrl) {
      try {
        const resp = await fetch(alert.serverDownloadUrl);
        if (resp.ok) {
          bytes = new Uint8Array(await resp.arrayBuffer());
        }
      } catch {
        // Ignore fetch failure
      }
    }
    setActiveView('packets');
    setFilterMode('deauth');
    if (bytes) {
      loadParsedBufferIntoMonitor(
        bytes,
        `Snippet: ${alert.pcapSnippetFilename}`,
        'pcap-import',
        alert.pcapSnippetFilename,
        false
      );
    }
  };

  const handleDeleteAlert = async (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    if (hostSyncAvailable) {
      try {
        await fetch(`/api/deauth/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch {
        // Ignore
      }
    }
  };

  const handleClearAlerts = async () => {
    setAlerts([]);
    if (hostSyncAvailable) {
      try {
        await fetch('/api/deauth/alerts', { method: 'DELETE' });
      } catch {
        // Ignore
      }
    }
    setStatusMessage('Cleared automated deauth alert log and snippets.');
    setStatusTone('info');
  };

  const handleExportAlertsJson = () => {
    const clean = alerts.map(({ pcapSnippetBase64: _b64, ...rest }) => rest);
    downloadTextFile(
      JSON.stringify(
        { schema: 'platypi.deauth-alert-log.v1', exportedAt: new Date().toISOString(), alerts: clean },
        null,
        2
      ),
      'platypi-deauth-alerts.json',
      'application/json;charset=utf-8'
    );
  };

  const handleExportAlertsCsv = () => {
    downloadTextFile(exportDeauthAlertsCsv(alerts), 'platypi-deauth-alerts.csv', 'text/csv;charset=utf-8');
  };

  if (!isOpen) return null;

  const bandChannels = getChannelsForBand(lockedBand);
  const displayedChannelTarget = tunedTarget ?? currentTarget;

  return (
    <div
      className="fixed inset-0 z-[94] flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Unified Wi-Fi Monitor"
      data-testid="packet-viewer-window"
    >
      <div
        className={`flex flex-col bg-[#080D14] border border-[#2B3A4E] rounded-xl shadow-[0_28px_80px_rgba(0,0,0,0.9)] overflow-hidden transition-all ${
          isExpanded
            ? 'w-full h-full'
            : 'w-full max-w-[1260px] h-[92vh] max-h-[860px]'
        }`}
      >
        {/* Header with Unified View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#0F1622] border-b border-[#212C3C] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 shrink-0">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-display font-bold text-white whitespace-nowrap">
                  Unified Wi-Fi Monitor
                </h2>
                {effectiveModeLabel && (
                  <span
                    className={`text-[10px] font-mono font-semibold whitespace-nowrap ${
                      effectiveModeLabel === 'monitor'
                        ? 'text-emerald-300'
                        : effectiveModeLabel === 'promiscuous'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                    }`}
                  >
                    · {effectiveModeLabel} mode
                  </span>
                )}
                <span className="text-[10px] font-mono text-cyan-300 whitespace-nowrap" data-testid="current-channel-badge">
                  · Ch {displayedChannelTarget.channel} ({displayedChannelTarget.band} GHz · {displayedChannelTarget.frequencyMhz} MHz)
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#8297AF] truncate">
                {adapterLabel ? `${adapterLabel} · ` : ''}
                {sourceLabel}
                {linkTypeLabel !== '—' ? ` · ${linkTypeLabel}` : ''}
              </p>
            </div>
          </div>

          {/* 3-Tab Segmented Switcher: Packets | Handshakes | Deauth Detector */}
          <div
            role="tablist"
            aria-label="Unified Wi-Fi Monitor Views"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#080D14] border border-[#223042]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'packets'}
              data-testid="unified-tab-packets"
              onClick={() => setActiveView('packets')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeView === 'packets'
                  ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Packets</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">({stats.total})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'handshakes'}
              data-testid="unified-tab-handshakes"
              onClick={() => setActiveView('handshakes')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeView === 'handshakes'
                  ? 'bg-amber-500/20 text-amber-100 border border-amber-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Handshakes</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">({handshakes.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'deauth'}
              data-testid="unified-tab-deauth"
              onClick={() => setActiveView('deauth')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeView === 'deauth'
                  ? 'bg-rose-500/20 text-rose-100 border border-rose-400/50'
                  : deauthAssessment.activeWarning
                  ? 'text-rose-300 hover:text-rose-100 border border-rose-500/35'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Deauth Detector</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">({deauthEvents.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void probeInterfaces(selectedIface || null)}
              disabled={isProbing}
              title="Refresh capture interfaces"
              aria-label="Refresh capture interfaces"
              className="p-1.5 rounded-md hover:bg-[#1A2536] text-cyan-300 hover:text-white transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isProbing ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Restore size' : 'Maximize'}
              aria-label={isExpanded ? 'Restore size' : 'Maximize'}
              className="p-1.5 rounded-md hover:bg-[#1A2536] text-slate-300 hover:text-white transition-colors"
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              data-testid="packet-viewer-close-btn"
              onClick={() => {
                stopRequestedRef.current = true;
                setIsOpen(false);
              }}
              title="Close Unified Wi-Fi Monitor"
              aria-label="Close Unified Wi-Fi Monitor"
              className="p-1.5 rounded-md hover:bg-[#1A2536] text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Capture, Band & Channel Hopper Toolbar */}
        <div className="px-3.5 py-2 bg-[#0B121B] border-b border-[#1E2837] space-y-2 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Capture interface"
              data-testid="packet-iface-select"
              value={selectedIface}
              onChange={(e) => setSelectedIface(e.target.value)}
              className="min-w-[155px] max-w-[235px] rounded-md border border-[#2B3748] bg-[#070B10] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="">-- Select interface --</option>
              {interfaces.map((iface) => (
                <option key={iface.device} value={iface.device}>
                  {iface.isWireless ? '[Wi-Fi] ' : ''}
                  {iface.friendlyName !== iface.device
                    ? `${iface.friendlyName} (${iface.device})`
                    : iface.device}
                </option>
              ))}
              {selectedIface && !interfaces.some((i) => i.device === selectedIface) && (
                <option value={selectedIface}>{selectedIface}</option>
              )}
            </select>

            {/* Band & Channel Hopper Controls */}
            <div
              data-testid="channel-hopper-controls"
              className="flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-md border border-[#233246] bg-[#070C13]"
            >
              <Radio className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
              <select
                aria-label="Channel hop mode"
                data-testid="channel-hop-preset-select"
                value={hopPreset}
                onChange={(e) => setHopPreset(e.target.value as ChannelHopPresetId)}
                className="rounded border border-[#2B3748] bg-[#0B121B] px-2 py-1 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
              >
                {CHANNEL_HOP_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>

              {hopPreset === 'locked' && (
                <>
                  <select
                    aria-label="Wi-Fi frequency band"
                    data-testid="channel-band-select"
                    value={lockedBand}
                    onChange={(e) => {
                      const nextBand = e.target.value as WifiBandId;
                      setLockedBand(nextBand);
                      const firstCh = getChannelsForBand(nextBand)[0] ?? 6;
                      setLockedChannel(nextBand === '2.4' ? 6 : firstCh);
                    }}
                    className="rounded border border-[#2B3748] bg-[#0B121B] px-2 py-1 text-xs font-mono text-slate-200 focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="2.4">2.4 GHz</option>
                    <option value="5">5 GHz</option>
                    <option value="6">6 GHz PSC</option>
                  </select>

                  <select
                    aria-label="Wi-Fi channel"
                    data-testid="channel-number-select"
                    value={lockedChannel}
                    onChange={(e) => setLockedChannel(Number(e.target.value))}
                    className="rounded border border-[#2B3748] bg-[#0B121B] px-2 py-1 text-xs font-mono text-slate-200 focus:border-cyan-400 focus:outline-none"
                  >
                    {bandChannels.map((ch) => (
                      <option key={ch} value={ch}>
                        Ch {ch}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <button
                type="button"
                data-testid="channel-tune-btn"
                disabled={!selectedIface || isTuningChannel}
                onClick={() => void handleTuneChannel()}
                title={
                  hopPreset === 'locked'
                    ? 'Tune wireless adapter to the selected band and channel'
                    : 'Step to the next channel in this sweep and tune adapter'
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-cyan-500/40 bg-cyan-950/40 hover:bg-cyan-900/55 disabled:opacity-40 text-[11px] font-semibold text-cyan-200 whitespace-nowrap"
              >
                {isTuningChannel && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
                <span>{hopPreset === 'locked' ? 'Tune Ch' : 'Hop & Tune'}</span>
              </button>
            </div>

            <select
              aria-label="Capture window seconds"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="rounded-md border border-[#2B3748] bg-[#070B10] px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value={2}>2s sweep</option>
              <option value={3}>3s sweep</option>
              <option value={5}>5s sweep</option>
              <option value={10}>10s sweep</option>
            </select>

            <select
              aria-label="Max packets per sweep"
              value={packetLimit}
              onChange={(e) => setPacketLimit(Number(e.target.value))}
              className="rounded-md border border-[#2B3748] bg-[#070B10] px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value={50}>50 pkts</option>
              <option value={120}>120 pkts</option>
              <option value={250}>250 pkts</option>
            </select>

            <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoStream}
                onChange={(e) => setAutoStream(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
              />
              <span>Continuous</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              {!isCapturing ? (
                <button
                  type="button"
                  data-testid="packet-start-capture-btn"
                  onClick={() => void handleStartCapture()}
                  disabled={!selectedIface}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{autoStream ? 'Start Monitor' : 'Capture Live'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="packet-stop-capture-btn"
                  onClick={handleStopCapture}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs transition-colors whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".pcap,.cap"
                data-testid="packet-import-input"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                data-testid="packet-open-pcap-btn"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-cyan-500/40 bg-[#101C2A] hover:bg-[#17283B] text-cyan-200 font-semibold text-xs whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open .pcap</span>
              </button>

              <button
                type="button"
                data-testid="packet-download-pcap-btn"
                disabled={packets.length === 0}
                onClick={handleDownloadPcap}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2B3748] bg-[#131C28] hover:bg-[#1C2A3B] disabled:opacity-45 text-slate-200 font-semibold text-xs whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                <span>Save .pcap</span>
              </button>

              {onSaveToCapturesFolder && (
                <button
                  type="button"
                  data-testid="monitor-save-captures-btn"
                  disabled={packets.length === 0}
                  onClick={handleSaveMonitorBufferToCaptures}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/35 hover:bg-emerald-900/50 disabled:opacity-40 text-emerald-200 font-semibold text-xs whitespace-nowrap"
                >
                  <span>Save to /captures</span>
                </button>
              )}

              <button
                type="button"
                disabled={packets.length === 0 && deauthEvents.length === 0}
                onClick={handleClearAll}
                title="Clear captured packets & feed"
                aria-label="Clear captured packets and feed"
                className="p-1.5 rounded-md border border-[#2B3748] bg-[#131C28] hover:bg-rose-950/50 disabled:opacity-40 text-slate-300 hover:text-rose-200"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Status Bar */}
        {statusMessage && (
          <div
            data-testid="packet-status-banner"
            className={`px-4 py-1.5 border-b text-[11px] font-mono flex items-center gap-2 shrink-0 ${
              statusTone === 'error'
                ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                : statusTone === 'warn'
                ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                : statusTone === 'ok'
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                : 'bg-cyan-950/35 border-cyan-500/30 text-cyan-200'
            }`}
          >
            {isCapturing && <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />}
            <span className="truncate">{statusMessage}</span>
          </div>
        )}

        {/* View Body */}
        {activeView === 'handshakes' ? (
          <UnifiedHandshakesTab
            handshakes={handshakes}
            packets={packets}
            completeCount={stats.complete4WayCount}
            eapolFrameCount={stats.handshakes}
            onInspectHandshake={(hs) => {
              setActiveView('packets');
              setFilterMode('handshake');
              setSearchQuery(hs.bssid);
              setSelectedPacketNum(hs.frameNumbers[0] ?? null);
            }}
            onExportPcap={(bytes, filename, frameCount) => {
              triggerBinaryDownload(bytes, filename);
              setStatusMessage(`Exported ${frameCount}-frame handshake PCAP (${filename}).`);
              setStatusTone('ok');
            }}
            onSaveHandshakeToCaptures={(bytes, filename, hs, frameCount) => {
              if (!onSaveToCapturesFolder) return;
              const safeName = (hs.ssid || hs.bssid || 'handshake')
                .replace(/[^a-zA-Z0-9._-]/g, '_')
                .slice(0, 32);
              const b64 = encodeUint8ArrayToBase64(bytes);
              const record: CaptureRecord = {
                id: `cap-hs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                filename,
                folder: '/captures/handshakes',
                protocol: 'Wi-Fi',
                dataKind: 'handshakes',
                summary: `EAPOL 4-Way Handshake capture (${hs.ssid || hs.bssid} · STA ${hs.station}) · ${frameCount} frame(s)`,
                timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
                sizeBytes: bytes.length,
                frequency: hs.channel ? `Ch ${hs.channel}` : '2.4 / 5 GHz',
                sourceLabel: `Wi-Fi Handshake Monitor (${selectedIface || 'host'})`,
                framePreview: `BSSID ${hs.bssid} ↔ STA ${hs.station}\nMessages: ${hs.messagesSeen.map((m) => `M${m}`).join(', ')}\nFrames: #${hs.frameNumbers.join(', #')}`,
                wiresharkFilter: `eapol || wlan.bssid == ${hs.bssid.toLowerCase()}`,
                educationalNotes: 'EAPOL 4-way handshake exchange extracted for Wireshark inspection.',
                rawPcapBase64: b64,
                handshakeCount: hs.messagesSeen.length,
                ssid: hs.ssid ?? undefined,
                bssid: hs.bssid,
                channel: hs.channel ?? undefined,
              };
              const xp = onSaveToCapturesFolder(record, `handshake:${safeName}`);
              setStatusMessage(
                `Saved ${filename} to /captures/handshakes${xp > 0 ? ` (+${xp} XP)` : ''}.`
              );
              setStatusTone('ok');
            }}
          />
        ) : activeView === 'deauth' ? (
          <UnifiedDeauthTab
            assessment={deauthAssessment}
            events={deauthEvents}
            bssidTallies={bssidTallies}
            rateHistory={rateHistory}
            alerts={alerts}
            totalFramesScanned={totalFramesScanned}
            thresholdPerSec={thresholdPerSec}
            onChangeThreshold={setThresholdPerSec}
            cooldownSec={cooldownSec}
            onChangeCooldown={setCooldownSec}
            autoCaptureSnippet={autoCaptureSnippet}
            onChangeAutoSnippet={setAutoCaptureSnippet}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((v) => !v)}
            tsharkInstalled={tsharkInstalled}
            hostSyncAvailable={hostSyncAvailable}
            storageDir={storageDir}
            onSaveManualSnippet={handleSaveManualSnippet}
            onClearFeed={() => {
              setDeauthEvents([]);
              setTotalFramesScanned(0);
              setRateHistory([]);
            }}
            onInspectAlert={(alert) => void handleInspectAlertSnippet(alert)}
            onDownloadAlertSnippet={handleDownloadAlertSnippet}
            onDeleteAlert={(id) => void handleDeleteAlert(id)}
            onClearAlerts={() => void handleClearAlerts()}
            onExportJson={handleExportAlertsJson}
            onExportCsv={handleExportAlertsCsv}
          />
        ) : (
          <>
            {/* Packets Filter + Display Filter Row */}
            <div className="px-3.5 py-2 bg-[#090F17] border-b border-[#1A2431] flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', `All (${stats.total})`],
                    ['handshake', `Handshakes (${stats.handshakes})`],
                    ['management', `Mgmt / Beacons (${stats.management})`],
                    ['data', `Data (${stats.data})`],
                    ['deauth', `Deauth (${stats.deauthAlerts})`],
                    ['ip', `IP / LAN (${stats.ipPackets})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    data-testid={`packet-filter-${key}`}
                    aria-pressed={filterMode === key}
                    onClick={() => setFilterMode(key)}
                    className={`px-2.5 py-1 rounded-md font-semibold border transition-colors whitespace-nowrap ${
                      filterMode === key
                        ? key === 'handshake'
                          ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                          : key === 'deauth'
                          ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                          : 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100'
                        : 'bg-[#0E1621] border-[#1F2C3D] text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[240px]">
                <input
                  type="text"
                  value={displayFilter}
                  onChange={(e) => setDisplayFilter(e.target.value)}
                  placeholder="tshark filter (e.g. eapol)"
                  aria-label="Optional tshark display filter"
                  className="w-36 sm:w-44 rounded-md border border-[#243243] bg-[#070B10] px-2.5 py-1 text-[11px] font-mono text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <div className="relative flex-1 min-w-[150px] max-w-[240px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    data-testid="packet-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search SSID, MAC, proto..."
                    aria-label="Search decoded packets"
                    className="w-full rounded-md border border-[#243243] bg-[#070B10] pl-8 pr-2.5 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Quick Observed Handshakes Banner */}
            {handshakes.length > 0 && (
              <div
                data-testid="packet-handshake-strip"
                className="px-3.5 py-1.5 bg-[#14110A] border-b border-amber-500/35 shrink-0 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    {handshakes.length} Handshake{handshakes.length === 1 ? '' : 's'} ({stats.complete4WayCount} complete M1–M4):
                  </span>
                  {handshakes.slice(0, 4).map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => {
                        setFilterMode('handshake');
                        setSearchQuery(hs.bssid);
                        setSelectedPacketNum(hs.frameNumbers[0] ?? null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono ${
                        hs.complete4Way
                          ? 'bg-emerald-950/50 border-emerald-400/60 text-emerald-200'
                          : 'bg-[#1D180E] border-amber-500/40 text-amber-200'
                      }`}
                    >
                      <span className="font-semibold">{hs.ssid || hs.bssid}</span>
                      <span>
                        {hs.messagesSeen.map((m) => `M${m}`).join('·')}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('handshakes')}
                  className="text-[11px] font-semibold text-amber-300 hover:text-amber-100 whitespace-nowrap"
                >
                  Open Handshakes View →
                </button>
              </div>
            )}

            {/* Packet Table */}
            <div className="flex-1 overflow-auto min-h-0 bg-[#060A0F]">
              {filteredPackets.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2.5">
                  <Wifi className="w-8 h-8 text-slate-600" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-200">
                    {packets.length === 0
                      ? 'No packets captured or loaded yet'
                      : 'No packets match your current filter'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                    {packets.length === 0
                      ? tsharkInstalled === false
                        ? 'tshark/dumpcap was not found on this host. Click "Open .pcap" to inspect saved captures, handshakes, and deauth frames offline.'
                        : 'Select a band/channel above and click "Capture Live" (or "Open .pcap") to inspect packets, EAPOL handshakes, and deauth bursts together.'
                      : 'Clear the search box or switch back to "All" frames.'}
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px] font-mono">
                  <thead className="sticky top-0 z-10 bg-[#0D1520] border-b border-[#223042] text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-1.5 px-2.5 w-12">#</th>
                      <th className="py-1.5 px-2 w-20">Time</th>
                      <th className="py-1.5 px-2 w-20">Proto</th>
                      <th className="py-1.5 px-2">Source</th>
                      <th className="py-1.5 px-2">Destination</th>
                      <th className="py-1.5 px-2 hidden lg:table-cell">BSSID / SSID</th>
                      <th className="py-1.5 px-2 w-20 hidden sm:table-cell">Ch / dBm</th>
                      <th className="py-1.5 px-2 w-14">Len</th>
                      <th className="py-1.5 px-2">Info</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111A26]">
                    {filteredPackets.map((pkt) => {
                      const isSel = selectedPacket?.number === pkt.number;
                      const rowTint =
                        pkt.category === 'handshake'
                          ? isSel
                            ? 'bg-amber-500/30 text-amber-50'
                            : 'bg-amber-950/25 text-amber-100 hover:bg-amber-900/30'
                          : pkt.category === 'deauth'
                          ? isSel
                            ? 'bg-rose-500/30 text-rose-50'
                            : 'bg-rose-950/25 text-rose-200 hover:bg-rose-900/30'
                          : isSel
                          ? 'bg-cyan-500/25 text-white'
                          : pkt.frameTypeLabel === 'Beacon'
                          ? 'text-cyan-100/90 hover:bg-[#101A26]'
                          : 'text-slate-300 hover:bg-[#101A26]';
                      return (
                        <tr
                          key={pkt.number}
                          data-testid={`packet-row-${pkt.number}`}
                          onClick={() => setSelectedPacketNum(pkt.number)}
                          className={`cursor-pointer transition-colors ${rowTint}`}
                        >
                          <td className="py-1 px-2.5 text-slate-400 tabular-nums">{pkt.number}</td>
                          <td className="py-1 px-2 tabular-nums">{pkt.relativeTimeSec.toFixed(4)}</td>
                          <td className="py-1 px-2 font-bold">
                            {pkt.category === 'handshake' ? (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <KeyRound className="w-2.5 h-2.5" aria-hidden="true" />
                                {pkt.protocol}
                              </span>
                            ) : pkt.category === 'deauth' ? (
                              <span className="inline-flex items-center gap-1 text-rose-300">
                                <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                                {pkt.frameTypeLabel}
                              </span>
                            ) : (
                              pkt.protocol
                            )}
                          </td>
                          <td className="py-1 px-2 truncate max-w-[155px]">{pkt.source}</td>
                          <td className="py-1 px-2 truncate max-w-[155px]">{pkt.destination}</td>
                          <td className="py-1 px-2 truncate max-w-[180px] hidden lg:table-cell text-cyan-300/90">
                            {pkt.ssid ? `${pkt.ssid}` : pkt.bssid ?? '—'}
                          </td>
                          <td className="py-1 px-2 whitespace-nowrap hidden sm:table-cell text-slate-400">
                            {pkt.channel ? `Ch ${pkt.channel}` : '—'}
                            {pkt.rssiDbm !== null ? ` / ${pkt.rssiDbm}` : ''}
                          </td>
                          <td className="py-1 px-2 tabular-nums text-slate-400">{pkt.capturedLen}</td>
                          <td className="py-1 px-2 truncate max-w-[320px]">{pkt.info}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Selected Frame Inspector Pane */}
            {selectedPacket && (
              <div
                data-testid="packet-inspector-pane"
                className="border-t border-[#223042] bg-[#0B1119] px-4 py-2.5 shrink-0 space-y-1.5 text-[11px] font-mono max-h-[168px] overflow-y-auto"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-200">
                  <span>
                    <strong className="text-cyan-300">Frame #{selectedPacket.number}</strong> ·{' '}
                    {selectedPacket.frameTypeLabel} · {selectedPacket.capturedLen}B captured (
                    {selectedPacket.originalLen}B on wire)
                    {selectedPacket.bssid ? ` · BSSID ${selectedPacket.bssid}` : ''}
                    {selectedPacket.ssid ? ` · SSID "${selectedPacket.ssid}"` : ''}
                    {selectedPacket.frequencyMhz ? ` · ${selectedPacket.frequencyMhz} MHz` : ''}
                    {selectedPacket.rssiDbm !== null ? ` · ${selectedPacket.rssiDbm} dBm` : ''}
                  </span>
                </div>

                {selectedPacket.eapol && (
                  <div className="rounded border border-amber-500/40 bg-amber-950/25 px-2.5 py-1.5 text-amber-100 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-bold text-amber-300">
                      {selectedPacket.eapol.roleLabel}
                    </span>
                    <span>KeyInfo: 0x{selectedPacket.eapol.keyInfoRaw.toString(16).padStart(4, '0')}</span>
                    <span>Replay: {selectedPacket.eapol.replayCounter}</span>
                    <span>Nonce: {selectedPacket.eapol.nonceHexPrefix}…</span>
                    <span>MIC: {selectedPacket.eapol.hasMicBytes ? 'present' : 'zero'}</span>
                    <span>
                      Flags:{' '}
                      {[
                        selectedPacket.eapol.isPairwise ? 'Pairwise' : 'Group',
                        selectedPacket.eapol.hasInstall ? 'Install' : '',
                        selectedPacket.eapol.hasAck ? 'Ack' : '',
                        selectedPacket.eapol.hasMic ? 'MIC' : '',
                        selectedPacket.eapol.isSecure ? 'Secure' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}

                <div className="text-[10px] text-slate-400 break-all leading-relaxed bg-[#060A0F] rounded px-2.5 py-1.5 border border-[#192330]">
                  {selectedPacket.hexPreview}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
