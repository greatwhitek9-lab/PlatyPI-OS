import React, { useMemo, useRef, useState } from 'react';
import { Download, FolderOpen, Search, Upload } from 'lucide-react';
import { CaptureRecord, ExportFormatSelection, ProtocolCategory } from '../data/seedData';
import { filterCaptures, formatCaptureExport } from '../utils/workbenchLogic';
import { buildStandardPcapBytes, parseImportedPcapMetadata } from '../utils/wifiAdapterLogic';
import { downloadBinaryFile, downloadTextFile } from '../utils/browserDownload';
import {
  buildCaptureDownloadSet,
  loadCapturesExportPrefs,
  normalizeExportFormatSelection,
  resolvePcapBytesForCapture,
  saveCapturesExportPrefs,
} from '../utils/capturesFolderEngine';
import { WifiAdapterPanel } from './WifiAdapterPanel';
import { WiresharkNpcapPanel } from './WiresharkNpcapPanel';
import { ContinuousWifiPanel } from './ContinuousWifiPanel';
import { WifiDeauthDetectorPanel } from './WifiDeauthDetectorPanel';
import { NrfSubGhzInspectorPanel } from './NrfSubGhzInspectorPanel';
import { ContinuousWifiConfig, ContinuousWifiRecord, WifiBandId } from '../utils/continuousWifiLogic';

interface CapturesLabProps {
  captures: CaptureRecord[];
  onAddSampleCapture: (capture: CaptureRecord, templateKey: string) => number;
  continuousConfig: ContinuousWifiConfig;
  continuousRecords: ContinuousWifiRecord[];
  continuousSweepCount: number;
  continuousLastSweepIso: string | null;
  continuousLastSweepNote: string;
  continuousIsSweeping: boolean;
  onToggleContinuousEnabled: () => void;
  onChangeContinuousInterval: (sec: 5 | 10 | 15 | 30) => void;
  onToggleContinuousAutoSave: (checked: boolean) => void;
  onToggleContinuousCommand: (commandId: string) => void;
  onToggleContinuousSweepBand?: (band: WifiBandId) => void;
  onToggleContinuousPscOnly6Ghz?: (checked: boolean) => void;
  onToggleContinuousIncludeDfs5Ghz?: (checked: boolean) => void;
  onManualContinuousSweep: () => void;
  onClearContinuousCollected: () => void;
  onSaveContinuousToCaptures: () => void;
}

const PROTOCOLS: Array<ProtocolCategory | 'All'> = ['All', 'Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC'];

