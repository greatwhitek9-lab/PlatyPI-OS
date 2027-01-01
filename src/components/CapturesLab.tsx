/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Edit3,
  FilePlus2,
  FolderOpen,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaptureRecord, ExportFormatSelection, ProtocolCategory } from '../data/seedData';
import { filterCaptures, formatCaptureExport } from '../utils/workbenchLogic';
import { parseImportedPcapMetadata } from '../utils/wifiAdapterLogic';
import { downloadBinaryFile, downloadTextFile } from '../utils/browserDownload';
import {
  buildCaptureDownloadSet,
  type CaptureSubfolder,
  type CapturesFolderExportPrefs,
  createAllPentestFormatsSelection,
  encodeUint8ArrayToBase64,
  loadCapturesExportPrefs,
  normalizeExportFormatSelection,
  PENTEST_EXPORT_FORMAT_CATALOG,
  resolvePcapBytesForCapture,
  saveCapturesExportPrefs,
} from '../utils/capturesFolderEngine';
import type { CapturesFolderStats, StoredCaptureEntry } from '../utils/capturesStoreServer';
import { WifiAdapterPanel } from './WifiAdapterPanel';
import { WiresharkNpcapPanel } from './WiresharkNpcapPanel';
import { ContinuousWifiPanel } from './ContinuousWifiPanel';
import { WifiDeauthDetectorPanel } from './WifiDeauthDetectorPanel';
import { NrfSubGhzInspectorPanel } from './NrfSubGhzInspectorPanel';
import { WifiPacketSnifferPanel } from './WifiPacketSnifferPanel';
import { CaptureExportSettingsModal } from './CaptureExportSettingsModal';
import type { ContinuousWifiConfig, ContinuousWifiRecord, WifiBandId } from '../utils/continuousWifiLogic';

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
  capturesExportPrefs?: CapturesFolderExportPrefs;
  onUpdateCapturesExportPrefs?: (
    updater: (prev: CapturesFolderExportPrefs) => CapturesFolderExportPrefs
  ) => void;
  onOpenCaptureSettings?: () => void;
  capturesSyncNonce?: number;
}

type CapturesSectionTab =
  | 'all'
  | 'wifi-sniffer'
  | 'file-manager'
  | 'continuous-wireshark'
  | 'deauth-adapters';

