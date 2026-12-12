import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Download,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Upload,
  Usb,
} from 'lucide-react';
import { SPECTRUM_BANDS, SpectrumBandId, computePeakHold } from '../utils/spectrumWardriveLogic';
import { parseRtlPowerCsv, RtlPowerFrame } from '../utils/liveSignalEngine';
import { downloadTextFile } from '../utils/browserDownload';
import {
  buildSdrSetupCommands,
  parseHackrfSweepCsv,
  SDR_HARDWARE_PROFILES,
  SDR_WEBUSB_FILTERS,
  SdrAdapterId,
  SdrHostOs,
  validateSdrSweepConfig,
} from '../utils/sdrAdapterLogic';

interface SpectrumAnalyzerPanelProps {
  areaNoiseFloorOffsetDb?: number;
  onLogBandDiscovery?: (bandId: SpectrumBandId, bandName: string) => void;
}

interface ProbedSdrDevice {
  adapterId: SdrAdapterId;
  name: string;
  connected: boolean;
  details: string;
}

const WATERFALL_ROWS = 64;

function dbmToHeatmapRgb(dbm: number, floor: number): [number, number, number] {
  const norm = Math.max(0, Math.min(1, (dbm - floor) / 60));
  if (norm < 0.25) {
    const t = norm / 0.25;
    return [Math.round(8 + t * 8), Math.round(14 + t * 44), Math.round(24 + t * 56)];
  }
  if (norm < 0.6) {
    const t = (norm - 0.25) / 0.35;
    return [Math.round(16 + t * 18), Math.round(58 + t * 136), Math.round(80 + t * 90)];
  }
  const t = (norm - 0.6) / 0.4;
  return [Math.round(34 + t * 212), Math.round(194 - t * 65), Math.round(170 - t * 130)];
}

