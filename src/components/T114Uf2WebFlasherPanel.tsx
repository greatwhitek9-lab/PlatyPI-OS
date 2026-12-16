import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  Usb,
  Zap,
} from 'lucide-react';
import { downloadFromEndpoint, formatDownloadSize } from '../utils/browserDownload';
import {
  HELTEC_USB_FILTERS,
  type HeltecBleChannel,
  type HeltecBlePhy,
  type HeltecFirmwareProfileId,
} from '../utils/heltecT114Logic';
import {
  buildT114Uf2Image,
  DEFAULT_T114_ADAPTER_STATE,
  generatePi5T114BleServiceUnit,
  inspectUf2Buffer,
  normalizeT114AdapterState,
  parseInfoUf2Txt,
  PLATYPI_T114_ADAPTER_STORAGE_KEY,
  T114_UF2_FIRMWARE_CATALOG,
  type T114BleTransportMode,
  type T114ExternalBleAdapterState,
  type T114InfoUf2Parsed,
  type T114Uf2FlavorId,
  type T114Uf2InspectionResult,
} from '../utils/t114Uf2FlasherEngine';

interface DetectedBootloaderDrive {
  mountPath: string;
  volumeName: string;
  info: T114InfoUf2Parsed;
}

interface DetectedSerialAdapter {
  devicePath: string;
  label: string;
}

export interface T114Uf2WebFlasherPanelProps {
  channel?: HeltecBleChannel;
  phy?: HeltecBlePhy;
  rssiFloorDbm?: number;
  activeProfileId?: HeltecFirmwareProfileId;
  onSyncProfileFromFlasher?: (profileId: HeltecFirmwareProfileId) => void;
  onOpenBleAudioTab?: () => void;
  onAdapterBoundChange?: (state: T114ExternalBleAdapterState) => void;
  onLogMessage?: (msg: string) => void;
  onEarnGuardedXp?: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

const FLAVOR_ORDER: readonly T114Uf2FlavorId[] = [
  'platypus',
  'naughty-platypus',
  't114-uf2-bootloader',
];

function loadSavedAdapterState(): T114ExternalBleAdapterState {
  if (typeof window === 'undefined') return { ...DEFAULT_T114_ADAPTER_STATE };
  try {
    const raw = window.localStorage.getItem(PLATYPI_T114_ADAPTER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_T114_ADAPTER_STATE };
    return normalizeT114AdapterState(JSON.parse(raw) as Partial<T114ExternalBleAdapterState>);
  } catch {
    return { ...DEFAULT_T114_ADAPTER_STATE };
  }
}

export const T114Uf2WebFlasherPanel: React.FC<T114Uf2WebFlasherPanelProps> = ({
  channel: externalChannel,
  phy: externalPhy,
  rssiFloorDbm = -92,
  onSyncProfileFromFlasher,
  onOpenBleAudioTab,
  onAdapterBoundChange,
  onLogMessage,
  onEarnGuardedXp,
}) => {
  const [selectedFlavor, setSelectedFlavor] = useState<T114Uf2FlavorId>('platypus');
  const [bakeChannel, setBakeChannel] = useState<HeltecBleChannel>(externalChannel ?? 'all');
  const [bakePhy, setBakePhy] = useState<HeltecBlePhy>(externalPhy ?? '1M');
  const [enableL76kGps, setEnableL76kGps] = useState(true);
  const [enableBluezHciBridge, setEnableBluezHciBridge] = useState(true);
  const [enableNusCompanion, setEnableNusCompanion] = useState(false);

  const channel = externalChannel ?? bakeChannel;
  const phy = externalPhy ?? bakePhy;

  const [customUf2Bytes, setCustomUf2Bytes] = useState<Uint8Array | null>(null);
  const [customUf2Name, setCustomUf2Name] = useState<string | null>(null);
  const [customUf2Inspection, setCustomUf2Inspection] = useState<T114Uf2InspectionResult | null>(
    null
  );

  const [isScanningBoards, setIsScanningBoards] = useState(false);
  const [bootloaderDrives, setBootloaderDrives] = useState<DetectedBootloaderDrive[]>([]);
  const [serialAdapters, setSerialAdapters] = useState<DetectedSerialAdapter[]>([]);
  const [detectNote, setDetectNote] = useState<string | null>(null);
  const [mountPathInput, setMountPathInput] = useState('');

  const [flashPhase, setFlashPhase] = useState<'idle' | 'flashing' | 'done' | 'error'>('idle');
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashStatus, setFlashStatus] = useState<string | null>(null);
  const [isDownloadingUf2, setIsDownloadingUf2] = useState(false);

