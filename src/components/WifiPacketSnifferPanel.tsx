/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Copy,
  Download,
  FileCode2,
  FolderPlus,
  KeyRound,
  Play,
  Radio,
  Search,
  Send,
  Settings2,
  Square,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import { downloadBinaryFile } from '../utils/browserDownload';
import {
  aggregateWifiApSummaries,
  buildWifiSnifferCaptureRecord,
  buildWifiSnifferPcapBytes,
  computeWifiSnifferStats,
  create80211ReferenceBurstPackets,
  filterWifiSnifferPackets,
  formatWifiHexAsciiRows,
  type LiveWifiScanDetectionLike,
  parseWifiIngestText,
  parseWifiScanDetectionsToPackets,
  type WifiSnifferCategory,
  type WifiSnifferFilter,
  type WifiSnifferPacket,
} from '../utils/wifiPacketSnifferEngine';

export interface WifiPacketSnifferPanelProps {
  onCaptureCollected?: (capture: CaptureRecord, templateKey: string) => number;
  onSaveToBackendCaptures?: (capture: CaptureRecord) => Promise<void> | void;
  onOpenExportSettings?: () => void;
}

type BandScope = '2.4,5,6' | '2.4' | '5' | '6';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const WifiPacketSnifferPanel: React.FC<WifiPacketSnifferPanelProps> = ({
  onCaptureCollected,
  onSaveToBackendCaptures,
  onOpenExportSettings,
}) => {
  const [packets, setPackets] = useState<WifiSnifferPacket[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bandScope, setBandScope] = useState<BandScope>('2.4,5,6');
  const [statusMessage, setStatusMessage] = useState(
    'Wi-Fi / AP sniffer standby (0 frames). Click Start Live Sniffer to poll host Wi-Fi interfaces, load an 802.11 test burst, or ingest raw hex / tshark frames.'
  );
  const [filter, setFilter] = useState<WifiSnifferFilter>({
    category: 'all',
    channel: 'all',
    selectedBssid: null,
    query: '',
  });
  const [selectedPacketId, setSelectedPacketId] = useState<string | null>(null);
  const [ingestText, setIngestText] = useState('');
  const [copiedHex, setCopiedHex] = useState(false);

  const nextSeqRef = useRef(1);
  const sessionStartRef = useRef(Date.now());
  const pollTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const seenSweepKeysRef = useRef<Set<string>>(new Set());

  const aps = useMemo(() => aggregateWifiApSummaries(packets), [packets]);
  const stats = useMemo(() => computeWifiSnifferStats(packets, aps), [packets, aps]);
  const filteredPackets = useMemo(() => filterWifiSnifferPackets(packets, filter), [packets, filter]);

  const discoveredChannels = useMemo(() => {
    const chSet = new Set<number>();
    for (const pkt of packets) {
      if (pkt.channel > 0) chSet.add(pkt.channel);
    }
    return Array.from(chSet).sort((a, b) => a - b);
  }, [packets]);

  const selectedPacket = useMemo(() => {
    if (filteredPackets.length === 0) return packets[0] ?? null;
    if (selectedPacketId) {
      const match = packets.find((p) => p.id === selectedPacketId);
      if (match) return match;
    }
    return filteredPackets[0] ?? null;
  }, [packets, filteredPackets, selectedPacketId]);

  const hexDumpRows = useMemo(
    () => (selectedPacket ? formatWifiHexAsciiRows(selectedPacket.rawBytes) : []),
    [selectedPacket]
  );

  const appendPackets = useCallback((incoming: WifiSnifferPacket[]) => {
    if (incoming.length === 0) return;
    setPackets((prev) => {
      const combined = [...incoming, ...prev];
      return combined.slice(0, 1500);
    });
  }, []);

  const stopSniffer = useCallback((reason?: string) => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    setIsCapturing(false);
    if (reason) setStatusMessage(reason);
  }, []);

  useEffect(() => {
    return () => {
      stopSniffer();
    };
  }, [stopSniffer]);

  const pollHostWifiOnce = useCallback(async (): Promise<{ count: number; note: string }> => {
    try {
      const resp = await fetch(`/api/live/wifi-scan?bands=${encodeURIComponent(bandScope)}`);
      if (!resp.ok) {
        return { count: 0, note: 'Host Wi-Fi scan bridge unreachable.' };
      }
      const data = (await resp.json()) as {
        detections?: LiveWifiScanDetectionLike[];
        note?: string;
        hardwareAvailable?: boolean;
      };
      const detections = Array.isArray(data.detections) ? data.detections : [];
      const fresh: LiveWifiScanDetectionLike[] = [];
      for (const det of detections) {
        const key = `${det.bssid ?? ''}|${det.channel ?? ''}|${det.rssiDbm ?? ''}|${det.ssid ?? ''}`;
        if (seenSweepKeysRef.current.has(key)) continue;
        seenSweepKeysRef.current.add(key);
        fresh.push(det);
      }

      if (fresh.length > 0) {
        const converted = parseWifiScanDetectionsToPackets(
          fresh,
          nextSeqRef.current,
          sessionStartRef.current
        );
        nextSeqRef.current += converted.length;
        appendPackets(converted);
        setSelectedPacketId((prev) => prev ?? converted[0]?.id ?? null);
      }

      return {
        count: fresh.length,
        note:
          typeof data.note === 'string' && data.note.trim().length > 0
            ? data.note
            : `Scanned host Wi-Fi interfaces (${detections.length} AP(s) visible).`,
      };
    } catch {
      return { count: 0, note: 'Host Wi-Fi scan unavailable in this browser sandbox.' };
    }
  }, [appendPackets, bandScope]);

  const handleToggleLiveSniffer = async () => {
    if (isCapturing) {
      stopSniffer('Wi-Fi / AP sniffer stopped. Captured frames and AP telemetry remain ready for inspection and /captures export.');
      return;
    }

    sessionStartRef.current = Date.now();
    seenSweepKeysRef.current.clear();
    setElapsedSec(0);
    setIsCapturing(true);

    clockTimerRef.current = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    const first = await pollHostWifiOnce();
    setStatusMessage(
      `Live Wi-Fi / AP sniffer active (${bandScope} GHz): ${first.note}`
    );

    pollTimerRef.current = window.setInterval(() => {
      void pollHostWifiOnce();
    }, 3500);
  };

  const handleLoadTestBurst = () => {
    const burst = create80211ReferenceBurstPackets(nextSeqRef.current, sessionStartRef.current);
    nextSeqRef.current += burst.length;
    appendPackets(burst);
    setSelectedPacketId(burst[0]?.id ?? null);
    setStatusMessage(
      `Loaded ${burst.length} real IEEE 802.11 frames (CorpLab-WPA3 Beacon, GuestPortal-Open Beacon, EAPOL M1 & M2 handshake pair, and Deauth Reason 7).`
    );
  };

  const handleIngestFrames = () => {
    const trimmed = ingestText.trim();
    if (!trimmed) {
      setStatusMessage(
        'Enter AP|SSID|BSSID|CH|RSSI|SECURITY, EAPOL|SSID|BSSID|STA|M1|CH|RSSI, raw 802.11 hex, or tshark/tcpdump summary lines.'
      );
      return;
    }
    const parsed = parseWifiIngestText(trimmed, nextSeqRef.current, sessionStartRef.current);
    if (parsed.length === 0) {
      setStatusMessage('No valid 802.11 frames parsed from input.');
      return;
    }
    nextSeqRef.current += parsed.length;
    appendPackets(parsed);
    setSelectedPacketId(parsed[0]?.id ?? null);
    setIngestText('');
    setStatusMessage(`Dissected ${parsed.length} IEEE 802.11 frame(s) into the live Wi-Fi capture stream.`);
  };

  const handleSaveToCaptures = async () => {
    if (packets.length === 0) {
      setStatusMessage('Capture or ingest at least 1 IEEE 802.11 frame before saving to /captures.');
      return;
    }
    const record = buildWifiSnifferCaptureRecord(packets, aps);
    const granted = onCaptureCollected?.(record, `wifi-sniffer:${record.filename}`) ?? 0;
    await onSaveToBackendCaptures?.(record);
    setStatusMessage(
      `Saved ${record.filename} into ${record.folder} (${packets.length} frames, ${aps.length} APs)${
        granted > 0 ? ` (+${granted} XP)` : ''
      }.`
    );
  };

  const handleExportPcap = async () => {
    if (packets.length === 0) {
      setStatusMessage('Capture at least 1 frame before exporting a .pcap binary.');
      return;
    }
    const bytes = buildWifiSnifferPcapBytes(packets);
    const record = buildWifiSnifferCaptureRecord(packets, aps);
    downloadBinaryFile(bytes, record.filename, 'application/vnd.tcpdump.pcap');
    onCaptureCollected?.(record, `wifi-sniffer-pcap:${record.filename}`);
    await onSaveToBackendCaptures?.(record);
    setStatusMessage(
      `Downloaded ${record.filename} (${bytes.length.toLocaleString()} B) and saved to ${record.folder}.`
    );
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(true);
      window.setTimeout(() => setCopiedHex(false), 1500);
    } catch {
      setCopiedHex(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-5" data-testid="wifi-packet-sniffer-panel">
      {/* Top Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#14B8A6]">
            <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Real-Time IEEE 802.11 Wi-Fi / AP Packet Capture Sniffer</span>
            <span aria-hidden="true">·</span>
            <span className={isCapturing ? 'text-[#4ADE80]' : 'text-[#8A9DB2]'}>
              {isCapturing ? `Sniffing ${formatElapsed(elapsedSec)}` : 'Standby'}
            </span>
          </div>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            AP Beacons, EAPOL M1–M4 Handshakes &amp; Deauth Stream
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Wi-Fi sniffer band filter"
            data-testid="wifi-sniffer-band-select"
            value={bandScope}
            onChange={(e) => setBandScope(e.target.value as BandScope)}
            className="px-3 py-2 text-xs font-mono rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC]"
          >
            <option value="2.4,5,6">All Bands (2.4 / 5 / 6 GHz)</option>
            <option value="2.4">2.4 GHz Only</option>
            <option value="5">5 GHz Only</option>
            <option value="6">6 GHz PSC</option>
          </select>

          <button
            type="button"
            data-testid="wifi-sniffer-toggle-btn"
            onClick={() => void handleToggleLiveSniffer()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isCapturing
                ? 'bg-[#E65C2E] hover:bg-[#D14D20] text-white'
                : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412]'
            }`}
          >
            {isCapturing ? (
              <>
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                Stop Sniffer
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Start Live Sniffer
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="wifi-sniffer-test-burst-btn"
            onClick={handleLoadTestBurst}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Load 802.11 Test Burst
          </button>

          <button
            type="button"
            data-testid="wifi-sniffer-save-captures-btn"
            disabled={packets.length === 0}
            onClick={() => void handleSaveToCaptures()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-45 text-white whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Save to captures/
          </button>
        </div>
      </div>

      {/* Telemetry & Quick Actions Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums text-[#CBD5E1]">
          <span>
            Frames: <strong className="text-[#F8FAFC]" data-testid="wifi-sniffer-total-count">{stats.totalCount}</strong>
          </span>
          <span aria-hidden="true" className="text-[#334155]">·</span>
          <span>
            APs: <strong className="text-[#14B8A6]" data-testid="wifi-sniffer-ap-count">{stats.apCount}</strong>
          </span>
          <span aria-hidden="true" className="text-[#334155]">·</span>
          <span>
            Beacons: <strong className="text-[#38BDF8]">{stats.beaconCount}</strong>
          </span>
          <span aria-hidden="true" className="text-[#334155]">·</span>
          <span>
            EAPOL: <strong className="text-[#F59E0B]" data-testid="wifi-sniffer-eapol-count">{stats.handshakeCount}</strong>
          </span>
          <span aria-hidden="true" className="text-[#334155]">·</span>
          <span>
            Deauth: <strong className={stats.deauthCount > 0 ? 'text-rose-400' : 'text-[#CBD5E1]'}>{stats.deauthCount}</strong>
          </span>
          {stats.avgRssiDbm !== null && (
            <>
              <span aria-hidden="true" className="text-[#334155]">·</span>
              <span>
                Avg RSSI: <strong className="text-[#F8FAFC]">{stats.avgRssiDbm} dBm</strong>
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="wifi-sniffer-export-pcap-btn"
            disabled={packets.length === 0}
            onClick={() => void handleExportPcap()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#161E28] disabled:opacity-45 text-[#14B8A6] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export .pcap
          </button>

          {onOpenExportSettings && (
            <button
              type="button"
              onClick={onOpenExportSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#161E28] text-[#CBD5E1] whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
              Export Settings
            </button>
          )}

          <button
            type="button"
            data-testid="wifi-sniffer-clear-btn"
            onClick={() => {
              setPackets([]);
              setSelectedPacketId(null);
              setFilter({ category: 'all', channel: 'all', selectedBssid: null, query: '' });
              setStatusMessage('Cleared Wi-Fi / AP capture buffer.');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#1E2936] text-[#9FB0C3] hover:text-white whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      <p
        role="status"
        className="text-xs text-[#CBD5E1] bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3.5 py-2"
      >
        {statusMessage}
      </p>

      {/* Discovered Access Points Table */}
      <div className="rounded-xl border border-[#222D3A] bg-[#0B0F14] overflow-hidden" data-testid="wifi-sniffer-ap-table">
        <div className="px-4 py-2.5 border-b border-[#222D3A] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span className="font-semibold text-[#F8FAFC]">
              Discovered Access Points ({aps.length})
            </span>
            <span className="text-[#8A9DB2] hidden sm:inline">
              · Click any AP row to filter frames by BSSID
            </span>
          </div>
          {filter.selectedBssid && (
            <button
              type="button"
              onClick={() => setFilter((prev) => ({ ...prev, selectedBssid: null }))}
              className="text-[11px] font-mono text-[#14B8A6] hover:underline"
            >
              Clearing filter: {filter.selectedBssid}
            </button>
          )}
        </div>

        {aps.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[#8A9DB2]">
            0 Access Points observed yet. Start Live Sniffer or click Load 802.11 Test Burst above.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-56 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                <tr>
                  <th className="py-2 px-3">SSID / Vendor</th>
                  <th className="py-2 px-3">BSSID</th>
                  <th className="py-2 px-3">Ch / Band</th>
                  <th className="py-2 px-3">Security</th>
                  <th className="py-2 px-3">Handshake</th>
                  <th className="py-2 px-3 text-right">Peak RSSI</th>
                  <th className="py-2 px-3 text-right">Frames</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D] tabular-nums">
                {aps.map((ap) => {
                  const isBssidFiltered = filter.selectedBssid === ap.bssid;
                  return (
                    <tr
                      key={ap.bssid}
                      data-testid={`wifi-ap-row-${ap.bssid}`}
                      onClick={() =>
                        setFilter((prev) => ({
                          ...prev,
                          selectedBssid: prev.selectedBssid === ap.bssid ? null : ap.bssid,
                        }))
                      }
                      className={`cursor-pointer transition-colors ${
                        isBssidFiltered ? 'bg-[#14B8A6]/15' : 'hover:bg-[#141C26]'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="font-semibold text-[#F8FAFC]">{ap.ssid}</div>
                        <div className="text-[11px] text-[#8A9DB2]">{ap.vendorHint}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">{ap.bssid}</td>
                      <td className="py-2 px-3 font-mono text-[#9FB0C3] whitespace-nowrap">
                        Ch {ap.channel} · {ap.band}
                      </td>
                      <td className="py-2 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">{ap.security}</td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {ap.eapolMessages.length > 0 ? (
                          <span className="text-amber-300 font-semibold">
                            {ap.eapolMessages.map((m) => `M${m}`).join('·')}
                            {ap.hasCompleteHandshake ? ' (4-Way)' : ap.hasPairwiseHandshake ? ' (Pairwise)' : ''}
                          </span>
                        ) : ap.deauthCount > 0 ? (
                          <span className="text-rose-400 font-semibold">Deauth x{ap.deauthCount}</span>
                        ) : (
                          <span className="text-[#64748B]">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-right text-[#F59E0B] whitespace-nowrap">
                        {ap.peakRssiDbm !== null ? `${ap.peakRssiDbm} dBm` : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-right text-[#CBD5E1] whitespace-nowrap">
                        {ap.frameCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Category / Channel / Search Filter Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
            {(
              [
                ['all', 'All Frames'],
                ['management', 'Beacons & Probes'],
                ['handshake', 'EAPOL Handshakes'],
                ['deauth', 'Deauth / Alerts'],
              ] as Array<['all' | WifiSnifferCategory, string]>
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                data-testid={`wifi-sniffer-filter-${cat}`}
                onClick={() => setFilter((prev) => ({ ...prev, category: cat }))}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter.category === cat
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter Wi-Fi packets by channel"
            value={String(filter.channel)}
            onChange={(e) => {
              const v = e.target.value;
              setFilter((prev) => ({
                ...prev,
                channel: v === 'all' ? 'all' : Number.parseInt(v, 10),
              }));
            }}
            className="px-3 py-2 text-xs font-mono rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
          >
            <option value="all">All Channels</option>
            {discoveredChannels.map((ch) => (
              <option key={ch} value={ch}>
                Ch {ch}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-3.5 h-3.5 text-[#8A9DB2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search captured Wi-Fi frames"
            data-testid="wifi-sniffer-search-input"
            value={filter.query}
            onChange={(e) => setFilter((prev) => ({ ...prev, query: e.target.value }))}
            placeholder="Search SSID, BSSID, EAPOL, hex..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
          />
        </div>
      </div>

      {/* Main Split: Live Packet Stream + Frame Dissector & Ingest */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live 802.11 Packet Stream */}
        <div className="lg:col-span-7 rounded-xl border border-[#222D3A] bg-[#0B0F14] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#222D3A] flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">Live 802.11 Packet Stream</span>
            <span className="font-mono text-[#8A9DB2] tabular-nums">
              Showing {filteredPackets.length} of {packets.length}
            </span>
          </div>
          <div className="overflow-x-auto max-h-[430px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs" data-testid="wifi-sniffer-stream-table">
              <thead className="sticky top-0 bg-[#0D1218] border-b border-[#222D3A] text-[11px] text-[#8A9DB2]">
                <tr>
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Frame</th>
                  <th className="py-2 px-3">SSID / BSSID</th>
                  <th className="py-2 px-3">Ch</th>
                  <th className="py-2 px-3">Summary</th>
                  <th className="py-2 px-3 text-right">RSSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222D] tabular-nums">
                {filteredPackets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-xs text-[#8A9DB2]">
                      {packets.length === 0
                        ? 'No IEEE 802.11 frames captured yet. Start Live Sniffer or load the 802.11 reference burst.'
                        : 'No captured frames match the current filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredPackets.map((pkt) => {
                    const isSel = selectedPacket?.id === pkt.id;
                    return (
                      <tr
                        key={pkt.id}
                        data-testid={`wifi-sniffer-row-${pkt.seq}`}
                        onClick={() => setSelectedPacketId(pkt.id)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-[#172330]' : 'hover:bg-[#131B24]'
                        }`}
                      >
                        <td className="py-2 px-3 font-mono text-[#8A9DB2]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPacketId(pkt.id);
                            }}
                            className="font-mono text-[#F8FAFC] hover:text-[#14B8A6]"
                          >
                            {pkt.seq}
                          </button>
                        </td>
                        <td className="py-2 px-3 font-mono whitespace-nowrap">
                          {pkt.category === 'handshake' ? (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                              <KeyRound className="w-3 h-3" aria-hidden="true" />
                              {pkt.frameKind}
                            </span>
                          ) : pkt.category === 'deauth' ? (
                            <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              {pkt.frameKind}
                            </span>
                          ) : (
                            <span className="text-[#14B8A6] font-semibold">{pkt.frameKind}</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#F8FAFC] truncate max-w-[140px]">
                            {pkt.ssid}
                          </div>
                          <div className="font-mono text-[11px] text-[#8A9DB2]">{pkt.bssid}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">
                          Ch {pkt.channel}
                        </td>
                        <td className="py-2 px-3 text-[#CBD5E1] max-w-[210px] truncate">
                          {pkt.decodedSummary}
                        </td>
                        <td className="py-2 px-3 font-mono text-right text-[#F59E0B] whitespace-nowrap">
                          {pkt.rssiDbm !== null ? `${pkt.rssiDbm} dBm` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 802.11 Frame Dissector + Raw Hex / tshark Ingest */}
        <div className="lg:col-span-5 space-y-4">
          <div
            data-testid="wifi-sniffer-inspector"
            className="rounded-xl border border-[#222D3A] bg-[#0B0F14] p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-[#222D3A] pb-2.5">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  802.11 Frame Dissector
                </h3>
              </div>
              {selectedPacket && (
                <span className="font-mono text-xs text-[#8A9DB2] tabular-nums">
                  #{selectedPacket.seq} · {selectedPacket.byteLength} B
                </span>
              )}
            </div>

            {!selectedPacket ? (
              <p className="text-xs text-[#8A9DB2] py-3">
                Select any frame from the live stream to inspect IEEE 802.11 headers, tagged Information Elements, and hex bytes.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] bg-[#11161D] border border-[#222D3A] rounded-lg p-3">
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">Frame / Security</span>
                    <span className="text-[#14B8A6] font-semibold">
                      {selectedPacket.frameKind} ({selectedPacket.security})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">SSID / Band</span>
                    <span className="text-[#F8FAFC] font-semibold truncate block">
                      {selectedPacket.ssid} · Ch {selectedPacket.channel} ({selectedPacket.freqMhz} MHz)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">BSSID / Src</span>
                    <span className="text-[#CBD5E1] break-all">
                      {selectedPacket.bssid} ({selectedPacket.sourceMac})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block font-sans">Destination</span>
                    <span className="text-[#CBD5E1] break-all">{selectedPacket.destMac}</span>
                  </div>
                </div>

                {selectedPacket.infoElements.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#F8FAFC] block">
                      Tagged Information Elements ({selectedPacket.infoElements.length})
                    </span>
                    <div className="divide-y divide-[#1E2936] border border-[#222D3A] rounded-lg bg-[#11161D] max-h-32 overflow-y-auto">
                      {selectedPacket.infoElements.map((ie, idx) => (
                        <div
                          key={`${ie.tagHex}-${idx}`}
                          className="px-2.5 py-1.5 flex items-start justify-between gap-2 font-mono text-[11px]"
                        >
                          <span className="text-[#38BDF8] shrink-0">
                            {ie.tagHex} {ie.tagName}
                          </span>
                          <span className="text-[#F8FAFC] text-right break-all">{ie.decoded}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F8FAFC]">Frame Hex &amp; ASCII</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyHex(selectedPacket.rawHex)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#9FB0C3] hover:text-white"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      {copiedHex ? 'Copied' : 'Copy Hex'}
                    </button>
                  </div>
                  <div className="rounded-lg bg-[#090C10] border border-[#222D3A] p-2.5 font-mono text-[11px] space-y-0.5 max-h-32 overflow-y-auto tabular-nums">
                    {hexDumpRows.map((row) => (
                      <div key={row.offsetHex} className="whitespace-pre text-[#CBD5E1]">
                        <span className="text-[#64748B]">{row.offsetHex}:</span>{' '}
                        <span className="text-[#5EEAD4]">{row.hexCols}</span>{' '}
                        <span className="text-[#8A9DB2]">| {row.ascii}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#222D3A] bg-[#0B0F14] p-4 space-y-2.5">
            <label htmlFor="wifi-sniffer-ingest-input" className="block text-xs font-semibold text-[#F8FAFC]">
              Ingest 802.11 Hex, AP/EAPOL Lines, or tshark Output
            </label>
            <textarea
              id="wifi-sniffer-ingest-input"
              data-testid="wifi-sniffer-ingest-input"
              rows={3}
              value={ingestText}
              onChange={(e) => setIngestText(e.target.value)}
              placeholder={`AP|LabAP|18:E8:29:11:22:33|36|-48|WPA3-SAE\nEAPOL|LabAP|18:E8:29:11:22:33|D8:3A:DD:77:88:99|M1|36|-49`}
              className="w-full px-3 py-2 rounded-lg bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] font-mono text-xs placeholder:text-[#5B6E82] focus:outline-none focus:border-[#14B8A6]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#8A9DB2]">
                Supports AP|..., EAPOL|..., raw hex, and tshark summaries
              </span>
              <button
                type="button"
                data-testid="wifi-sniffer-ingest-btn"
                onClick={handleIngestFrames}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Ingest Frames
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