export const SpectrumAnalyzerPanel: React.FC<SpectrumAnalyzerPanelProps> = ({
  onLogBandDiscovery,
}) => {
  const [adapterId, setAdapterId] = useState<SdrAdapterId>('hackrf-one');
  const [selectedBandId, setSelectedBandId] = useState<SpectrumBandId>('subghz-ism');
  const [lnaGainDb, setLnaGainDb] = useState<number>(24);
  const [binWidthKhz, setBinWidthKhz] = useState<number>(250);
  const [showPeakHold, setShowPeakHold] = useState(true);
  const [markerBin, setMarkerBin] = useState(0);
  const [hostOs, setHostOs] = useState<SdrHostOs>('windows');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const [probedDevices, setProbedDevices] = useState<ProbedSdrDevice[]>([]);
  const [webUsbLabel, setWebUsbLabel] = useState<string>('');
  const [isSweeping, setIsSweeping] = useState(false);
  const [liveFrame, setLiveFrame] = useState<RtlPowerFrame | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Zero-emulation SDR mode active. Plug in your HackRF One or RTL-SDR via USB (or import a real hackrf_sweep / rtl_power CSV) to plot live RF spectrum.'
  );

  const fftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waterfallCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<number[] | null>(null);
  const waterfallHistoryRef = useRef<number[][]>([]);

  const adapterProfile = SDR_HARDWARE_PROFILES[adapterId];
  const band = useMemo(
    () => SPECTRUM_BANDS.find((b) => b.id === selectedBandId) ?? SPECTRUM_BANDS[0],
    [selectedBandId]
  );

  const effectiveStartMhz = Math.max(adapterProfile.freqMinMhz, band.startMhz);
  const effectiveEndMhz = Math.min(adapterProfile.freqMaxMhz, band.endMhz);
  const bandSupportedByAdapter = effectiveEndMhz > effectiveStartMhz;

  const sweepValidation = useMemo(
    () =>
      validateSdrSweepConfig({
        adapterId,
        startMhz: effectiveStartMhz,
        endMhz: effectiveEndMhz,
        binWidthKhz,
        lnaGainDb,
        policyMode: 'receive-only',
      }),
    [adapterId, effectiveStartMhz, effectiveEndMhz, binWidthKhz, lnaGainDb]
  );

  const setupCommands = useMemo(
    () =>
      buildSdrSetupCommands(
        adapterId,
        bandSupportedByAdapter ? effectiveStartMhz : adapterProfile.freqMinMhz,
        bandSupportedByAdapter ? effectiveEndMhz : Math.min(adapterProfile.freqMaxMhz, 928),
        hostOs
      ),
    [adapterId, bandSupportedByAdapter, effectiveStartMhz, effectiveEndMhz, adapterProfile, hostOs]
  );

  // Probe local host SDR hardware once on mount
  const probeLocalSdr = async () => {
    try {
      const res = await fetch('/api/live/sdr-probe');
      if (!res.ok) return;
      const data = (await res.json()) as { devices?: ProbedSdrDevice[]; note?: string };
      const list = Array.isArray(data.devices) ? data.devices : [];
      setProbedDevices(list);
      if (list.length > 0) {
        setAdapterId(list[0].adapterId);
      }
      if (data.note) {
        setStatusMessage(data.note);
      }
    } catch {
      setStatusMessage(
        'Could not reach local SDR probe endpoint. Connect over WebUSB or import a real hardware sweep CSV.'
      );
    }
  };

  useEffect(() => {
    void probeLocalSdr();
  }, []);

  // Draw real measured FFT & Waterfall (or clean empty instrument grid when no real data is loaded)
  useEffect(() => {
    const fftCanvas = fftCanvasRef.current;
    if (fftCanvas) {
      const ctx = fftCanvas.getContext('2d');
      if (ctx) {
        const w = fftCanvas.width;
        const h = fftCanvas.height;
        ctx.fillStyle = '#070B10';
        ctx.fillRect(0, 0, w, h);

        // dBm grid lines (-20 to -120 dBm)
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#8A9DB2';
        ctx.font = '11px monospace';
        for (let db = -20; db >= -120; db -= 20) {
          const y = ((db - -15) / (-125 - -15)) * (h - 24) + 12;
          ctx.beginPath();
          ctx.moveTo(44, y);
          ctx.lineTo(w - 8, y);
          ctx.stroke();
          ctx.fillText(`${db}`, 6, y + 3);
        }

        const plotX = 46;
        const plotW = w - 54;
        for (let i = 0; i <= 4; i++) {
          const x = plotX + (i / 4) * plotW;
          ctx.beginPath();
          ctx.moveTo(x, 12);
          ctx.lineTo(x, h - 14);
          ctx.stroke();
        }

        if (!liveFrame || liveFrame.binsDbm.length < 2) {
          ctx.fillStyle = '#94A3B8';
          ctx.font = 'bold 13px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            'AWAITING LIVE HACKRF ONE / RTL-SDR HARDWARE FEED (ZERO EMULATION)',
            plotX + plotW / 2,
            h / 2 - 8
          );
          ctx.font = '11px monospace';
          ctx.fillStyle = '#64748B';
          ctx.fillText(
            'Plug in HackRF One or RTL-SDR and click Run Live Hardware Sweep, or Import Real SDR CSV',
            plotX + plotW / 2,
            h / 2 + 14
          );
          ctx.textAlign = 'left';
        } else {
          const frame = liveFrame.binsDbm;
          const peakHold = peakHoldRef.current ?? frame;
          const dbToY = (dbm: number) =>
            Math.max(10, Math.min(h - 14, ((dbm - -15) / (-125 - -15)) * (h - 26) + 12));

          ctx.beginPath();
          for (let i = 0; i < frame.length; i++) {
            const x = plotX + (i / (frame.length - 1)) * plotW;
            const y = dbToY(frame[i]);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.lineTo(plotX + plotW, h - 14);
          ctx.lineTo(plotX, h - 14);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, 12, 0, h - 14);
          grad.addColorStop(0, 'rgba(20, 184, 166, 0.42)');
          grad.addColorStop(1, 'rgba(20, 184, 166, 0.03)');
          ctx.fillStyle = grad;
          ctx.fill();

          ctx.beginPath();
          for (let i = 0; i < frame.length; i++) {
            const x = plotX + (i / (frame.length - 1)) * plotW;
            const y = dbToY(frame[i]);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = '#14B8A6';
          ctx.lineWidth = 2;
          ctx.stroke();

          if (showPeakHold && peakHold.length === frame.length) {
            ctx.beginPath();
            for (let i = 0; i < peakHold.length; i++) {
              const x = plotX + (i / (peakHold.length - 1)) * plotW;
              const y = dbToY(peakHold[i]);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = 'rgba(230, 92, 46, 0.88)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }

          const clampedMarker = Math.max(0, Math.min(frame.length - 1, markerBin));
          const mx = plotX + (clampedMarker / (frame.length - 1)) * plotW;
          const my = dbToY(frame[clampedMarker]);
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(mx, 10);
          ctx.lineTo(mx, h - 14);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    const wfCanvas = waterfallCanvasRef.current;
    if (wfCanvas) {
      const ctx = wfCanvas.getContext('2d');
      if (ctx) {
        const w = wfCanvas.width;
        const h = wfCanvas.height;
        ctx.fillStyle = '#070B10';
        ctx.fillRect(0, 0, w, h);

        const rows = waterfallHistoryRef.current;
        if (rows.length === 0) {
          ctx.fillStyle = '#475569';
          ctx.font = '11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('Waterfall awaiting live hardware sweep frames', w / 2, h / 2 + 4);
          ctx.textAlign = 'left';
        } else {
          const img = ctx.createImageData(w, h);
          const data = img.data;
          const rowCount = rows.length;
          for (let py = 0; py < h; py++) {
            const rowIdx = Math.min(rowCount - 1, Math.floor((py / h) * rowCount));
            const row = rows[rowIdx];
            if (!row) continue;
            for (let px = 0; px < w; px++) {
              const binIdx = Math.min(row.length - 1, Math.floor((px / w) * row.length));
              const [r, g, b] = dbmToHeatmapRgb(row[binIdx], -105);
              const off = (py * w + px) * 4;
              data[off] = r;
              data[off + 1] = g;
              data[off + 2] = b;
              data[off + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        }
      }
    }
  }, [liveFrame, showPeakHold, markerBin]);

  const ingestRealFrame = (frame: RtlPowerFrame, sourceNote: string) => {
    setLiveFrame(frame);
    if (!peakHoldRef.current || peakHoldRef.current.length !== frame.binsDbm.length) {
      peakHoldRef.current = [...frame.binsDbm];
    } else {
      peakHoldRef.current = computePeakHold(frame.binsDbm, peakHoldRef.current);
    }
    waterfallHistoryRef.current = [frame.binsDbm, ...waterfallHistoryRef.current].slice(
      0,
      WATERFALL_ROWS
    );
    setMarkerBin(Math.floor(frame.binsDbm.length / 2));
    setStatusMessage(sourceNote);
    onLogBandDiscovery?.(band.id, band.shortLabel);
  };

  const handleConnectWebUsbSdr = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (options: {
          filters: Array<{ vendorId: number; productId?: number }>;
        }) => Promise<{ productName?: string; vendorId: number; productId: number }>;
      };
    };

    if (!nav.usb) {
      setStatusMessage(
        'WebUSB is not exposed in this browser context. Use desktop Chrome/Edge on http://localhost:3000 (USB launch) or click Probe Local SDR Hardware.'
      );
      return;
    }

    try {
      const dev = await nav.usb.requestDevice({ filters: SDR_WEBUSB_FILTERS });
      const vid = `0x${dev.vendorId.toString(16).toUpperCase().padStart(4, '0')}`;
      const pid = `0x${dev.productId.toString(16).toUpperCase().padStart(4, '0')}`;
      if (dev.vendorId === 0x1d50) {
        setAdapterId('hackrf-one');
      } else if (dev.vendorId === 0x0bda) {
        setAdapterId('rtl-sdr-v4');
      }
      const label = `${dev.productName || 'USB SDR Receiver'} (${vid}:${pid})`;
      setWebUsbLabel(label);
      setStatusMessage(`WebUSB bound ${label} as dedicated receive-only SDR adapter.`);
    } catch {
      setStatusMessage(
        'WebUSB picker closed or unavailable in embedded preview. On your local machine, plug in HackRF One or RTL-SDR and click Probe Local SDR Hardware.'
      );
    }
  };

  const handleRunLiveHardwareSweep = async () => {
    if (!sweepValidation.valid) {
      setStatusMessage(sweepValidation.errors.join(' '));
      return;
    }

    setIsSweeping(true);
    try {
      const res = await fetch('/api/live/sdr-sweep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adapterId,
          startMhz: effectiveStartMhz,
          endMhz: effectiveEndMhz,
          binWidthKhz,
          lnaGainDb,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; frame?: RtlPowerFrame; note?: string; error?: string };
      if (!res.ok || !data.frame) {
        setStatusMessage(
          data.error || 'No live SDR hardware sweep available (zero emulated data displayed).'
        );
      } else {
        ingestRealFrame(data.frame, data.note || 'Live hardware sweep plotted.');
      }
    } catch {
      setStatusMessage('Failed to reach local SDR sweep route.');
    } finally {
      setIsSweeping(false);
    }
  };

  const handleImportHardwareCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const hackrfFrame = parseHackrfSweepCsv(text);
      if (hackrfFrame && hackrfFrame.binsDbm.length >= 2) {
        ingestRealFrame(
          hackrfFrame,
          `Imported genuine hardware sweep "${file.name}" (${hackrfFrame.startMhz}–${hackrfFrame.endMhz} MHz · ${hackrfFrame.binsDbm.length} measured bins).`
        );
        return;
      }
      const rtlFrames = parseRtlPowerCsv(text);
      if (rtlFrames.length > 0) {
        ingestRealFrame(
          rtlFrames[rtlFrames.length - 1],
          `Imported genuine rtl_power sweep "${file.name}" (${rtlFrames.length} rows · ${rtlFrames[0].startMhz}–${rtlFrames[0].endMhz} MHz).`
        );
        return;
      }
      setStatusMessage(
        `Could not parse "${file.name}" as hackrf_sweep or rtl_power CSV. Expected format: date, time, Hz_low, Hz_high, Hz_step, samples, dB...`
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCsv = () => {
    if (!liveFrame) {
      setStatusMessage('No live SDR sweep loaded to export yet.');
      return;
    }
    const peak = peakHoldRef.current ?? liveFrame.binsDbm;
    const span = liveFrame.endMhz - liveFrame.startMhz;
    const lines = ['Frequency_MHz,Measured_dBm,PeakHold_dBm'];
    for (let i = 0; i < liveFrame.binsDbm.length; i++) {
      const freq = (
        liveFrame.startMhz +
        (i / Math.max(1, liveFrame.binsDbm.length - 1)) * span
      ).toFixed(4);
      lines.push(`${freq},${liveFrame.binsDbm[i]},${peak[i] ?? liveFrame.binsDbm[i]}`);
    }
    downloadTextFile(lines.join('\n'), `platypi_${adapterId}_live_fft.csv`, 'text/csv;charset=utf-8');
  };

  const markerStats = useMemo(() => {
    if (!liveFrame || liveFrame.binsDbm.length < 2) return null;
    const idx = Math.max(0, Math.min(liveFrame.binsDbm.length - 1, markerBin));
    const freqMhz =
      liveFrame.startMhz +
      (idx / (liveFrame.binsDbm.length - 1)) * (liveFrame.endMhz - liveFrame.startMhz);
    const powerDbm = liveFrame.binsDbm[idx];
    const peakDbm = peakHoldRef.current?.[idx] ?? powerDbm;
    return { freqMhz, powerDbm, peakDbm };
  }, [liveFrame, markerBin]);

  const handleFftClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!liveFrame || liveFrame.binsDbm.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const plotFraction = Math.max(0, Math.min(1, (relX - 0.05) / 0.93));
    setMarkerBin(Math.round(plotFraction * (liveFrame.binsDbm.length - 1)));
  };

  const handleCopyCmd = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      setCopiedIdx(null);
    }
  };

  return (
    <div
      data-testid="spectrum-analyzer-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header & HackRF / RTL-SDR Plug-In Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#14B8A6] inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            HackRF One & RTL-SDR USB Adapter Bay · Zero Emulation
          </p>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
            Live SDR Hardware Spectrum Analyzer & Waterfall
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            Plug in a Great Scott Gadgets HackRF One (1 MHz–6 GHz) or RTL-SDR Blog v3/v4 (500 kHz–1.766 GHz) as the OS SDR adapter. Plots strictly genuine measured dBm bins from live sweeps or imported hardware CSVs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleConnectWebUsbSdr()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap"
          >
            <Usb className="w-3.5 h-3.5" aria-hidden="true" />
            Connect HackRF / RTL-SDR (WebUSB)
          </button>

          <button
            type="button"
            onClick={() => void probeLocalSdr()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Probe Local SDR Hardware
          </button>
        </div>
      </div>

      {/* Hardware Adapter Selector & Detected Devices Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
            {(Object.keys(SDR_HARDWARE_PROFILES) as SdrAdapterId[]).map((id) => {
              const p = SDR_HARDWARE_PROFILES[id];
              const active = adapterId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAdapterId(id)}
                  className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    active ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {p.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#F8FAFC]">{adapterProfile.name}</span>
              <span className="font-mono text-[11px] text-[#14B8A6]">
                {adapterProfile.freqMinMhz}–{adapterProfile.freqMaxMhz} MHz · {adapterProfile.maxSampleRateMsps} MSPS
              </span>
            </div>
            <p className="text-[11px] text-[#9FB0C3]">{adapterProfile.driverNote}</p>
            <p className="text-[11px] font-mono text-[#4ADE80] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Receive-Only Lock Active (RF TX disabled inside PlatyPi)
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#F8FAFC]">Attached Physical SDR Status</span>
            <span
              className={`font-mono text-[11px] ${
                probedDevices.length > 0 || webUsbLabel ? 'text-[#4ADE80]' : 'text-[#F59E0B]'
              }`}
            >
              {probedDevices.length > 0 || webUsbLabel ? 'HARDWARE READY' : 'NO SDR DETECTED'}
            </span>
          </div>

          {webUsbLabel && (
            <p className="font-mono text-[11px] text-[#5EEAD4]">WebUSB: {webUsbLabel}</p>
          )}
          {probedDevices.length > 0 ? (
            probedDevices.map((d) => (
              <p key={d.adapterId} className="font-mono text-[11px] text-[#4ADE80]">
                • {d.name}: {d.details}
              </p>
            ))
          ) : (
            <p className="text-[11px] text-[#9FB0C3]">
              No HackRF One or RTL-SDR responded on this host yet. Plug in your USB SDR on your Windows/Linux machine or import a real <code className="font-mono text-[#14B8A6]">.csv</code> capture below.
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={isSweeping || !bandSupportedByAdapter}
              onClick={() => void handleRunLiveHardwareSweep()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {isSweeping ? 'Sweeping SDR...' : 'Run Live Hardware Sweep'}
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#F8FAFC] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Import Real SDR CSV
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleImportHardwareCsv}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Band Presets & Gain/Bin Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SPECTRUM_BANDS.map((b) => {
            const active = b.id === selectedBandId;
            const supported = b.startMhz <= adapterProfile.freqMaxMhz;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBandId(b.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E65C2E] text-white'
                    : supported
                      ? 'bg-[#0B0F14] border border-[#222D3A] text-[#9FB0C3] hover:text-white'
                      : 'bg-[#0B0F14] border border-[#1E293B] text-[#475569]'
                }`}
              >
                {b.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <label className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
            LNA Gain:
            <input
              type="number"
              min={0}
              max={48}
              step={2}
              value={lnaGainDb}
              onChange={(e) => setLnaGainDb(Number(e.target.value))}
              className="w-14 px-2 py-1 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
            />
            dB
          </label>
          <label className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
            Bin:
            <input
              type="number"
              min={10}
              max={2000}
              step={25}
              value={binWidthKhz}
              onChange={(e) => setBinWidthKhz(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]"
            />
            kHz
          </label>
          <button
            type="button"
            onClick={() => setShowPeakHold((v) => !v)}
            className="px-2.5 py-1 rounded border border-[#334155] bg-[#161E28] text-[#CBD5E1]"
          >
            Peak: {showPeakHold ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              peakHoldRef.current = liveFrame ? [...liveFrame.binsDbm] : null;
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#334155] bg-[#161E28] text-[#CBD5E1]"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#14B8A6] text-[#061217] font-semibold"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {!bandSupportedByAdapter && (
        <p className="text-xs font-mono text-[#F59E0B] bg-[#1D150D] border border-[#F59E0B]/40 rounded-lg px-3.5 py-2">
          {band.shortLabel} ({band.startMhz}–{band.endMhz} MHz) exceeds {adapterProfile.shortLabel}’s hardware tuning ceiling ({adapterProfile.freqMaxMhz} MHz). Switch to HackRF One (up to 6 GHz) for 2.4 / 5 GHz Wi-Fi & BLE bands.
        </p>
      )}

      <p
        role="status"
        className="text-xs font-mono text-[#CCFBF1] bg-[#0B1C1B]/65 border border-[#14B8A6]/40 rounded-lg px-3.5 py-2"
      >
        {statusMessage}
      </p>

      {/* Real Marker Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Marker Frequency</p>
          <p className="font-mono font-semibold text-[#F59E0B] text-sm mt-0.5 tabular-nums">
            {markerStats ? `${markerStats.freqMhz.toFixed(3)} MHz` : '—'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Measured / Peak dBm</p>
          <p className="font-mono font-semibold text-[#14B8A6] text-sm mt-0.5 tabular-nums">
            {markerStats ? `${markerStats.powerDbm.toFixed(1)} / ${markerStats.peakDbm.toFixed(1)} dBm` : 'No Live Signal'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Measured Bins</p>
          <p className="font-mono font-semibold text-[#F8FAFC] text-sm mt-0.5 tabular-nums">
            {liveFrame ? `${liveFrame.binsDbm.length} bins` : '0 bins'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
          <p className="text-[11px] text-[#8A9DB2]">Selected Band Span</p>
          <p className="font-mono font-semibold text-[#CBD5E1] text-sm mt-0.5 tabular-nums">
            {liveFrame
              ? `${liveFrame.startMhz}–${liveFrame.endMhz} MHz`
              : `${effectiveStartMhz}–${Math.max(effectiveStartMhz, effectiveEndMhz)} MHz`}
          </p>
        </div>
      </div>

      {/* Live FFT & Waterfall Canvases */}
      <div className="space-y-2">
        <canvas
          ref={fftCanvasRef}
          width={920}
          height={220}
          onClick={handleFftClick}
          aria-label="Live Hardware SDR FFT Spectrum"
          className="w-full h-[200px] sm:h-[220px] rounded-lg border border-[#24303D] cursor-crosshair bg-[#070B10]"
        />
        <canvas
          ref={waterfallCanvasRef}
          width={920}
          height={120}
          aria-label="Live Hardware SDR Waterfall Spectrogram"
          className="w-full h-[105px] sm:h-[120px] rounded-lg border border-[#24303D] bg-[#070B10]"
        />
      </div>

      {/* Copyable Driver & Hardware Capture Commands */}
      <div className="pt-2 border-t border-[#222D3A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#F8FAFC]">
            {adapterProfile.name} Driver & Real Capture Commands
          </h3>
          <div className="inline-flex p-0.5 rounded-md bg-[#0B0F14] border border-[#222D3A]">
            <button
              type="button"
              onClick={() => setHostOs('windows')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded ${
                hostOs === 'windows' ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3]'
              }`}
            >
              Windows (Zadig / WinUSB)
            </button>
            <button
              type="button"
              onClick={() => setHostOs('linux-wsl2')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded ${
                hostOs === 'linux-wsl2' ? 'bg-[#E65C2E] text-white' : 'text-[#9FB0C3]'
              }`}
            >
              Linux / WSL2
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {setupCommands.map((step, idx) => (
            <div
              key={`${adapterId}-${hostOs}-${step.step}`}
              className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  <span className="font-mono text-[#E65C2E] mr-1">0{step.step}.</span>
                  {step.title}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCmd(step.command, idx)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-[#334155] bg-[#161E28] text-[#EDF2F7] shrink-0"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#9FB0C3]">{step.description}</p>
              <pre className="text-[11px] font-mono text-[#5EEAD4] bg-[#0B0F14] px-2 py-1.5 rounded border border-[#1E293B] overflow-x-auto">
                <code>{step.command}</code>
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