const PROTOCOLS: Array<ProtocolCategory | 'All'> = ['All', 'Wi-Fi', 'BLE', 'Sub-GHz', 'SDR', 'NFC'];
const SUBFOLDERS: Array<'all' | CaptureSubfolder> = [
  'all',
  'handshakes',
  'wifi',
  'ble',
  'wireless',
  'rf',
];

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
  capturesExportPrefs,
  onUpdateCapturesExportPrefs,
  onOpenCaptureSettings,
  capturesSyncNonce = 0,
}) => {
  const [sectionTab, setSectionTab] = useState<CapturesSectionTab>('all');
  const [protocol, setProtocol] = useState<ProtocolCategory | 'All'>('All');
  const [subfolderFilter, setSubfolderFilter] = useState<'all' | CaptureSubfolder>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(captures[0]?.id ?? '');
  const [exportNotice, setExportNotice] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [localPrefs, setLocalPrefs] = useState<CapturesFolderExportPrefs>(() =>
    loadCapturesExportPrefs()
  );
  const [localSettingsModalOpen, setLocalSettingsModalOpen] = useState(false);

  const effectivePrefs = capturesExportPrefs ?? localPrefs;
  const autoExportOnCapture = effectivePrefs.autoExportOnCapture;
  const formats = effectivePrefs.formats;

  const [diskCaptures, setDiskCaptures] = useState<StoredCaptureEntry[]>([]);
  const [diskFolderNote, setDiskFolderNote] = useState<string>('./captures');
  const [folderStats, setFolderStats] = useState<CapturesFolderStats | null>(null);
  const [reexportingAll, setReexportingAll] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Custom Wireless Data quick-save drawer
  const [wirelessDrawerOpen, setWirelessDrawerOpen] = useState(false);
  const [wirelessTitle, setWirelessTitle] = useState('wireless_survey_log');
  const [wirelessSsid, setWirelessSsid] = useState('');
  const [wirelessBssid, setWirelessBssid] = useState('');
  const [wirelessChannel, setWirelessChannel] = useState('6');
  const [wirelessNotes, setWirelessNotes] = useState('');

  const syncDiskCaptures = useCallback(async () => {
    try {
      const resp = await fetch('/api/captures');
      if (!resp.ok) return;
      const data = await resp.json();
      if (data?.ok) {
        if (Array.isArray(data.entries)) {
          setDiskCaptures(data.entries);
        }
        if (data.stats) {
          setFolderStats(data.stats);
        }
        if (data.settings && !capturesExportPrefs) {
          const nextAuto = Boolean(data.settings.autoExportOnCapture);
          const nextFormats = normalizeExportFormatSelection(data.settings.formats);
          setLocalPrefs({ autoExportOnCapture: nextAuto, formats: nextFormats });
          saveCapturesExportPrefs({ autoExportOnCapture: nextAuto, formats: nextFormats });
        }
        if (typeof data.folderPath === 'string') {
          setDiskFolderNote(data.folderPath);
        }
      }
    } catch {
      // Non-blocking when offline
    }
  }, [capturesExportPrefs]);

  useEffect(() => {
    void syncDiskCaptures();
  }, [syncDiskCaptures, capturesSyncNonce]);

  const persistBackendSettings = useCallback(
    async (nextAuto: boolean, nextFormats: ExportFormatSelection) => {
      try {
        await fetch('/api/captures/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            autoExportOnCapture: nextAuto,
            formats: nextFormats,
          }),
        });
      } catch {
        // Local storage remains updated when backend is unreachable
      }
    },
    []
  );

  const updateFormats = (updater: (prev: ExportFormatSelection) => ExportFormatSelection) => {
    if (onUpdateCapturesExportPrefs) {
      onUpdateCapturesExportPrefs((prev) => ({
        ...prev,
        formats: normalizeExportFormatSelection(updater(prev.formats)),
      }));
      return;
    }
    setLocalPrefs((prev) => {
      const next = {
        autoExportOnCapture: prev.autoExportOnCapture,
        formats: normalizeExportFormatSelection(updater(prev.formats)),
      };
      saveCapturesExportPrefs(next);
      void persistBackendSettings(next.autoExportOnCapture, next.formats);
      return next;
    });
  };

  const handleToggleAutoExport = (checked: boolean) => {
    if (onUpdateCapturesExportPrefs) {
      onUpdateCapturesExportPrefs((prev) => ({ ...prev, autoExportOnCapture: checked }));
    } else {
      setLocalPrefs((prev) => {
        const next = { ...prev, autoExportOnCapture: checked };
        saveCapturesExportPrefs(next);
        void persistBackendSettings(checked, next.formats);
        return next;
      });
    }
    setExportNotice(
      checked
        ? 'Auto-export enabled: new captures & handshakes automatically write every checked pentest format into captures/.'
        : 'Auto-export paused.'
    );
  };

  const persistCaptureToDisk = useCallback(
    async (record: CaptureRecord, rawBytes?: Uint8Array) => {
      try {
        const b64 =
          record.rawPcapBase64 && record.rawPcapBase64.trim().length > 0
            ? record.rawPcapBase64
            : rawBytes
            ? encodeUint8ArrayToBase64(rawBytes)
            : encodeUint8ArrayToBase64(resolvePcapBytesForCapture(record).bytes);
        const resp = await fetch('/api/captures/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: record.filename,
            pcapBase64: b64,
            protocol: record.protocol,
            dataKind: record.dataKind,
            frequency: record.frequency,
            summary: record.summary,
            sourceLabel: record.sourceLabel,
            handshakeCount: record.handshakeCount,
            ssid: record.ssid,
            bssid: record.bssid,
            channel: record.channel,
            rssiDbm: record.rssiDbm,
            formats,
            autoExportOnCapture,
          }),
        });
        if (resp.ok) {
          await syncDiskCaptures();
        }
      } catch {
        // Non-blocking when offline
      }
    },
    [autoExportOnCapture, formats, syncDiskCaptures]
  );

  const filtered = useMemo(
    () => filterCaptures(captures, protocol, query),
    [captures, protocol, query]
  );

  const filteredDiskCaptures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return diskCaptures.filter((entry) => {
      if (subfolderFilter !== 'all' && entry.subfolder !== subfolderFilter) return false;
      if (protocol !== 'All' && entry.protocol !== protocol) return false;
      if (!q) return true;
      return (
        entry.filename.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        (entry.ssid ?? '').toLowerCase().includes(q) ||
        (entry.bssid ?? '').toLowerCase().includes(q) ||
        entry.subfolder.toLowerCase().includes(q)
      );
    });
  }, [diskCaptures, subfolderFilter, protocol, query]);

  const selectedCapture =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? captures[0] ?? null;

  const checkedFormatCount = PENTEST_EXPORT_FORMAT_CATALOG.filter((spec) =>
    Boolean(formats[spec.id])
  ).length;
  const allFormatsSelected = checkedFormatCount === PENTEST_EXPORT_FORMAT_CATALOG.length;

  const exportBundle = useMemo(
    () => formatCaptureExport(selectedCapture ? [selectedCapture] : [], formats),
    [selectedCapture, formats]
  );

  const handleToggleAllFormats = (checked: boolean) => {
    updateFormats(() => createAllPentestFormatsSelection(checked));
  };

  const handleImportRealCaptureFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(buf);
      const parsedRecord = parseImportedPcapMetadata(file.name, bytes, 'Imported Local Capture');
      const record: CaptureRecord = {
        ...parsedRecord,
        rawPcapBase64: encodeUint8ArrayToBase64(bytes),
      };
      const granted = onAddSampleCapture(record, `import:${file.name}`);
      setSelectedId(record.id);
      if (!onUpdateCapturesExportPrefs) {
        void persistCaptureToDisk(record, bytes);
      }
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
      `Exported ${count} file${count > 1 ? 's' : ''} simultaneously (${dlSet.labels.join(', ')}).`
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
    if (!onUpdateCapturesExportPrefs) {
      void persistCaptureToDisk(capture);
    }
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

  const handleReexportDiskCapture = async (entryId: string) => {
    try {
      const resp = await fetch(`/api/captures/${encodeURIComponent(entryId)}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoExportOnCapture, formats }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setExportNotice(data?.error || 'Could not re-export capture.');
        return;
      }
      await syncDiskCaptures();
      setExportNotice(
        `Exported ${data.entry?.exports?.length ?? 0} checked pentest format(s) for ${data.entry?.filename ?? entryId} in captures/.`
      );
    } catch {
      setExportNotice('Could not reach backend /api/captures/:id/export.');
    }
  };

  const handleReexportAllDiskCaptures = async () => {
    setReexportingAll(true);
    try {
      const resp = await fetch('/api/captures/export-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoExportOnCapture, formats }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setExportNotice(data?.error || 'Batch export failed.');
        return;
      }
      await syncDiskCaptures();
      setExportNotice(
        `Simultaneously generated all checked pentest formats for ${data.updatedCount ?? 0} capture(s) inside captures/.`
      );
    } catch {
      setExportNotice('Could not reach backend /api/captures/export-all.');
    } finally {
      setReexportingAll(false);
    }
  };

  const handleCommitRename = async (entryId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    try {
      const resp = await fetch(`/api/captures/${encodeURIComponent(entryId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: trimmed }),
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setDiskCaptures(Array.isArray(data.entries) ? data.entries : diskCaptures);
        if (data.stats) setFolderStats(data.stats);
        setExportNotice(`Renamed capture to ${data.entry?.filename ?? trimmed}.`);
      } else {
        setExportNotice(data?.error || 'Rename failed.');
      }
    } catch {
      setExportNotice('Backend rename unavailable.');
    } finally {
      setRenamingId(null);
    }
  };

  const handleDeleteDiskCapture = async (entryId: string, filename: string) => {
    try {
      const resp = await fetch(`/api/captures/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setDiskCaptures(Array.isArray(data.entries) ? data.entries : []);
        if (data.stats) setFolderStats(data.stats);
        setExportNotice(`Deleted ${filename} and its exported artifacts from captures/.`);
      } else {
        setExportNotice(data?.error || 'Delete failed.');
      }
    } catch {
      setExportNotice('Backend delete unavailable.');
    }
  };

  const handleSaveWirelessData = async (e: React.FormEvent) => {
    e.preventDefault();
    const notes = wirelessNotes.trim();
    const ssid = wirelessSsid.trim();
    const bssid = wirelessBssid.trim();
    const channelNum = Number.parseInt(wirelessChannel, 10) || 6;
    if (!notes && !ssid && !bssid) {
      setExportNotice('Enter wireless survey notes, SSID, or BSSID before saving to captures/wireless.');
      return;
    }
    const payload = {
      schema: 'platypi.wireless-survey.v1',
      title: wirelessTitle.trim() || 'wireless_survey_log',
      ssid: ssid || undefined,
      bssid: bssid || undefined,
      channel: channelNum,
      notes,
      recordedAtIso: new Date().toISOString(),
    };
    try {
      const resp = await fetch('/api/captures/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: wirelessTitle.trim() || 'wireless_survey_log',
          protocol: 'Wi-Fi',
          dataKind: 'wireless-data',
          ssid: ssid || undefined,
          bssid: bssid || undefined,
          channel: channelNum,
          summary: `Wireless survey${ssid ? `: ${ssid}` : ''}${notes ? ` · ${notes.slice(0, 64)}` : ''}`,
          sourceLabel: 'Platygotchi Wireless Data Recorder',
          wirelessData: JSON.stringify(payload, null, 2),
          formats,
          autoExportOnCapture,
        }),
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        await syncDiskCaptures();
        setWirelessNotes('');
        setWirelessDrawerOpen(false);
        setExportNotice(
          `Saved ${data.entry?.filename} into captures/${data.entry?.subfolder}/ with ${data.entry?.exports?.length ?? 0} exported format(s).`
        );
      } else {
        setExportNotice(data?.error || 'Could not save wireless data.');
      }
    } catch {
      setExportNotice('Backend /api/captures/save unreachable.');
    }
  };

  const openSettings = () => {
    if (onOpenCaptureSettings) {
      onOpenCaptureSettings();
    } else {
      setLocalSettingsModalOpen(true);
    }
  };

  return (
    <section aria-label="Platygotchi Captures Folder" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div>
          <p className="text-xs font-mono text-[#E65C2E]">
            Platygotchi Specialty Bay · Dedicated captures/ File Manager &amp; Real-Time Wi-Fi / AP Sniffer
          </p>
          <h1 className="text-2xl font-display font-bold text-[#F8FAFC] mt-1">
            Captures Folder, Real-Time Wi-Fi Sniffer &amp; Multi-Format Pentest Export
          </h1>
          <p className="text-sm text-[#9FB0C3] mt-1 max-w-2xl">
            Capture live 802.11 frames, AP beacons, EAPOL handshakes, and wireless surveys into{' '}
            <code className="font-mono text-[#CBD5E1]">captures/</code> and export simultaneously into Wireshark, PCAPNG, Aircrack, Kismet, WiGLE, JSON, CSV, and Markdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
          <button
            type="button"
            data-testid="captures-open-settings-btn"
            onClick={openSettings}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            Export Settings ({checkedFormatCount}/{PENTEST_EXPORT_FORMAT_CATALOG.length})
          </button>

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
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Import Real .pcap / .cap
          </button>
        </div>
      </div>

      {/* Section Switcher Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#11161D] border border-[#24303D] rounded-lg self-start">
        {(
          [
            ['all', 'All Modules'],
            ['wifi-sniffer', 'Wi-Fi / AP Sniffer'],
            ['file-manager', 'captures/ File Manager'],
            ['continuous-wireshark', 'Continuous & Wireshark'],
            ['deauth-adapters', 'Deauth & RF Adapters'],
          ] as Array<[CapturesSectionTab, string]>
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            data-testid={`captures-section-tab-${tabId}`}
            onClick={() => setSectionTab(tabId)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === tabId
                ? 'bg-[#14B8A6] text-[#041412]'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Real-Time Wi-Fi / AP Packet Capture Sniffer */}
      {(sectionTab === 'all' || sectionTab === 'wifi-sniffer') && (
        <WifiPacketSnifferPanel
          onCaptureCollected={handleAdapterCaptureCollected}
          onOpenExportSettings={openSettings}
        />
      )}

      {/* Continuous & Wireshark Suite */}
      {(sectionTab === 'all' || sectionTab === 'continuous-wireshark') && (
        <>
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
          <WiresharkNpcapPanel onCaptureCollected={handleAdapterCaptureCollected} />
        </>
      )}

      {/* Deauth, nRF24/Sub-GHz & USB Wi-Fi Adapters */}
      {(sectionTab === 'all' || sectionTab === 'deauth-adapters') && (
        <>
          <WifiDeauthDetectorPanel onCaptureCollected={handleAdapterCaptureCollected} />
          <NrfSubGhzInspectorPanel onCaptureCollected={handleAdapterCaptureCollected} />
          <WifiAdapterPanel onCaptureCollected={handleAdapterCaptureCollected} />
        </>
      )}

      {/* Workspace Captures + Server File Manager + Simultaneous Export Desk */}
      {(sectionTab === 'all' || sectionTab === 'file-manager') && (
        <div className="space-y-5">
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="captures-save-wireless-toggle-btn"
                onClick={() => setWirelessDrawerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#11161D] hover:bg-[#1B2430] text-[#14B8A6] whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                Save Wireless Data
              </button>

              <div className="relative w-full sm:w-64">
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
                  placeholder="Filter by filename, SSID, BSSID..."
                  className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#11161D] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
                />
              </div>
            </div>
          </div>

          {/* Inline Wireless Data Quick-Save Drawer */}
          {wirelessDrawerOpen && (
            <form
              onSubmit={(e) => void handleSaveWirelessData(e)}
              data-testid="captures-wireless-data-form"
              className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F8FAFC]">
                  Save Wireless Data / Survey into <code className="font-mono text-[#14B8A6]">captures/wireless/</code>
                </h3>
                <button
                  type="button"
                  onClick={() => setWirelessDrawerOpen(false)}
                  className="text-xs text-[#8A9DB2] hover:text-white"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                <input
                  type="text"
                  value={wirelessTitle}
                  onChange={(e) => setWirelessTitle(e.target.value)}
                  placeholder="Filename prefix"
                  aria-label="Wireless data filename"
                  className="px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] font-mono"
                />
                <input
                  type="text"
                  value={wirelessSsid}
                  onChange={(e) => setWirelessSsid(e.target.value)}
                  placeholder="Target SSID (optional)"
                  aria-label="Target SSID"
                  className="px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC]"
                />
                <input
                  type="text"
                  value={wirelessBssid}
                  onChange={(e) => setWirelessBssid(e.target.value)}
                  placeholder="BSSID (00:11:22:33:44:55)"
                  aria-label="Target BSSID"
                  className="px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] font-mono"
                />
                <input
                  type="number"
                  min={1}
                  max={233}
                  value={wirelessChannel}
                  onChange={(e) => setWirelessChannel(e.target.value)}
                  placeholder="Channel"
                  aria-label="Wireless channel"
                  className="px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] font-mono"
                />
              </div>
              <textarea
                rows={2}
                value={wirelessNotes}
                onChange={(e) => setWirelessNotes(e.target.value)}
                placeholder="Paste survey telemetry, AP channel observations, or wireless probe findings..."
                aria-label="Wireless telemetry payload"
                className="w-full px-3 py-2 rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] font-mono text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="captures-save-wireless-submit-btn"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412]"
                >
                  Save to captures/wireless &amp; Export Checked Formats
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Workspace Directory + Server Backend captures/ File Manager */}
            <div className="lg:col-span-7 space-y-5">
              {/* Backend Dedicated captures/ File Manager */}
              <div
                className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden"
                data-testid="captures-disk-folder-panel"
              >
                <div className="px-5 py-3.5 border-b border-[#222D3A] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <span className="inline-flex items-center gap-2 font-mono text-[#14B8A6] font-semibold">
                      <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Dedicated captures/ File Manager ({filteredDiskCaptures.length})
                    </span>
                    <p className="text-[11px] font-mono text-[#8A9DB2] truncate" title={diskFolderNote}>
                      {diskFolderNote}
                      {folderStats
                        ? ` · ${folderStats.totalExportFiles} exported artifact(s)`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="captures-export-all-disk-btn"
                      disabled={reexportingAll || diskCaptures.length === 0 || checkedFormatCount === 0}
                      onClick={() => void handleReexportAllDiskCaptures()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-45 text-[#041412] whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${reexportingAll ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      Export All Checked
                    </button>
                  </div>
                </div>

                {/* Subfolder tabs */}
                <div className="px-4 py-2 border-b border-[#222D3A] bg-[#0D1218] flex flex-wrap items-center gap-1.5 text-[11px]">
                  {SUBFOLDERS.map((sub) => {
                    const count =
                      sub === 'all'
                        ? diskCaptures.length
                        : folderStats?.subfolders?.[sub] ??
                          diskCaptures.filter((d) => d.subfolder === sub).length;
                    return (
                      <button
                        key={sub}
                        type="button"
                        data-testid={`captures-subfolder-tab-${sub}`}
                        onClick={() => setSubfolderFilter(sub)}
                        className={`px-2.5 py-1 rounded font-mono transition-colors whitespace-nowrap ${
                          subfolderFilter === sub
                            ? 'bg-[#E65C2E] text-white font-semibold'
                            : 'text-[#9FB0C3] hover:text-white bg-[#11161D]'
                        }`}
                      >
                        {sub === 'all' ? 'All Folders' : `${sub}/`} ({count})
                      </button>
                    );
                  })}
                </div>

                {filteredDiskCaptures.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#8A9DB2] space-y-1.5">
                    <p className="text-[#CBD5E1] font-medium">
                      No files in this <code className="font-mono">captures/</code> folder view yet.
                    </p>
                    <p>
                      Save a Wi-Fi/BLE sniffer session, EAPOL handshake, wireless survey, or import a <code className="font-mono">.pcap</code> to persist files on disk with all checked pentest exports.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#1A222D] max-h-[420px] overflow-y-auto">
                    {filteredDiskCaptures.map((item) => {
                      const isRenaming = renamingId === item.id;
                      return (
                        <li
                          key={item.id}
                          data-testid={`disk-capture-item-${item.id}`}
                          className="p-3.5 text-xs space-y-2 hover:bg-[#141B24] transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              {isRenaming ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') void handleCommitRename(item.id);
                                      if (e.key === 'Escape') setRenamingId(null);
                                    }}
                                    aria-label={`Rename ${item.filename}`}
                                    data-testid={`disk-capture-rename-input-${item.id}`}
                                    className="flex-1 px-2.5 py-1 rounded border border-[#14B8A6] bg-[#090C10] text-[#F8FAFC] font-mono text-xs"
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    data-testid={`disk-capture-rename-save-${item.id}`}
                                    onClick={() => void handleCommitRename(item.id)}
                                    className="px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingId(null)}
                                    className="px-2 py-1 rounded border border-[#334155] text-[#9FB0C3]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <code className="font-mono text-[11px] text-[#14B8A6]">
                                    {item.subfolder}/
                                  </code>
                                  <span className="font-mono font-semibold text-[#F8FAFC] truncate">
                                    {item.filename}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
                                    {(item.sizeBytes / 1024).toFixed(1)} KB
                                  </span>
                                </div>
                              )}
                              <p className="text-[11px] text-[#9FB0C3] truncate">
                                {item.summary}
                                {item.ssid ? ` · SSID ${item.ssid}` : ''}
                                {item.bssid ? ` (${item.bssid})` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                title="Re-export with currently checked formats"
                                data-testid={`disk-capture-reexport-btn-${item.id}`}
                                onClick={() => void handleReexportDiskCapture(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#1E2936] text-[#14B8A6] text-[11px] font-semibold"
                              >
                                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                                Export
                              </button>
                              <a
                                href={`/api/captures/${encodeURIComponent(item.id)}/bundle.zip`}
                                download={`${item.id}.zip`}
                                data-testid={`disk-capture-zip-link-${item.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#1E2936] text-[#CBD5E1] text-[11px] font-semibold"
                              >
                                <Archive className="w-3 h-3" aria-hidden="true" />
                                .zip
                              </a>
                              <button
                                type="button"
                                title="Rename capture file"
                                data-testid={`disk-capture-rename-btn-${item.id}`}
                                onClick={() => {
                                  setRenamingId(item.id);
                                  setRenameDraft(item.filename);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2C3A4B] bg-[#0B0F14] hover:bg-[#1E2936] text-[#CBD5E1] text-[11px]"
                              >
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                                Rename
                              </button>
                              <button
                                type="button"
                                title="Delete capture and exports from disk"
                                data-testid={`disk-capture-delete-btn-${item.id}`}
                                onClick={() => void handleDeleteDiskCapture(item.id, item.filename)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/35 bg-rose-950/20 hover:bg-rose-900/40 text-rose-300 text-[11px]"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                            {item.exports.map((exp) => (
                              <a
                                key={exp.relativePath}
                                href={`/api/captures/download?path=${encodeURIComponent(exp.relativePath)}`}
                                download={exp.filename}
                                className="text-[#14B8A6] hover:text-[#2DD4BF] underline font-mono"
                              >
                                {exp.formatLabel}
                              </a>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Workspace In-Memory / Session Captures Table */}
              <div className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#222D3A] flex items-center justify-between text-xs text-[#8A9DB2]">
                  <span className="inline-flex items-center gap-2 font-mono text-[#CBD5E1] font-medium">
                    <FolderOpen className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                    Session /captures Inspector Index
                  </span>
                  <span className="font-mono tabular-nums">
                    {filtered.length} of {captures.length} files
                  </span>
                </div>

                {captures.length === 0 ? (
                  <div className="p-7 text-center space-y-2">
                    <p className="text-sm font-medium text-[#F8FAFC]">No session captures queued yet.</p>
                    <p className="text-xs text-[#9FB0C3] max-w-md mx-auto">
                      Capture packets from the Wi-Fi / AP Sniffer above, BleAudioLab, or click &ldquo;Import Real .pcap / .cap&rdquo; to inspect frames and download simultaneous exports.
                    </p>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="p-7 text-center space-y-2">
                    <p className="text-sm font-medium text-[#F8FAFC]">No captures match your current filter.</p>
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
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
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
            </div>

            {/* Right: Inspector + Simultaneous 9-Format Export Panel */}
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
                    Configure simultaneous pentest export formats below, or select a captured session to preview and download.
                  </p>
                </div>
              )}

              {/* Export format checkboxes (all 9 pentest formats) */}
              <div className="space-y-3 pt-1" data-testid="captures-export-panel">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#F8FAFC]">
                    Simultaneous Pentest Formats ({checkedFormatCount}/{PENTEST_EXPORT_FORMAT_CATALOG.length})
                  </h3>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allFormatsSelected}
                        onChange={(e) => handleToggleAllFormats(e.target.checked)}
                        className="rounded border-[#334155] bg-[#0B0F14] accent-[#E65C2E]"
                      />
                      Select All
                    </label>
                    <button
                      type="button"
                      onClick={openSettings}
                      className="text-[11px] font-semibold text-[#14B8A6] hover:underline"
                    >
                      Settings Menu
                    </button>
                  </div>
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
                    Write and export every checked format simultaneously whenever new captures enter /captures.
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {PENTEST_EXPORT_FORMAT_CATALOG.map((spec) => {
                    const testId =
                      spec.id === 'wiresharkPcap'
                        ? 'export-format-wireshark-pcap'
                        : spec.id === 'wiresharkFilter'
                        ? 'export-format-wireshark-filter'
                        : `export-format-${spec.id}`;
                    return (
                      <label
                        key={spec.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          formats[spec.id]
                            ? 'border-[#14B8A6]/55 bg-[#0D1A1D]'
                            : 'border-[#24303D] bg-[#0D1218] hover:border-[#36475A]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(formats[spec.id])}
                          onChange={(e) =>
                            updateFormats((prev) => ({
                              ...prev,
                              [spec.id]: e.target.checked,
                            }))
                          }
                          data-testid={testId}
                          className="mt-0.5 rounded border-[#334155] accent-[#E65C2E]"
                        />
                        <span className="min-w-0">
                          <span className="block text-[#EDF2F7] font-medium leading-snug">
                            {spec.label}
                          </span>
                          <span className="block text-[10px] font-mono text-[#8A9DB2]">
                            {spec.suite}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                <p className="text-[11px] text-[#8A9DB2]">
                  Defensive &amp; standard pentest telemetry formats only — credential-cracking exports (Hashcat / John the Ripper) remain disabled.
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
                    Export Checked ({checkedFormatCount})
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
        </div>
      )}

      {!onOpenCaptureSettings && (
        <CaptureExportSettingsModal
          open={localSettingsModalOpen}
          onClose={() => setLocalSettingsModalOpen(false)}
          autoExportOnCapture={autoExportOnCapture}
          onToggleAutoExport={handleToggleAutoExport}
          formats={formats}
          onUpdateFormats={updateFormats}
          onApplyAndReexportAll={handleReexportAllDiskCaptures}
          reexporting={reexportingAll}
          folderPath={diskFolderNote}
          folderStats={folderStats}
          statusMessage={exportNotice}
        />
      )}
    </section>
  );
};