  const [adapterState, setAdapterState] = useState<T114ExternalBleAdapterState>(
    loadSavedAdapterState
  );
  const [isBindingAdapter, setIsBindingAdapter] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSpec = T114_UF2_FIRMWARE_CATALOG[selectedFlavor];

  const builtImage = useMemo(
    () =>
      buildT114Uf2Image(selectedFlavor, {
        channel,
        phy,
        rssiFloorDbm,
        enableL76kGps,
        enableBluezHciBridge,
        enableNusCompanion:
          selectedFlavor === 'naughty-platypus' ? true : enableNusCompanion,
      }),
    [selectedFlavor, channel, phy, rssiFloorDbm, enableL76kGps, enableBluezHciBridge, enableNusCompanion]
  );

  const builtInspection = useMemo(() => inspectUf2Buffer(builtImage.bytes), [builtImage.bytes]);
  const activeInspection = customUf2Inspection ?? builtInspection;
  const activeFilename = customUf2Name ?? builtImage.filename;
  const activeBytes = customUf2Bytes ?? builtImage.bytes;

  const systemdUnitPreview = useMemo(
    () => generatePi5T114BleServiceUnit(adapterState),
    [adapterState]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLATYPI_T114_ADAPTER_STORAGE_KEY,
        JSON.stringify(normalizeT114AdapterState(adapterState))
      );
    } catch {
      // Ignore storage quota errors
    }
    onAdapterBoundChange?.(adapterState);
  }, [adapterState, onAdapterBoundChange]);

  const handleSelectFlavor = (flavor: T114Uf2FlavorId) => {
    setSelectedFlavor(flavor);
    setCustomUf2Bytes(null);
    setCustomUf2Name(null);
    setCustomUf2Inspection(null);
    if (flavor === 'naughty-platypus') {
      setEnableNusCompanion(true);
    }
    if (flavor === 'platypus' || flavor === 'naughty-platypus') {
      onSyncProfileFromFlasher?.(T114_UF2_FIRMWARE_CATALOG[flavor].linkedProfileId);
    }
  };

  const scanHostBoards = async () => {
    setIsScanningBoards(true);
    setDetectNote(null);
    try {
      const res = await fetch('/api/t114-flasher/detect-boards');
      const data = (await res.json()) as {
        ok: boolean;
        bootloaderDrives?: DetectedBootloaderDrive[];
        serialAdapters?: DetectedSerialAdapter[];
        note?: string;
        error?: string;
      };
      if (data.ok) {
        const drives = data.bootloaderDrives || [];
        const serials = data.serialAdapters || [];
        setBootloaderDrives(drives);
        setSerialAdapters(serials);
        setDetectNote(data.note || null);
        if (drives.length > 0 && !mountPathInput) {
          setMountPathInput(drives[0].mountPath);
        }
        if (serials.length > 0) {
          setAdapterState((prev) => ({ ...prev, devicePath: serials[0].devicePath }));
        }
      } else {
        setDetectNote(data.error || 'Could not scan host drives.');
      }
    } catch {
      setDetectNote('Host board scanner unavailable in preview mode. Browser WebFlasher & .UF2 download remain ready.');
    } finally {
      setIsScanningBoards(false);
    }
  };

  useEffect(() => {
    void scanHostBoards();
  }, []);

  /**
   * 1200-baud USB-CDC touch puts nRF52840 / Heltec T114 v2 straight into UF2 bootloader mode (`T114BOOT`).
   */
  const handleTrigger1200BaudBootloader = async () => {
    const nav = navigator as Navigator & {
      serial?: {
        requestPort: (options?: {
          filters?: Array<{ usbVendorId?: number }>;
        }) => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          close: () => Promise<void>;
        }>;
      };
    };

    if (!nav.serial) {
      setFlashStatus(
        'Web Serial 1200-baud touch requires Chrome/Edge on localhost. Double-tap the physical RST button on your Heltec T114 v2 to mount T114BOOT.'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort({
        filters: HELTEC_USB_FILTERS.map((f) => ({ usbVendorId: f.usbVendorId })),
      });
      await port.open({ baudRate: 1200 });
      await new Promise((r) => window.setTimeout(r, 150));
      await port.close();
      setFlashStatus(
        'Sent 1200-baud bootloader reset to Heltec T114 v2. Wait 2 seconds for T114BOOT to mount, then click Flash T114BOOT Drive.'
      );
      onLogMessage?.('Triggered 1200-baud UF2 bootloader reset on Heltec T114 v2.');
      window.setTimeout(() => void scanHostBoards(), 1800);
    } catch {
      setFlashStatus(
        'Serial port picker closed. You can also double-tap the RST button on your Heltec T114 v2 to enter T114BOOT mode.'
      );
    }
  };

  const handleUploadCustomUf2 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const result = inspectUf2Buffer(buf);
      setCustomUf2Bytes(buf);
      setCustomUf2Name(file.name);
      setCustomUf2Inspection(result);
      if (result.valid && result.isNrf52840Compatible) {
        setFlashStatus(
          `Verified custom UF2 "${file.name}" (${result.blockCount} blocks · ${result.familyIdHex} nRF52840). Ready to flash.`
        );
      } else {
        setFlashStatus(
          `Custom UF2 "${file.name}" failed Heltec T114 verification: ${result.errors.join(' ')}`
        );
      }
    } catch {
      setFlashStatus('Failed to read selected .uf2 file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /**
   * Browser-native Direct UF2 WebFlasher using the File System Access API (`showDirectoryPicker`).
   * Verifies `INFO_UF2.TXT` on the user-selected `T114BOOT` volume before streaming `.uf2` blocks.
   */
  const handleBrowserWebFlash = async () => {
    if (!activeInspection.valid || !activeInspection.isNrf52840Compatible) {
      setFlashPhase('error');
      setFlashStatus('Cannot flash invalid or non-nRF52840 UF2 image. Select Platypus or Naughty Platypus firmware.');
      return;
    }

    const win = window as Window & {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<{
        name: string;
        getFileHandle: (
          name: string,
          opts?: { create?: boolean }
        ) => Promise<{
          getFile: () => Promise<File>;
          createWritable: () => Promise<{
            write: (data: Uint8Array) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }>;
    };

    if (!win.showDirectoryPicker) {
      setFlashPhase('error');
      setFlashStatus(
        'Direct T114BOOT folder flashing requires Chrome/Edge outside an embedded iframe. Use "Download Verified .UF2" or "Flash Host Mount" below.'
      );
      return;
    }

    try {
      const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
      // Verify INFO_UF2.TXT exists and matches nRF52840
      let infoParsed: T114InfoUf2Parsed;
      try {
        const infoHandle = await dirHandle.getFileHandle('INFO_UF2.TXT');
        const infoFile = await infoHandle.getFile();
        infoParsed = parseInfoUf2Txt(await infoFile.text());
      } catch {
        setFlashPhase('error');
        setFlashStatus(
          `Selected folder "${dirHandle.name}" does not contain INFO_UF2.TXT. Double-tap RST on your Heltec T114 v2 and pick the T114BOOT drive.`
        );
        return;
      }

      if (!infoParsed.valid || !infoParsed.isCompatibleNrf52840) {
        setFlashPhase('error');
        setFlashStatus(
          `Incompatible UF2 drive (${infoParsed.model}). Heltec T114 v2 requires an nRF52840 bootloader.`
        );
        return;
      }

      setFlashPhase('flashing');
      setFlashProgress(10);
      setFlashStatus(
        `Verified ${dirHandle.name} (${infoParsed.model}). Writing ${activeFilename} (${activeInspection.blockCount} UF2 blocks)...`
      );

      const outHandle = await dirHandle.getFileHandle(activeFilename, { create: true });
      const writable = await outHandle.createWritable();

      const chunkSize = 4096;
      for (let off = 0; off < activeBytes.length; off += chunkSize) {
        const slice = activeBytes.subarray(off, Math.min(activeBytes.length, off + chunkSize));
        await writable.write(slice);
        const pct = Math.min(96, Math.round(((off + slice.length) / activeBytes.length) * 96));
        setFlashProgress(pct);
      }
      await writable.close();

      setFlashProgress(100);
      setFlashPhase('done');
      setFlashStatus(
        `Flashed ${activeFilename} (${formatDownloadSize(activeBytes.length)}) to ${dirHandle.name}. T114 v2 is rebooting into External BLE Adapter mode!`
      );

      if (selectedFlavor === 'platypus' || selectedFlavor === 'naughty-platypus') {
        void handleBindAdapter({
          bound: true,
          activeFlavor: selectedFlavor,
          transport:
            selectedFlavor === 'naughty-platypus' ? 'ble-companion-nus' : 'usb-cdc-fusion',
          lastFlashedAtIso: new Date().toISOString(),
          lastFlashedFilename: activeFilename,
        });
      }
      onLogMessage?.(`WebFlashed ${activeFilename} onto Heltec T114 v2 (${dirHandle.name}).`);
      onEarnGuardedXp?.(
        `t114:uf2-flash:${selectedFlavor}`,
        25,
        'one-time',
        `Flashed Heltec T114 v2 with ${activeSpec.shortLabel} UF2 (+25 XP one-time).`
      );
    } catch {
      setFlashPhase('idle');
      setFlashStatus(
        'T114BOOT folder picker cancelled or unavailable in preview. You can still download the verified .UF2 below or flash a local Pi 5 mount.'
      );
    }
  };

  const handleDownloadVerifiedUf2 = async () => {
    setIsDownloadingUf2(true);
    setFlashStatus(`Generating verified nRF52840 UF2 (${activeFilename})...`);
    try {
      const qs = new URLSearchParams({
        channel: String(channel),
        phy,
        rssiFloor: String(rssiFloorDbm),
        gps: enableL76kGps ? '1' : '0',
        hci: enableBluezHciBridge ? '1' : '0',
        nus:
          selectedFlavor === 'naughty-platypus' || enableNusCompanion ? '1' : '0',
      });
      const res = await downloadFromEndpoint(
        `/api/t114-flasher/firmware/${selectedFlavor}?${qs.toString()}`,
        builtImage.filename
      );
      if (res.ok) {
        setFlashPhase('done');
        setFlashProgress(100);
        setFlashStatus(
          `Ready: ${res.filename} (${formatDownloadSize(res.bytes)} · ${builtImage.blockCount} UF2 blocks · 0xADA52840). Double-tap RST on Heltec T114 v2 and drag this file onto T114BOOT.`
        );
        onLogMessage?.(`Downloaded verified ${res.filename} (${res.bytes} B) for Heltec T114 v2.`);
        onEarnGuardedXp?.(
          `t114:uf2-download:${selectedFlavor}`,
          15,
          'one-time',
          `Prepared ${activeSpec.shortLabel} UF2 firmware for Heltec T114 v2 (+15 XP one-time).`
        );
      } else {
        setFlashPhase('error');
        setFlashStatus(`Error: ${res.error}`);
      }
    } finally {
      setIsDownloadingUf2(false);
    }
  };

  const handleFlashHostMount = async () => {
    if (!mountPathInput.trim()) return;
    setFlashPhase('flashing');
    setFlashProgress(35);
    setFlashStatus(`Verifying INFO_UF2.TXT and flashing ${activeFilename} to ${mountPathInput}...`);
    try {
      let customUf2Base64: string | undefined;
      if (customUf2Bytes) {
        let binStr = '';
        for (let i = 0; i < customUf2Bytes.length; i++) {
          binStr += String.fromCharCode(customUf2Bytes[i]);
        }
        customUf2Base64 = btoa(binStr);
      }
      const res = await fetch('/api/t114-flasher/flash-mount', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mountPath: mountPathInput.trim(),
          flavor: selectedFlavor,
          customUf2Base64,
          options: {
            channel,
            phy,
            rssiFloorDbm,
            enableL76kGps,
            enableBluezHciBridge,
            enableNusCompanion:
              selectedFlavor === 'naughty-platypus' ? true : enableNusCompanion,
          },
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        filename?: string;
        bytesWritten?: number;
        blockCount?: number;
        sha256?: string;
        adapterState?: T114ExternalBleAdapterState;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Flash failed (HTTP ${res.status})`);
      }
      setFlashProgress(100);
      setFlashPhase('done');
      setFlashStatus(
        `Flashed ${data.filename} (${formatDownloadSize(data.bytesWritten ?? 0)}, ${data.blockCount} blocks, SHA-256 ${data.sha256?.slice(0, 12)}…) to ${mountPathInput}.`
      );
      if (data.adapterState) {
        setAdapterState(normalizeT114AdapterState(data.adapterState));
      }
    } catch (err: unknown) {
      setFlashPhase('error');
      setFlashProgress(0);
      setFlashStatus(err instanceof Error ? err.message : 'Host mount flash failed.');
    }
  };

  const handleBindAdapter = async (override?: Partial<T114ExternalBleAdapterState>) => {
    setIsBindingAdapter(true);
    const nextPayload = normalizeT114AdapterState({
      ...adapterState,
      bound: true,
      activeFlavor:
        override?.activeFlavor ??
        (selectedFlavor === 'naughty-platypus' ? 'naughty-platypus' : 'platypus'),
      ...override,
    });
    try {
      const res = await fetch('/api/t114-flasher/bind-adapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextPayload),
      });
      const data = (await res.json()) as {
        ok: boolean;
        adapterState?: T114ExternalBleAdapterState;
      };
      const committed = data.ok && data.adapterState ? normalizeT114AdapterState(data.adapterState) : nextPayload;
      setAdapterState(committed);
      onSyncProfileFromFlasher?.(T114_UF2_FIRMWARE_CATALOG[committed.activeFlavor].linkedProfileId);
      setFlashStatus(
        `PlatyPi OS External BLE Adapter bound: Heltec T114 v2 (${T114_UF2_FIRMWARE_CATALOG[committed.activeFlavor].shortLabel}) on ${committed.devicePath} · Host internal BT (hci0) isolated.`
      );
      onLogMessage?.(
        `Bound Heltec T114 v2 (${committed.activeFlavor}) as PlatyPi OS External BLE Adapter (${committed.transport}).`
      );
    } catch {
      setAdapterState(nextPayload);
      onSyncProfileFromFlasher?.(T114_UF2_FIRMWARE_CATALOG[nextPayload.activeFlavor].linkedProfileId);
    } finally {
      setIsBindingAdapter(false);
    }
  };

  const handleUnbindAdapter = async () => {
    const nextPayload = normalizeT114AdapterState({ ...adapterState, bound: false });
    setAdapterState(nextPayload);
    try {
      await fetch('/api/t114-flasher/bind-adapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextPayload),
      });
    } catch {
      // Keep local unbind state
    }
    setFlashStatus('Unbound Heltec T114 v2 external BLE adapter from PlatyPi OS.');
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  return (
    <section
      id="t114-uf2-webflasher"
      aria-label="Platypus and Naughty Platypus Heltec T114 UF2 Bootloader and WebFlasher"
      data-testid="t114-uf2-webflasher"
      className="bg-[#0B1017] border border-[#1E2631] rounded-xl p-4 sm:p-5 space-y-5"
    >
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-[#1E293B] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-[#5EEAD4]">
            <span>Heltec Mesh Node T114 v2 (nRF52840)</span>
            <span aria-hidden="true">·</span>
            <span>UF2 Family 0xADA52840</span>
            <span aria-hidden="true">·</span>
            <span>T114BOOT WebFlasher</span>
          </div>
          <h3 className="text-base md:text-lg font-display font-bold text-[#F8FAFC]">
            Platypus &amp; Naughty Platypus UF2 Bootloader / WebFlasher
          </h3>
          <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
            Flash any Heltec T114 v2 board directly with <strong className="text-white">Platypus</strong> or{' '}
            <strong className="text-white">Naughty Platypus</strong> UF2 firmware, then bind it as an
            isolated <strong className="text-[#5EEAD4]">External BLE 5.0 Adapter</strong> for PlatyPi OS
            (Raspberry Pi 5, Linux, Windows, or Android OTG).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="t114-trigger-bootloader-btn"
            onClick={() => void handleTrigger1200BaudBootloader()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Enter UF2 Mode (1200-baud)</span>
          </button>
          <button
            type="button"
            data-testid="t114-scan-drives-btn"
            disabled={isScanningBoards}
            onClick={() => void scanHostBoards()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#5EEAD4] ${isScanningBoards ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Scan T114BOOT</span>
          </button>
        </div>
      </div>

      {/* Step 1: Firmware Flavor Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#F8FAFC]">
            Step 1 · Select Heltec T114 v2 Firmware or UF2 Bootloader
          </span>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".uf2"
              data-testid="t114-custom-uf2-input"
              onChange={(e) => void handleUploadCustomUf2(e)}
              className="sr-only"
              id="t114-custom-uf2-file"
            />
            <label
              htmlFor="t114-custom-uf2-file"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-[11px] font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
              <span>{customUf2Name ? `Loaded: ${customUf2Name}` : 'Verify Custom .UF2'}</span>
            </label>
            {customUf2Name && (
              <button
                type="button"
                onClick={() => {
                  setCustomUf2Bytes(null);
                  setCustomUf2Name(null);
                  setCustomUf2Inspection(null);
                }}
                className="text-[11px] font-mono text-slate-400 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FLAVOR_ORDER.map((flavorId) => {
            const spec = T114_UF2_FIRMWARE_CATALOG[flavorId];
            const active = !customUf2Name && selectedFlavor === flavorId;
            return (
              <button
                key={flavorId}
                type="button"
                data-testid={`t114-uf2-flavor-${flavorId}`}
                onClick={() => handleSelectFlavor(flavorId)}
                className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                  active
                    ? 'bg-[#0F1B1D] border-[#14B8A6] ring-1 ring-[#14B8A6]/40'
                    : 'bg-[#090D12] border-[#1E293B] hover:border-[#334155]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-[#5EEAD4] truncate">{spec.roleLabel}</span>
                    <span className="text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      v{spec.version}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#F8FAFC]">{spec.shortLabel}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{spec.summary}</p>
                </div>
                <div className="pt-2 border-t border-[#1E293B] font-mono text-[11px] text-slate-400 truncate">
                  {spec.filename}
                </div>
              </button>
            );
          })}
        </div>

        {/* Firmware Bake Flags & Live UF2 Binary Header Inspection */}
        <div className="bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableL76kGps}
                  onChange={(e) => setEnableL76kGps(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
                />
                <span>L76K GNSS Pass-Through</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableBluezHciBridge}
                  onChange={(e) => setEnableBluezHciBridge(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
                />
                <span>BlueZ hci1 UART Bridge</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedFlavor === 'naughty-platypus' ? true : enableNusCompanion}
                  disabled={selectedFlavor === 'naughty-platypus'}
                  onChange={(e) => setEnableNusCompanion(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6] disabled:opacity-60"
                />
                <span>BLE Companion (NUS GATT)</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300 tabular-nums">
              {!externalChannel && (
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400">CH:</span>
                  <select
                    aria-label="Bake BLE advertising channel"
                    value={String(bakeChannel)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBakeChannel(v === '37' ? 37 : v === '38' ? 38 : v === '39' ? 39 : 'all');
                    }}
                    className="px-2 py-0.5 rounded bg-[#0B0F14] border border-[#24303D] text-[#5EEAD4] focus:outline-none"
                  >
                    <option value="all">37/38/39</option>
                    <option value="37">37</option>
                    <option value="38">38</option>
                    <option value="39">39</option>
                  </select>
                </label>
              )}
              {!externalPhy && (
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400">PHY:</span>
                  <select
                    aria-label="Bake Bluetooth PHY"
                    value={bakePhy}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBakePhy(v === '2M' ? '2M' : v === 'Coded-LR' ? 'Coded-LR' : '1M');
                    }}
                    className="px-2 py-0.5 rounded bg-[#0B0F14] border border-[#24303D] text-[#5EEAD4] focus:outline-none"
                  >
                    <option value="1M">1M</option>
                    <option value="2M">2M</option>
                    <option value="Coded-LR">Coded-LR</option>
                  </select>
                </label>
              )}
              <span className="text-slate-400">
                {channel === 'all' ? 'CH37/38/39' : `CH${channel}`} · {phy} · {rssiFloorDbm} dBm
              </span>
            </div>
          </div>

          {/* Authentic UF2 Header Readout */}
          <div
            data-testid="t114-uf2-header-inspection"
            className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2.5 border-t border-[#1E293B] text-[11px] font-mono tabular-nums"
          >
            <div>
              <div className="text-slate-400">UF2 Integrity</div>
              <div
                className={`mt-0.5 font-semibold inline-flex items-center gap-1 ${
                  activeInspection.valid && activeInspection.isNrf52840Compatible
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {activeInspection.valid && activeInspection.isNrf52840Compatible ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Valid nRF52840</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Rejected</span>
                  </>
                )}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Family ID</div>
              <div className="text-[#5EEAD4] mt-0.5">{activeInspection.familyIdHex}</div>
            </div>
            <div>
              <div className="text-slate-400">Flash Base</div>
              <div className="text-slate-200 mt-0.5">{activeInspection.startAddressHex}</div>
            </div>
            <div>
              <div className="text-slate-400">UF2 Blocks</div>
              <div className="text-slate-200 mt-0.5">
                {activeInspection.blockCount} × 512 B ({formatDownloadSize(activeInspection.totalBytes)})
              </div>
            </div>
            <div className="col-span-2 lg:col-span-1">
              <div className="text-slate-400">Detected Firmware</div>
              <div className="text-slate-200 mt-0.5 truncate">
                {activeInspection.detectedFlavor || 'Unknown'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Step 2: Flash Controls (Browser Direct Flash + Verified Download + Pi 5 Host Mount) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 md:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F8FAFC] truncate">
              Step 2 · Flash to Heltec T114 v2
            </span>
            <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
              Double-tap RST → T114BOOT
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="t114-browser-flash-btn"
              disabled={flashPhase === 'flashing' || !activeInspection.valid}
              onClick={() => void handleBrowserWebFlash()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
            >
              {flashPhase === 'flashing' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderOpen className="w-4 h-4" />
              )}
              <span>
                {flashPhase === 'flashing'
                  ? `Flashing ${flashProgress}%...`
                  : 'Select T114BOOT Drive & Flash'}
              </span>
            </button>

            <button
              type="button"
              data-testid="t114-download-uf2-btn"
              disabled={isDownloadingUf2}
              onClick={() => void handleDownloadVerifiedUf2()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {isDownloadingUf2 ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
              )}
              <span>Download Verified .UF2</span>
            </button>
          </div>

          {flashPhase === 'flashing' && (
            <div className="w-full h-2 rounded-full bg-[#1E293B] overflow-hidden">
              <div
                className="h-full bg-[#14B8A6] transition-all duration-150"
                style={{ width: `${flashProgress}%` }}
              />
            </div>
          )}

          {flashStatus && (
            <div
              role="status"
              data-testid="t114-flash-status"
              className={`p-2.5 rounded-lg border text-xs font-mono ${
                flashPhase === 'error'
                  ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                  : 'bg-[#0B0F14] border-[#1E293B] text-[#5EEAD4]'
              }`}
            >
              {flashStatus}
            </div>
          )}
        </div>

        {/* Direct Pi 5 OS / Local Host Bootloader Mount Writer */}
        <div className="lg:col-span-5 bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 md:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F8FAFC]">
              Pi 5 / Local Host Mount Flasher
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              INFO_UF2.TXT verified
            </span>
          </div>

          {bootloaderDrives.length > 0 ? (
            <div className="space-y-1.5">
              {bootloaderDrives.map((drive) => (
                <button
                  key={drive.mountPath}
                  type="button"
                  onClick={() => setMountPathInput(drive.mountPath)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md border text-xs font-mono flex items-center justify-between gap-2 ${
                    mountPathInput === drive.mountPath
                      ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                      : 'bg-[#0B0F14] border-[#1E293B] text-slate-300'
                  }`}
                >
                  <span className="truncate">{drive.mountPath}</span>
                  <span className="text-[11px] text-[#5EEAD4] shrink-0">
                    {drive.info.isCompatibleNrf52840 ? 'nRF52840 OK' : 'Check MCU'}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {detectNote ||
                'Plug T114 v2 into Pi 5 USB and double-tap RST, or enter a mounted T114BOOT path below.'}
            </p>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="t114-host-mount-input" className="sr-only">
              T114BOOT mount path
            </label>
            <input
              id="t114-host-mount-input"
              data-testid="t114-host-mount-input"
              type="text"
              value={mountPathInput}
              onChange={(e) => setMountPathInput(e.target.value)}
              placeholder="/media/platypi/T114BOOT"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] focus:border-[#14B8A6] text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              data-testid="t114-flash-host-mount-btn"
              disabled={!mountPathInput.trim() || flashPhase === 'flashing'}
              onClick={() => void handleFlashHostMount()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#14B8A6] text-[#5EEAD4] hover:text-[#042F2E] text-xs font-semibold disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>Flash Mount</span>
            </button>
          </div>
        </div>
      </div>

      {/* Step 3: Bind Flashed Heltec T114 as PlatyPi OS External BLE Adapter */}
      <div
        data-testid="t114-os-adapter-binder"
        className="bg-[#090D12] border border-[#1E293B] rounded-lg p-3.5 md:p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bluetooth className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#F8FAFC]">
              Step 3 · Utilize Flashed Heltec T114 v2 as PlatyPi OS External BLE Adapter
            </span>
          </div>
          <span
            data-testid="t114-adapter-bind-status"
            className={`text-xs font-mono ${
              adapterState.bound ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {adapterState.bound
              ? `ACTIVE · ${T114_UF2_FIRMWARE_CATALOG[adapterState.activeFlavor].shortLabel} (${adapterState.transport})`
              : 'Not yet bound to PlatyPi OS'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label
              htmlFor="t114-bind-flavor"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              Flashed Firmware
            </label>
            <select
              id="t114-bind-flavor"
              data-testid="t114-bind-flavor-select"
              value={adapterState.activeFlavor}
              onChange={(e) =>
                setAdapterState((prev) => ({
                  ...prev,
                  activeFlavor:
                    e.target.value === 'naughty-platypus' ? 'naughty-platypus' : 'platypus',
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            >
              <option value="platypus">Platypus FW</option>
              <option value="naughty-platypus">Naughty Platypus FW</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="t114-bind-transport"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              OS External BLE Transport
            </label>
            <select
              id="t114-bind-transport"
              data-testid="t114-bind-transport-select"
              value={adapterState.transport}
              onChange={(e) =>
                setAdapterState((prev) => ({
                  ...prev,
                  transport: e.target.value as T114BleTransportMode,
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            >
              <option value="usb-cdc-fusion">USB-C CDC → Sensor Fusion (/dev/platypi-t114)</option>
              <option value="bluez-hci1">BlueZ Isolated Controller (hci1 via btattach)</option>
              <option value="ble-companion-nus">Wireless BLE Companion (Nordic UART NUS)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="t114-bind-device"
              className="block text-[11px] font-mono text-slate-400 mb-1"
            >
              Device Node
            </label>
            <input
              id="t114-bind-device"
              type="text"
              value={adapterState.devicePath}
              onChange={(e) =>
                setAdapterState((prev) => ({ ...prev, devicePath: e.target.value }))
              }
              placeholder="/dev/platypi-t114"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#24303D] text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="button"
              data-testid="t114-bind-adapter-btn"
              disabled={isBindingAdapter}
              onClick={() => void handleBindAdapter()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>{adapterState.bound ? 'Update OS Binding' : 'Bind External BLE'}</span>
            </button>
            {adapterState.bound && (
              <button
                type="button"
                data-testid="t114-unbind-adapter-btn"
                onClick={() => void handleUnbindAdapter()}
                className="px-2.5 py-1.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-amber-400/60 text-xs text-slate-300"
              >
                Unbind
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E293B] text-[11px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Host internal Bluetooth (hci0) stays isolated · Pi 5 CLI:{' '}
            <code className="text-[#5EEAD4]">
              platypi-t114-flash {adapterState.activeFlavor}
            </code>
          </span>
          <div className="flex items-center gap-3">
            {serialAdapters.length > 0 && (
              <span className="text-emerald-400">
                Detected: {serialAdapters.map((s) => s.devicePath).join(', ')}
              </span>
            )}
            <button
              type="button"
              data-testid="t114-copy-systemd-btn"
              onClick={() => copyText('t114-systemd', systemdUnitPreview)}
              className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white"
            >
              {copiedId === 't114-systemd' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>
                {copiedId === 't114-systemd' ? 'Copied systemd unit' : 'Copy Pi 5 systemd unit'}
              </span>
            </button>
            {onOpenBleAudioTab && (
              <button
                type="button"
                data-testid="t114-open-ble-stream-btn"
                onClick={onOpenBleAudioTab}
                className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white"
              >
                <Bluetooth className="w-3 h-3" />
                <span>Open Audio &amp; BLE Stream</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
