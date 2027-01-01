/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Download, Eye, FolderPlus, KeyRound, ShieldCheck } from 'lucide-react';
import {
  buildPcapBytes,
  type DecodedPacket,
  type HandshakeSessionSummary,
} from '../utils/packetViewerEngine.ts';

interface UnifiedHandshakesTabProps {
  handshakes: HandshakeSessionSummary[];
  packets: DecodedPacket[];
  completeCount: number;
  eapolFrameCount: number;
  onInspectHandshake: (hs: HandshakeSessionSummary) => void;
  onExportPcap: (bytes: Uint8Array, filename: string, frameCount: number) => void;
  onSaveHandshakeToCaptures?: (bytes: Uint8Array, filename: string, hs: HandshakeSessionSummary, frameCount: number) => void;
}

export const UnifiedHandshakesTab: React.FC<UnifiedHandshakesTabProps> = ({
  handshakes,
  packets,
  completeCount,
  eapolFrameCount,
  onInspectHandshake,
  onExportPcap,
  onSaveHandshakeToCaptures,
}) => {
  const pairwiseReadyCount = handshakes.filter((h) => h.hasPairwiseMinimum).length;

  const collectSessionPcap = (
    hs: HandshakeSessionSummary
  ): { bytes: Uint8Array; filename: string; frameCount: number } | null => {
    const eapolSet = new Set(hs.frameNumbers);
    const bssidLower = hs.bssid.toLowerCase();
    const collected: DecodedPacket[] = [];
    let beaconAdded = false;

    for (const pkt of packets) {
      if (!pkt.rawBytes || pkt.rawBytes.length === 0) continue;
      if (eapolSet.has(pkt.number)) {
        collected.push(pkt);
        continue;
      }
      if (
        !beaconAdded &&
        pkt.category === 'management' &&
        (pkt.frameTypeLabel === 'Beacon' || pkt.frameTypeLabel === 'Probe Resp') &&
        pkt.bssid?.toLowerCase() === bssidLower
      ) {
        collected.push(pkt);
        beaconAdded = true;
      }
    }

    if (collected.length === 0) return null;
    collected.sort((a, b) => a.timestampSec - b.timestampSec);
    const bytes = buildPcapBytes(collected, collected[0]?.linkType);
    const safeName = (hs.ssid || hs.bssid || 'handshake')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 32);
    return {
      bytes,
      filename: `handshake_${safeName}.pcap`,
      frameCount: collected.length,
    };
  };

  const handleExportSessionPcap = (hs: HandshakeSessionSummary) => {
    const res = collectSessionPcap(hs);
    if (!res) return;
    onExportPcap(res.bytes, res.filename.replace(/^handshake_/, 'platypi-hs-'), res.frameCount);
  };

  const handleSaveSessionToCaptures = (hs: HandshakeSessionSummary) => {
    if (!onSaveHandshakeToCaptures) return;
    const res = collectSessionPcap(hs);
    if (!res) return;
    onSaveHandshakeToCaptures(res.bytes, res.filename, hs, res.frameCount);
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-[#060A0F]" data-testid="unified-handshakes-panel">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">EAPOL Sessions</p>
          <p className="text-base font-mono font-bold text-amber-200 tabular-nums mt-0.5" data-testid="hs-session-count">
            {handshakes.length}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Complete (M1–M4)</p>
          <p className="text-base font-mono font-bold text-emerald-300 tabular-nums mt-0.5" data-testid="hs-complete-count">
            {completeCount}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">Pairwise Min (M1+M2)</p>
          <p className="text-base font-mono font-bold text-cyan-200 tabular-nums mt-0.5">
            {pairwiseReadyCount}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0D131D] border border-[#1E2A3A]">
          <p className="text-[10px] text-[#8A9DB2] uppercase tracking-wider">EAPOL Frames</p>
          <p className="text-base font-mono font-bold text-white tabular-nums mt-0.5">
            {eapolFrameCount}
          </p>
        </div>
      </div>

      {handshakes.length === 0 ? (
        <div className="rounded-xl border border-[#1E2A3A] bg-[#0A1018] p-8 text-center space-y-2.5">
          <KeyRound className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-200">
            No EAPOL 4-Way Handshakes observed yet
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Lock onto an AP&apos;s operating channel with your monitor-mode adapter and run <strong className="text-emerald-300">Start Monitor</strong>, or click <strong className="text-cyan-300">Open .pcap</strong> to extract EAPOL M1–M4 exchanges from an existing capture.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3" data-testid="hs-session-list">
          {handshakes.map((hs) => {
            const hasRaw = hs.frameNumbers.some((num) => {
              const found = packets.find((p) => p.number === num);
              return Boolean(found?.rawBytes && found.rawBytes.length > 0);
            });
            return (
              <div
                key={hs.id}
                data-testid={`hs-card-${hs.bssid}`}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  hs.complete4Way
                    ? 'bg-[#0B1713] border-emerald-500/45'
                    : hs.hasPairwiseMinimum
                    ? 'bg-[#14110A] border-amber-500/40'
                    : 'bg-[#0B1119] border-[#223042]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-display font-bold text-white truncate">
                        {hs.ssid || hs.bssid}
                      </span>
                      {hs.complete4Way ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-300">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Complete 4-Way
                        </span>
                      ) : hs.hasPairwiseMinimum ? (
                        <span className="text-[10px] font-mono font-bold text-amber-300">
                          Pairwise Ready
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">Partial</span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      BSSID {hs.bssid} ↔ STA {hs.station}
                      {hs.channel ? ` · Ch ${hs.channel}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {([1, 2, 3, 4] as const).map((m) => (
                      <span
                        key={m}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                          hs.messagesSeen.includes(m)
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                            : 'bg-slate-800/80 text-slate-500 border border-slate-700'
                        }`}
                      >
                        M{m}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px] font-mono">
                  <span className="text-slate-400 tabular-nums">
                    Frames #{hs.frameNumbers.join(', #')} · Δ {(hs.lastSeenRelSec - hs.firstSeenRelSec).toFixed(3)}s
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onInspectHandshake(hs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/40 bg-cyan-950/35 hover:bg-cyan-900/50 text-cyan-200 text-[11px] font-sans font-semibold"
                    >
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>Inspect Frames</span>
                    </button>
                    <button
                      type="button"
                      disabled={!hasRaw}
                      onClick={() => handleExportSessionPcap(hs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-950/35 hover:bg-emerald-900/50 disabled:opacity-40 text-emerald-200 text-[11px] font-sans font-semibold"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      <span>Export .pcap</span>
                    </button>
                    {onSaveHandshakeToCaptures && (
                      <button
                        type="button"
                        disabled={!hasRaw}
                        data-testid={`hs-save-captures-btn-${hs.bssid}`}
                        onClick={() => handleSaveSessionToCaptures(hs)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E65C2E]/60 bg-[#E65C2E]/20 hover:bg-[#E65C2E]/35 disabled:opacity-40 text-orange-200 text-[11px] font-sans font-semibold"
                      >
                        <FolderPlus className="w-3 h-3" aria-hidden="true" />
                        <span>Save to /captures</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
