import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  FolderPlus,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  Waves,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import { downloadTextFile } from '../utils/browserDownload';
import {
  binIndexToFrequency,
  buildRfExportArtifacts,
  buildRfInspectionCaptureRecord,
  CC1101_BANDS,
  type Cc1101BandId,
  filterRfCapturedPackets,
  generateReceiveOnlyRfBatch,
  generateWaterfallSpectrumRow,
  getActiveFrequencySpan,
  type RfCapturedPacket,
  type RfExportFilterSelection,
  type RfPacketFilterCriteria,
  type RfRadioMode,
} from '../utils/nrfSubGhzInspectorLogic';

interface NrfSubGhzInspectorPanelProps {
  onCaptureCollected?: (capture: CaptureRecord, rewardKey: string) => number;
}

const WATERFALL_BINS = 64;
const WATERFALL_ROWS = 40;

function dbmToRgb(dbm: number): [number, number, number] {
  // Calibrated -108 dBm (deep obsidian) -> -82 dBm (deep teal) -> -62 dBm (cyan) -> -46 dBm (amber) -> -34 dBm (burnt ochre peak)
  const norm = Math.max(0, Math.min(1, (dbm + 108) / 74));
  if (norm < 0.25) {
    const t = norm / 0.25;
    return [Math.round(7 + t * 5), Math.round(12 + t * 34), Math.round(20 + t * 48)];
  }
  if (norm < 0.55) {
    const t = (norm - 0.25) / 0.3;
    return [Math.round(12 + t * 8), Math.round(46 + t * 138), Math.round(68 + t * 98)];
  }
  if (norm < 0.8) {
    const t = (norm - 0.55) / 0.25;
    return [Math.round(20 + t * 225), Math.round(184 - t * 26), Math.round(166 - t * 155)];
  }
  const t = (norm - 0.8) / 0.2;
  return [Math.round(245 + t * 9), Math.round(158 - t * 66), Math.round(11 + t * 35)];
}

function buildInitialWaterfallHistory(
  radioMode: RfRadioMode,
  cc1101Band: Cc1101BandId
): number[][] {
  const rows: number[][] = [];
  for (let r = 0; r < WATERFALL_ROWS; r++) {
    // Seed realistic ambient receive-only ISM beacon activity so the spectrogram displays calibrated trails immediately
    const ambientPackets =
      r % 3 === 0 || r % 5 === 0
        ? generateReceiveOnlyRfBatch({
            radioMode,
            cc1101Band,
            tick: WATERFALL_ROWS - r,
            startSeq: 1,
            count: r % 5 === 0 ? 2 : 1,
          })
        : [];
    rows.push(
      generateWaterfallSpectrumRow({
        radioMode,
        cc1101Band,
        activePackets: ambientPackets,
        tick: r,
        binCount: WATERFALL_BINS,
      })
    );
  }
  return rows;
}