export const CapturesLab: React.FC<CapturesLabProps> = ({
  captures,
  onAddSampleCapture,
  continuousConfig,
  continuousRecords,
  continuousSweepCount,
  continuousLastSweepIso,
  continuousLastSweepNote,
  continuousIsSweeping,
  onToggleContinuousEnabled,
  onChangeContinuousInterval,
  onToggleContinuousAutoSave,
  onToggleContinuousCommand,
  onToggleContinuousSweepBand,
  onToggleContinuousPscOnly6Ghz,
  onToggleContinuousIncludeDfs5Ghz,
  onManualContinuousSweep,
  onClearContinuousCollected,
  onSaveContinuousToCaptures,
}) => {
  const [protocol, setProtocol] = useState<ProtocolCategory | 'All'>('All');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(captures[0]?.id ?? '');
  const [exportNotice, setExportNotice] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [initialPrefs] = useState(() => loadCapturesExportPrefs());
  const [autoExportOnCapture, setAutoExportOnCapture] = useState<boolean>(
    initialPrefs.autoExportOnCapture
  );
  const [formats, setFormats] = useState<ExportFormatSelection>(initialPrefs.formats);

  const updateFormats = (updater: (prev: ExportFormatSelection) => ExportFormatSelection) => {
    setFormats((prev) => {
      const next = normalizeExportFormatSelection(updater(prev));
      saveCapturesExportPrefs({ autoExportOnCapture, formats: next });
      return next;
    });
  };

  const handleToggleAutoExport = (checked: boolean) => {
    setAutoExportOnCapture(checked);
    saveCapturesExportPrefs({ autoExportOnCapture: checked, formats });
    setExportNotice(
      checked
        ? 'Auto-export enabled: new PCAPs and handshakes added to /captures will automatically download checked Wireshark & audit formats.'
        : 'Auto-export paused.'
    );
  };

  const filtered = useMemo(
    () => filterCaptures(captures, protocol, query),
    [captures, protocol, query]
  );

  const selectedCapture =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? captures[0] ?? null;

  const allFormatsSelected =
    Boolean(formats.wiresharkPcap) &&
    formats.wiresharkFilter &&
    formats.jsonLog &&
    formats.csvTable &&
    formats.studyReport;

  const exportBundle = useMemo(
    () => formatCaptureExport(selectedCapture ? [selectedCapture] : [], formats),
    [selectedCapture, formats]
  );

  const totalCheckedExportCount =
    exportBundle.length + (selectedCapture && formats.wiresharkPcap ? 1 : 0);

  const handleToggleAllFormats = (checked: boolean) => {
    updateFormats(() => ({
      wiresharkPcap: checked,
      wiresharkFilter: checked,
      jsonLog: checked,
      csvTable: checked,
      studyReport: checked,
    }));
  };

  const handleImportRealCaptureFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(buf);
      const record = parseImportedPcapMetadata(file.name, bytes, 'Imported Local Capture');
      const granted = onAddSampleCapture(record, `import:${file.name}`);
      setSelectedId(record.id);
      setExportNotice(
        granted > 0
          ? `Imported real capture ${record.filename} (${bytes.length} bytes) into ${record.folder} (+${granted} XP).`
          : `Imported real capture ${record.filename} (${bytes.length} bytes) into ${record.folder}.`
      );
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleDownloadBundle = () => {
    if (!selectedCapture) return;
    const dlSet = buildCaptureDownloadSet(selectedCapture, formats);
    if (dlSet.binaryFiles.length === 0 && dlSet.textFiles.length === 0) {
      setExportNotice('Select at least one export format checkbox before downloading.');
      return;
    }

    dlSet.binaryFiles.forEach((bf) => {
      downloadBinaryFile(bf.bytes, bf.filename, 'application/vnd.tcpdump.pcap');
    });
    dlSet.textFiles.forEach((file) => {
      downloadTextFile(file.content, file.filename, 'text/plain;charset=utf-8');
    });

    const count = dlSet.binaryFiles.length + dlSet.textFiles.length;
    setExportNotice(
      `Exported ${count} file${count > 1 ? 's' : ''} (${dlSet.labels.join(', ')}).`
    );
  };

  const handleDownloadStandardPcap = () => {
    if (!selectedCapture) return;
    const { filename, bytes } = resolvePcapBytesForCapture(selectedCapture);
    downloadBinaryFile(bytes, filename, 'application/vnd.tcpdump.pcap');
    setExportNotice(`Downloaded standard libpcap binary (${filename}) ready for Wireshark.`);
  };

  const handleAdapterCaptureCollected = (capture: CaptureRecord, rewardKey: string): number => {
    const granted = onAddSampleCapture(capture, rewardKey);
    setSelectedId(capture.id);
    if (autoExportOnCapture) {
      const dlSet = buildCaptureDownloadSet(capture, formats);
      dlSet.binaryFiles.forEach((bf) => {
        downloadBinaryFile(bf.bytes, bf.filename, 'application/vnd.tcpdump.pcap');
      });
      dlSet.textFiles.forEach((file) => {
        downloadTextFile(file.content, file.filename, 'text/plain;charset=utf-8');
      });
    }
    return granted;
  };

  return (
    <section aria-label="Platygotchi Captures Folder" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div>
          <p className="text-xs font-mono text-[#E65C2E]">
            Platygotchi Specialty Bay · Dedicated /captures Directory & External USB Wi-Fi Adapters
          </p>
          <h1 className="text-2xl font-display font-bold text-[#F8FAFC] mt-1">
            Protocol Study Captures, USB Wi-Fi Adapters & PCAP Desk
          </h1>
          <p className="text-sm text-[#9FB0C3] mt-1 max-w-2xl">
            Bind a dedicated Panda PAU0F, Alfa, or TP-Link TL-WN722N USB Wi-Fi adapter for receive-only monitor or promiscuous captures while keeping your internal Wi-Fi card isolated for normal connectivity.
          </p>
        </div>

        <div className="self-start md:self-auto shrink-0">
          <input
            ref={importInputRef}
            type="file"
            accept=".pcap,.pcapng,.cap,.json,.csv"
            onChange={handleImportRealCaptureFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Import Real .pcap / .cap
          </button>
        </div>
      </div>

      {/* Continuous Passive Wi-Fi & Captive-Portal Scan & Collect (stays ON until turned off) */}
      <ContinuousWifiPanel
        config={continuousConfig}
        records={continuousRecords}
        sweepCount={continuousSweepCount}
        lastSweepIso={continuousLastSweepIso}
        lastSweepNote={continuousLastSweepNote}
        isSweeping={continuousIsSweeping}
        onToggleEnabled={onToggleContinuousEnabled}
        onChangeInterval={onChangeContinuousInterval}
        onToggleAutoSave={onToggleContinuousAutoSave}
        onToggleCommand={onToggleContinuousCommand}
        onToggleSweepBand={onToggleContinuousSweepBand}
        onTogglePscOnly6Ghz={onToggleContinuousPscOnly6Ghz}
        onToggleIncludeDfs5Ghz={onToggleContinuousIncludeDfs5Ghz}
        onManualSweep={onManualContinuousSweep}
        onClearCollected={onClearContinuousCollected}
        onSaveCollectedToCaptures={onSaveContinuousToCaptures}
      />

      {/* PlatyPi OS Wireshark & Npcap Live Packet Suite */}
      <WiresharkNpcapPanel onCaptureCollected={handleAdapterCaptureCollected} />

      {/* Simulated 802.11 Wi-Fi Deauth Frame Detector & Interference Counter */}
      <WifiDeauthDetectorPanel onCaptureCollected={handleAdapterCaptureCollected} />

      {/* nRF24L01+ & Sub-GHz CC1101 Receive-Only Packet Inspector & Live Waterfall */}
      <NrfSubGhzInspectorPanel onCaptureCollected={handleAdapterCaptureCollected} />

      {/* Dedicated External USB Wi-Fi Adapter Manager */}
      <WifiAdapterPanel onCaptureCollected={handleAdapterCaptureCollected} />

      {/* Filter bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#11161D] border border-[#24303D] rounded-lg self-start">
          {PROTOCOLS.map((proto) => (
            <button
              key={proto}
              type="button"
              onClick={() => setProtocol(proto)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                protocol === proto
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              {proto}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="captures-search" className="sr-only">
            Search captures folder
          </label>
          <input
            id="captures-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by filename, band, or notes..."
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#11161D] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Directory table */}
        <div className="lg:col-span-7 bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#222D3A] flex items-center justify-between text-xs text-[#8A9DB2]">
            <span className="inline-flex items-center gap-2 font-mono text-[#14B8A6] font-medium">
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
              /captures
            </span>
            <span className="font-mono tabular-nums">
              {filtered.length} of {captures.length} files
            </span>
          </div>

          {captures.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#F8FAFC]">No real captures stored yet.</p>
              <p className="text-xs text-[#9FB0C3] max-w-md mx-auto">
                PlatyPi never pre-seeds simulated capture files. Run a real passive Wi-Fi/BLE scan with an attached adapter or click &ldquo;Import Real .pcap / .cap&rdquo; above to inspect real packets.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#F8FAFC]">No captures match your current filter.</p>
              <p className="text-xs text-[#9FB0C3]">
                Clear the search input or reset protocol filters to view your real captures in /captures.
              </p>
              <button
                type="button"
                onClick={() => {
                  setProtocol('All');
                  setQuery('');
                }}
                className="mt-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#334155] text-[#EDF2F7] hover:bg-[#1B2430]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#222D3A] text-[11px] font-semibold text-[#8A9DB2] bg-[#0D1218]">
                    <th className="py-2.5 px-4">Filename</th>
                    <th className="py-2.5 px-3">Protocol</th>
                    <th className="py-2.5 px-3">Band</th>
                    <th className="py-2.5 px-4 text-right">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A222D] text-xs">
                  {filtered.map((item) => {
                    const isSelected = selectedCapture?.id === item.id;
                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#14B8A6]/12' : 'hover:bg-[#161E28]'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14B8A6]"
                          >
                            <div className="font-mono font-medium text-[#F8FAFC]">
                              {item.filename}
                            </div>
                            <div className="text-[11px] text-[#8A9DB2] mt-0.5 line-clamp-1">
                              {item.folder} · {item.timestamp}
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-3 font-medium text-[#CBD5E1] whitespace-nowrap">
                          {item.protocol}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#9FB0C3] whitespace-nowrap tabular-nums">
                          {item.frequency}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#9FB0C3] text-right whitespace-nowrap tabular-nums">
                          {(item.sizeBytes / 1024).toFixed(1)} KB
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inspector + Multi-Format Export Checkboxes */}
        <div className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-5">
          {selectedCapture ? (
            <>
              <div className="space-y-1.5 border-b border-[#222D3A] pb-4">
                <p className="text-xs font-mono text-[#14B8A6]">
                  {selectedCapture.folder}/{selectedCapture.filename}
                </p>
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  {selectedCapture.summary}
                </h2>
                <p className="text-xs text-[#9FB0C3] tabular-nums">
                  {selectedCapture.protocol} · {selectedCapture.frequency} · {selectedCapture.sourceLabel}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">Frame Anatomy Preview</h3>
                <pre className="p-3 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {selectedCapture.framePreview}
                </pre>
                <p className="text-xs text-[#9FB0C3] leading-relaxed">
                  {selectedCapture.educationalNotes}
                </p>
              </div>
            </>
          ) : (
            <div className="border-b border-[#222D3A] pb-3">
              <p className="text-xs text-[#8A9DB2]">
                Configure your /captures export preferences below, or select a captured file once collected.
              </p>
            </div>
          )}

          {/* Export format checkboxes (always accessible) */}
          <div className="space-y-3 pt-1" data-testid="captures-export-panel">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#F8FAFC]">Export Formats</h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFormatsSelected}
                  onChange={(e) => handleToggleAllFormats(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0B0F14] accent-[#E65C2E]"
                />
                Select All
              </label>
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[#14B8A6]/40 bg-[#14B8A6]/10 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={autoExportOnCapture}
                onChange={(e) => handleToggleAutoExport(e.target.checked)}
                data-testid="captures-auto-export-checkbox"
                className="mt-0.5 rounded border-[#334155] accent-[#14B8A6]"
              />
              <span className="text-[#E2E8F0]">
                <strong className="text-[#2DD4BF]">Auto-export on capture / handshake:</strong>{' '}
                Automatically export checked Wireshark &amp; audit files whenever new handshakes or PCAPs enter /captures.
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#24303D] bg-[#0D1218] hover:border-[#36475A] cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(formats.wiresharkPcap)}
                  onChange={(e) =>
                    updateFormats((prev) => ({ ...prev, wiresharkPcap: e.target.checked }))
                  }
                  data-testid="export-format-wireshark-pcap"
                  className="rounded border-[#334155] accent-[#E65C2E]"
                />
                <span className="text-[#EDF2F7] font-medium">
                  Wireshark Binary Capture (.pcap)
                </span>
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#24303D] bg-[#0D1218] hover:border-[#36475A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formats.wiresharkFilter}
                  onChange={(e) =>
                    updateFormats((prev) => ({ ...prev, wiresharkFilter: e.target.checked }))
                  }
                  data-testid="export-format-wireshark-filter"
                  className="rounded border-[#334155] accent-[#E65C2E]"
                />
                <span className="text-[#EDF2F7] font-medium">Wireshark Filter (.txt)</span>
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#24303D] bg-[#0D1218] hover:border-[#36475A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formats.jsonLog}
                  onChange={(e) =>
                    updateFormats((prev) => ({ ...prev, jsonLog: e.target.checked }))
                  }
                  className="rounded border-[#334155] accent-[#E65C2E]"
                />
                <span className="text-[#EDF2F7] font-medium">Structured JSON (.json)</span>
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#24303D] bg-[#0D1218] hover:border-[#36475A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formats.csvTable}
                  onChange={(e) =>
                    updateFormats((prev) => ({ ...prev, csvTable: e.target.checked }))
                  }
                  className="rounded border-[#334155] accent-[#E65C2E]"
                />
                <span className="text-[#EDF2F7] font-medium">CSV Table (.csv)</span>
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#24303D] bg-[#0D1218] hover:border-[#36475A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formats.studyReport}
                  onChange={(e) =>
                    updateFormats((prev) => ({ ...prev, studyReport: e.target.checked }))
                  }
                  className="rounded border-[#334155] accent-[#E65C2E]"
                />
                <span className="text-[#EDF2F7] font-medium">Study Report (.md)</span>
              </label>
            </div>

            <p className="text-[11px] text-[#8A9DB2]">
              Wireshark &amp; defensive inspection formats only — credential-cracking exports (Hashcat / John the Ripper) are disabled.
            </p>

            {selectedCapture && exportBundle.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#8A9DB2]">
                  Preview ({exportBundle[0].filename}):
                </p>
                <pre className="p-2.5 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#CBD5E1] font-mono text-[11px] max-h-28 overflow-auto">
                  {exportBundle[0].content}
                </pre>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!selectedCapture}
                data-testid="captures-export-checked-btn"
                onClick={handleDownloadBundle}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-45 text-[#041412] transition-colors"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Export Checked ({totalCheckedExportCount})
              </button>

              <button
                type="button"
                disabled={!selectedCapture}
                onClick={handleDownloadStandardPcap}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] disabled:opacity-45 text-[#F8FAFC] transition-colors"
              >
                <Download className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                Download .pcap Binary
              </button>
            </div>

            {exportNotice && (
              <p className="text-xs text-[#14B8A6] font-medium" role="status">
                {exportNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