export const NrfSubGhzInspectorPanel: React.FC<NrfSubGhzInspectorPanelProps> = ({
  onCaptureCollected,
}) => {
  const [radioMode, setRadioMode] = useState<RfRadioMode>('nrf24');
  const [cc1101Band, setCc1101Band] = useState<Cc1101BandId>('433');
  const [isSweeping, setIsSweeping] = useState(false);
  const [packets, setPackets] = useState<RfCapturedPacket[]>([]);
  const [selectedPacketId, setSelectedPacketId] = useState<string>('');
  const [waterfallRows, setWaterfallRows] = useState<number[][]>(() =>
    buildInitialWaterfallHistory('nrf24', '433')
  );
  const [hoverProbe, setHoverProbe] = useState<{ freqMhz: number; dbm: number } | null>(null);
  const [statusNotice, setStatusNotice] = useState('');

  // Packet filter controls
  const [filterCriteria, setFilterCriteria] = useState<RfPacketFilterCriteria>({
    radio: 'all',
    minRssiDbm: -98,
    crcValidOnly: false,
    query: '',
  });

  // Safe receive-only export filter checkboxes
  const [exportSelection, setExportSelection] = useState<RfExportFilterSelection>({
    wiresharkFilter: true,
    jsonLog: true,
    csvTable: false,
    studyReport: false,
  });

  const tickRef = useRef(1);
  const seqRef = useRef(1);
  const radioRef = useRef(radioMode);
  const bandRef = useRef(cc1101Band);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  radioRef.current = radioMode;
  bandRef.current = cc1101Band;

  const span = useMemo(
    () => getActiveFrequencySpan(radioMode, cc1101Band),
    [radioMode, cc1101Band]
  );

  const pushSweepTick = (mode: RfRadioMode, band: Cc1101BandId, packetCount: number) => {
    const tick = tickRef.current;
    tickRef.current += 1;
    const startSeq = seqRef.current;
    seqRef.current += packetCount;

    const batch = generateReceiveOnlyRfBatch({
      radioMode: mode,
      cc1101Band: band,
      tick,
      startSeq,
      count: packetCount,
    });

    const burstDepth = packetCount >= 4 ? 3 : 2;
    const newRows: number[][] = [];
    for (let step = 0; step < burstDepth; step++) {
      const slicePackets = step === 0 ? batch : batch.slice(0, Math.max(1, batch.length - step));
      newRows.push(
        generateWaterfallSpectrumRow({
          radioMode: mode,
          cc1101Band: band,
          activePackets: slicePackets,
          tick: tick * 3 + step,
          binCount: WATERFALL_BINS,
        })
      );
    }

    setPackets((prev) => [...batch.reverse(), ...prev].slice(0, 80));
    setSelectedPacketId((prev) => prev || batch[0]?.id || '');
    setWaterfallRows((prev) => [...newRows, ...prev].slice(0, WATERFALL_ROWS));
  };

  // Live sweep timer when enabled
  useEffect(() => {
    if (!isSweeping) return;
    const id = window.setInterval(() => {
      pushSweepTick(radioRef.current, bandRef.current, 2);
    }, 900);
    return () => window.clearInterval(id);
  }, [isSweeping]);

  // Reset waterfall canvas history cleanly whenever the active radio or CC1101 band changes
  const handleSelectRadioMode = (nextMode: RfRadioMode) => {
    setRadioMode(nextMode);
    setWaterfallRows(buildInitialWaterfallHistory(nextMode, cc1101Band));
    setHoverProbe(null);
    setStatusNotice(
      nextMode === 'nrf24'
        ? 'Tuned receive-only inspector to nRF24L01+ 2.4 GHz ISM (Channels 0–125).'
        : `Tuned receive-only inspector to Sub-GHz CC1101 ${CC1101_BANDS[cc1101Band].label}.`
    );
  };

  const handleSelectCc1101Band = (nextBand: Cc1101BandId) => {
    setCc1101Band(nextBand);
    if (radioMode === 'cc1101') {
      setWaterfallRows(buildInitialWaterfallHistory('cc1101', nextBand));
      setHoverProbe(null);
    }
    setStatusNotice(`CC1101 receive band calibrated to ${CC1101_BANDS[nextBand].label}.`);
  };

  const handleToggleSweep = () => {
    if (!isSweeping) {
      pushSweepTick(radioMode, cc1101Band, 2);
      setIsSweeping(true);
      setStatusNotice(`Live receive-only RF sweep running on ${span.label}.`);
    } else {
      setIsSweeping(false);
      setStatusNotice('Paused RF spectrum sweep.');
    }
  };

  const handleCaptureBurst = () => {
    pushSweepTick(radioMode, cc1101Band, 4);
    setStatusNotice(
      `Captured 4 receive-only ${radioMode === 'nrf24' ? 'nRF24 ESB' : `CC1101 ${cc1101Band} MHz`} telemetry frames.`
    );
  };

  const handleClear = () => {
    setIsSweeping(false);
    setPackets([]);
    setSelectedPacketId('');
    setWaterfallRows(buildInitialWaterfallHistory(radioMode, cc1101Band));
    setStatusNotice('Cleared RF capture buffer and waterfall history.');
  };

  // Render live Spectrum Envelope + Frequency Waterfall on HTML5 Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const traceHeight = Math.round(height * 0.34);
    const waterfallTop = traceHeight + 2;
    const waterfallHeight = height - waterfallTop;

    // Background fill
    ctx.fillStyle = '#060A10';
    ctx.fillRect(0, 0, width, height);

    // Subtle dBm grid lines in spectrum envelope zone
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (const gridDbm of [-90, -70, -50]) {
      const norm = (gridDbm + 108) / 74;
      const y = Math.round(traceHeight - norm * (traceHeight - 8)) - 2;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    // Current instantaneous spectrum trace (row 0)
    const topRow = waterfallRows[0] ?? [];
    if (topRow.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < topRow.length; i++) {
        const x = (i / (topRow.length - 1)) * width;
        const norm = Math.max(0, Math.min(1, (topRow[i] + 108) / 74));
        const y = traceHeight - norm * (traceHeight - 10) - 4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#14B8A6';
      ctx.lineWidth = 1.75;
      ctx.stroke();

      // Subtle translucent area fill under spectrum line
      ctx.lineTo(width, traceHeight);
      ctx.lineTo(0, traceHeight);
      ctx.closePath();
      ctx.fillStyle = 'rgba(20, 184, 166, 0.12)';
      ctx.fill();
    }

    // Divider line between Spectrum Trace and Waterfall
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, traceHeight, width, 2);

    // Scrolling Frequency Waterfall Spectrogram
    const rowH = waterfallHeight / WATERFALL_ROWS;
    const binW = width / WATERFALL_BINS;
    for (let r = 0; r < waterfallRows.length; r++) {
      const row = waterfallRows[r];
      const y = waterfallTop + r * rowH;
      for (let b = 0; b < row.length; b++) {
        const [cr, cg, cb] = dbmToRgb(row[b]);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(Math.floor(b * binW), Math.floor(y), Math.ceil(binW) + 1, Math.ceil(rowH) + 1);
      }
    }
  }, [waterfallRows]);

  const filteredPackets = useMemo(
    () => filterRfCapturedPackets(packets, filterCriteria),
    [packets, filterCriteria]
  );

  const selectedPacket =
    filteredPackets.find((p) => p.id === selectedPacketId) ??
    filteredPackets[0] ??
    packets[0] ??
    null;

  const peakDbm = useMemo(() => {
    const topRow = waterfallRows[0] ?? [];
    if (topRow.length === 0) return -104;
    return Math.max(...topRow);
  }, [waterfallRows]);

  const exportArtifacts = useMemo(
    () => buildRfExportArtifacts(filteredPackets, exportSelection, filterCriteria),
    [filteredPackets, exportSelection, filterCriteria]
  );

  const allExportsChecked =
    exportSelection.wiresharkFilter &&
    exportSelection.jsonLog &&
    exportSelection.csvTable &&
    exportSelection.studyReport;

  const handleExportFiltered = () => {
    if (filteredPackets.length === 0) {
      setStatusNotice('Capture or relax packet filters so at least 1 packet is available to export.');
      return;
    }
    if (exportArtifacts.length === 0) {
      setStatusNotice('Select at least one export filter checkbox before exporting.');
      return;
    }
    exportArtifacts.forEach((art) => {
      downloadTextFile(art.content, art.filename, 'text/plain;charset=utf-8');
    });
    setStatusNotice(
      `Exported ${exportArtifacts.length} filtered RF artifact${exportArtifacts.length > 1 ? 's' : ''} (${filteredPackets.length} packets).`
    );
  };

  const handleSaveSnapshotToCaptures = () => {
    const subset = filteredPackets.length > 0 ? filteredPackets : packets;
    const record = buildRfInspectionCaptureRecord({
      radioMode,
      cc1101Band,
      packets: subset,
    });
    const xp = onCaptureCollected?.(record, `rf-inspector:${radioMode}:${cc1101Band}`) ?? 0;
    setStatusNotice(
      xp > 0
        ? `Saved ${record.filename} into ${record.folder} (+${xp} XP).`
        : `Saved ${record.filename} into ${record.folder}.`
    );
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const bin = Math.min(WATERFALL_BINS - 1, Math.round(ratio * (WATERFALL_BINS - 1)));
    const freqMhz = binIndexToFrequency(bin, span.startMhz, span.endMhz, WATERFALL_BINS);
    const dbm = waterfallRows[0]?.[bin] ?? -104;
    setHoverProbe({ freqMhz, dbm });
  };

  return (
    <section
      aria-label="nRF24 and Sub-GHz CC1101 Capture Packet Inspector"
      data-testid="nrf-subghz-inspector-panel"
      data-radio-mode={radioMode}
      data-packet-count={packets.length}
      data-peak-dbm={peakDbm}
      className="min-w-0 scroll-mt-24 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Top Instrument Calibration Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#222D3A] pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-[#5EEAD4] font-semibold">
              <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Receive-Only RF Spectrum &amp; Packet Inspector
            </span>
            <span className="text-[#475569]">·</span>
            <span className="text-[#FDBA74] tabular-nums">{span.label}</span>
            <span className="text-[#475569]">·</span>
            <span className="text-[#9FB0C3] tabular-nums">
              {isSweeping ? '● Sweeping' : '○ Standby'} · Peak {peakDbm.toFixed(1)} dBm
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-display font-semibold text-[#F8FAFC]">
            nRF24L01+ &amp; Sub-GHz CC1101 Capture Packet Inspection
          </h2>
          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Inspect receive-only Enhanced ShockBurst (2.4 GHz) and CC1101 Sub-GHz ASK/OOK/FSK
            telemetry packets on a live frequency waterfall with field-level dissection and safe
            export filters.
          </p>
        </div>

        {/* Primary Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="rf-toggle-sweep-btn"
            onClick={handleToggleSweep}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              isSweeping
                ? 'bg-[#F59E0B] text-[#11161D] hover:brightness-110'
                : 'bg-[#14B8A6] text-[#041412] hover:brightness-110'
            }`}
          >
            {isSweeping ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                Pause Sweep
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Start Live Sweep
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="rf-capture-burst-btn"
            onClick={handleCaptureBurst}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#17212E] hover:bg-[#223143] border border-[#2C3A4B] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            Capture Burst
          </button>

          <button
            type="button"
            data-testid="rf-save-to-captures-btn"
            onClick={handleSaveSnapshotToCaptures}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#17212E] hover:bg-[#223143] border border-[#2C3A4B] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
            Save to /captures
          </button>

          <button
            type="button"
            data-testid="rf-clear-btn"
            onClick={handleClear}
            aria-label="Clear RF capture buffer"
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border border-[#24303D] bg-[#0B0F14] hover:border-[#3A4A5E] text-[#9FB0C3] hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      {/* Radio Front-End Selector & Sub-GHz Band Calibration */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Select RF transceiver front-end"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={radioMode === 'nrf24'}
            data-testid="rf-mode-nrf24"
            onClick={() => handleSelectRadioMode('nrf24')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              radioMode === 'nrf24'
                ? 'bg-[#1D2836] text-[#F8FAFC]'
                : 'text-[#8A9DB2] hover:text-white'
            }`}
          >
            nRF24L01+ (2.4 GHz)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={radioMode === 'cc1101'}
            data-testid="rf-mode-cc1101"
            onClick={() => handleSelectRadioMode('cc1101')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              radioMode === 'cc1101'
                ? 'bg-[#1D2836] text-[#F8FAFC]'
                : 'text-[#8A9DB2] hover:text-white'
            }`}
          >
            Sub-GHz CC1101
          </button>
        </div>

        {radioMode === 'cc1101' ? (
          <div
            role="group"
            aria-label="Select CC1101 Sub-GHz ISM band"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg max-w-full"
          >
            {(['315', '433', '868', '915'] as Cc1101BandId[]).map((bandId) => (
              <button
                key={bandId}
                type="button"
                data-testid={`cc1101-band-${bandId}`}
                aria-pressed={cc1101Band === bandId}
                onClick={() => handleSelectCc1101Band(bandId)}
                className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                  cc1101Band === bandId
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                {CC1101_BANDS[bandId].centerMhz} MHz
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[11px] font-mono text-[#8A9DB2] tabular-nums">
            Enhanced ShockBurst · 126 Channels (2400–2525 MHz) · 250k / 1M / 2M GFSK
          </span>
        )}
      </div>

      {/* Live Frequency Waterfall & Instantaneous Spectrum Envelope */}
      <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1.5 text-[#CBD5E1] font-semibold">
            <Waves className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
            Live Frequency Waterfall &amp; Spectrum Trace
          </span>
          <span
            data-testid="rf-waterfall-probe-readout"
            className="text-[#5EEAD4] tabular-nums"
          >
            {hoverProbe
              ? `Probe: ${hoverProbe.freqMhz.toFixed(2)} MHz · ${hoverProbe.dbm.toFixed(1)} dBm`
              : `Span: ${span.startMhz.toFixed(2)}–${span.endMhz.toFixed(2)} MHz · Hover canvas to probe`}
          </span>
        </div>

        <div className="relative rounded-md overflow-hidden border border-[#1E293B] bg-[#060A10]">
          <canvas
            ref={canvasRef}
            width={768}
            height={196}
            data-testid="rf-waterfall-canvas"
            aria-label={`Live frequency waterfall spectrogram for ${span.label}`}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => setHoverProbe(null)}
            className="w-full h-[176px] sm:h-[196px] block cursor-crosshair"
          />
        </div>

        {/* Calibrated Frequency Axis + dBm Color Ramp Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#8A9DB2] tabular-nums">
          <span>{span.startMhz.toFixed(2)} MHz</span>
          <span>Center: {span.centerMhz.toFixed(2)} MHz</span>
          <span>{span.endMhz.toFixed(2)} MHz</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1A2330] text-[10px] font-mono text-[#8A9DB2]">
          <div className="flex items-center gap-2 shrink-0">
            <span className="whitespace-nowrap">Floor -108 dBm</span>
            <span
              aria-hidden="true"
              className="inline-block h-2 w-20 sm:w-36 rounded-sm shrink-0"
              style={{
                background:
                  'linear-gradient(90deg, #070C14 0%, #0C2E44 30%, #14B8A6 58%, #F59E0B 82%, #F97316 100%)',
              }}
            />
            <span className="whitespace-nowrap">Peak -34 dBm</span>
          </div>
          <span className="tabular-nums whitespace-nowrap">
            Buffered: {packets.length} frames · Filtered: {filteredPackets.length}
          </span>
        </div>
      </div>

      {/* Asymmetric Split Console: Filtered Packet Stream (Left) + Anatomy & Export Filters (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Packet Filter Bar + Live Packet Table */}
        <div className="min-w-0 lg:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-lg overflow-hidden">
          <div className="p-3.5 border-b border-[#1E2936] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filter captured RF packets by radio"
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'all', label: 'All Radios' },
                    { id: 'nrf24', label: 'nRF24' },
                    { id: 'cc1101', label: 'CC1101' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`rf-filter-radio-${item.id}`}
                    aria-pressed={filterCriteria.radio === item.id}
                    onClick={() =>
                      setFilterCriteria((prev) => ({ ...prev, radio: item.id }))
                    }
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      filterCriteria.radio === item.id
                        ? 'bg-[#182330] border-[#5EEAD4]/60 text-[#F8FAFC]'
                        : 'bg-[#11161D] border-[#222D3A] text-[#8A9DB2] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  data-testid="rf-filter-crc-only"
                  checked={filterCriteria.crcValidOnly}
                  onChange={(e) =>
                    setFilterCriteria((prev) => ({ ...prev, crcValidOnly: e.target.checked }))
                  }
                  className="rounded border-[#334155] accent-[#14B8A6]"
                />
                CRC Valid Only
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="relative sm:col-span-7">
                <Search
                  className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="rf-packet-search" className="sr-only">
                  Search captured RF packets
                </label>
                <input
                  id="rf-packet-search"
                  data-testid="rf-packet-search"
                  type="search"
                  value={filterCriteria.query}
                  onChange={(e) =>
                    setFilterCriteria((prev) => ({ ...prev, query: e.target.value }))
                  }
                  placeholder="Filter addr, sync word (0xD391), hex, freq..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-[#2C3A4B] bg-[#11161D] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#5EEAD4]"
                />
              </div>

              <div className="sm:col-span-5 flex items-center gap-2 text-[11px] font-mono text-[#9FB0C3]">
                <label htmlFor="rf-min-rssi" className="whitespace-nowrap shrink-0">
                  Min {filterCriteria.minRssiDbm} dBm
                </label>
                <input
                  id="rf-min-rssi"
                  data-testid="rf-min-rssi-slider"
                  type="range"
                  min={-100}
                  max={-40}
                  step={2}
                  value={filterCriteria.minRssiDbm}
                  onChange={(e) =>
                    setFilterCriteria((prev) => ({
                      ...prev,
                      minRssiDbm: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#14B8A6]"
                />
              </div>
            </div>
          </div>

          {filteredPackets.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs font-semibold text-[#F8FAFC]">
                {packets.length === 0
                  ? 'No nRF24 or CC1101 packets buffered yet'
                  : 'No captured packets match your current filter settings'}
              </p>
              <p className="text-[11px] text-[#8A9DB2] max-w-md mx-auto">
                {packets.length === 0
                  ? 'Click Start Live Sweep or Capture Burst above to inspect receive-only nRF24 Enhanced ShockBurst or CC1101 Sub-GHz frames.'
                  : 'Lower the Min RSSI threshold, disable CRC Valid Only, or clear your search query.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table
                data-testid="rf-packet-table"
                className="w-full text-left border-collapse text-xs"
              >
                <thead className="sticky top-0 bg-[#0D131A] border-b border-[#222D3A] text-[10px] font-mono text-[#8A9DB2]">
                  <tr>
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-2.5">Radio</th>
                    <th className="py-2 px-2.5">Freq</th>
                    <th className="py-2 px-2.5">Addr / Sync</th>
                    <th className="py-2 px-2.5 text-right">RSSI</th>
                    <th className="py-2 px-3 text-right">CRC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18212C] font-mono text-[11px]">
                  {filteredPackets.map((pkt) => {
                    const active = selectedPacket?.id === pkt.id;
                    return (
                      <tr
                        key={pkt.id}
                        className={active ? 'bg-[#14B8A6]/15' : 'hover:bg-[#141D28]'}
                      >
                        <td className="py-2 px-3 text-[#8A9DB2] tabular-nums">
                          <button
                            type="button"
                            data-testid={`select-rf-packet-${pkt.seq}`}
                            onClick={() => setSelectedPacketId(pkt.id)}
                            className="text-left hover:text-white focus-visible:outline-2 focus-visible:outline-[#14B8A6]"
                          >
                            #{pkt.seq}
                          </button>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedPacketId(pkt.id)}
                            className={
                              pkt.radio === 'nrf24'
                                ? 'text-[#5EEAD4] font-semibold'
                                : 'text-[#FDBA74] font-semibold'
                            }
                          >
                            {pkt.radio === 'nrf24' ? 'nRF24' : 'CC1101'}
                          </button>
                        </td>
                        <td className="py-2 px-2.5 text-[#E2E8F0] whitespace-nowrap tabular-nums">
                          {pkt.frequencyMhz.toFixed(2)} MHz
                        </td>
                        <td className="py-2 px-2.5 text-[#CBD5E1] whitespace-nowrap">
                          {pkt.addressOrSyncHex}
                        </td>
                        <td className="py-2 px-2.5 text-right text-[#FDE68A] whitespace-nowrap tabular-nums">
                          {pkt.rssiDbm} dBm
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <span className={pkt.crcValid ? 'text-[#22C55E]' : 'text-[#F87171]'}>
                            {pkt.crcValid ? 'OK' : 'ERR'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Selected Frame Anatomy + Export Filters */}
        <div className="min-w-0 lg:col-span-5 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-4">
          {/* Packet Frame Anatomy */}
          <div data-testid="rf-frame-anatomy" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <h3 className="font-semibold text-[#F8FAFC]">Packet Frame Anatomy</h3>
              {selectedPacket && (
                <span className="font-mono text-[10px] text-[#5EEAD4] tabular-nums">
                  #{selectedPacket.seq} · {selectedPacket.radio.toUpperCase()} ·{' '}
                  {selectedPacket.frequencyMhz.toFixed(2)} MHz
                </span>
              )}
            </div>

            {selectedPacket ? (
              <div className="space-y-2 text-[11px]">
                <p className="font-semibold text-[#E2E8F0]">{selectedPacket.sourceDeviceLabel}</p>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] bg-[#11161D] border border-[#1E2936] rounded-md p-2.5 tabular-nums">
                  <div>
                    <span className="text-[#8A9DB2] block">Preamble</span>
                    <span className="text-[#CBD5E1]">{selectedPacket.preambleHex}</span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block">Addr / Sync</span>
                    <span className="text-[#5EEAD4]">{selectedPacket.addressOrSyncHex}</span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block">Mod / Rate</span>
                    <span className="text-[#CBD5E1]">{selectedPacket.modulationOrRate}</span>
                  </div>
                  <div>
                    <span className="text-[#8A9DB2] block">RSSI / LQI</span>
                    <span className="text-[#FDE68A]">
                      {selectedPacket.rssiDbm} dBm · LQI {selectedPacket.lqi}
                    </span>
                  </div>
                </div>
                <p className="font-mono text-[10px] text-[#9FB0C3]">
                  {selectedPacket.headerSummary} · CRC {selectedPacket.crcHex}
                </p>
                <pre className="p-2.5 rounded-md bg-[#05080C] border border-[#1E293B] text-[#A7F3D0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all">
                  {selectedPacket.payloadHex}
                </pre>
                <p className="text-[11px] text-[#9FB0C3] leading-snug">
                  {selectedPacket.decodedNote}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#8A9DB2]">
                Capture or select a packet row to inspect its preamble, pipe address/sync word,
                modulation, RSSI, and decoded payload hex.
              </p>
            )}
          </div>

          {/* Export Filter Checkboxes */}
          <div className="pt-3 border-t border-[#1E2936] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <h3 className="font-semibold text-[#F8FAFC]">Export Filters</h3>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allExportsChecked}
                  onChange={(e) =>
                    setExportSelection({
                      wiresharkFilter: e.target.checked,
                      jsonLog: e.target.checked,
                      csvTable: e.target.checked,
                      studyReport: e.target.checked,
                    })
                  }
                  className="rounded border-[#334155] accent-[#14B8A6]"
                />
                Select All
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {(
                [
                  { key: 'wiresharkFilter', label: 'Wireshark Filter (.txt)' },
                  { key: 'jsonLog', label: 'Structured JSON (.json)' },
                  { key: 'csvTable', label: 'CSV Table (.csv)' },
                  { key: 'studyReport', label: 'Study Report (.md)' },
                ] as const
              ).map((fmt) => (
                <label
                  key={fmt.key}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-md border border-[#222D3A] bg-[#11161D] hover:border-[#36475A] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    data-testid={`rf-export-${fmt.key}`}
                    checked={exportSelection[fmt.key]}
                    onChange={(e) =>
                      setExportSelection((prev) => ({ ...prev, [fmt.key]: e.target.checked }))
                    }
                    className="rounded border-[#334155] accent-[#14B8A6]"
                  />
                  <span className="text-[#E2E8F0] font-medium truncate">{fmt.label}</span>
                </label>
              ))}
            </div>

            {exportArtifacts.length > 0 && (
              <pre className="p-2.5 rounded-md bg-[#05080C] border border-[#1E293B] text-[#CBD5E1] font-mono text-[10px] max-h-24 overflow-y-auto whitespace-pre-wrap break-words">
                {exportArtifacts[0].content}
              </pre>
            )}

            <button
              type="button"
              data-testid="rf-export-filtered-btn"
              onClick={handleExportFiltered}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Filtered Packets ({filteredPackets.length} · {exportArtifacts.length} formats)
            </button>

            {statusNotice && (
              <p
                role="status"
                data-testid="rf-inspector-status"
                className="text-[11px] font-mono text-[#5EEAD4]"
              >
                {statusNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
