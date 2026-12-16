import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Usb,
} from 'lucide-react';
import {
  type AndroidUsbFlashProgress,
  type AndroidUsbFlashReceipt,
  type AndroidUsbMassStorageDevice,
  type AndroidUsbModuleInfo,
  buildBrowserOfflinePi5BootImg,
  detectAndroidUsbBridge,
  flashRawImageViaAndroidUsb,
  listAndroidUsbDevices,
  readPossiblyGzippedImageBlob,
  requestAndroidUsbDevicePermission,
} from '../utils/androidUsbFlasher';
import { formatDownloadSize } from '../utils/browserDownload';
import type { Pi5OsBuildConfig } from '../utils/pi5ImageBuilderLogic';
import type { Pi5OneShotConfig } from '../utils/pi5OneShotInstaller';

export interface AndroidUsbFlasherCardProps {
  config: Pi5OsBuildConfig;
  oneShotConfig: Pi5OneShotConfig;
  isDownloadingApk: boolean;
  onDownloadAndroidApk: () => void;
}

type ImageSourceMode = 'offline-builtin' | 'local-file' | 'server-direct';

export const AndroidUsbFlasherCard: React.FC<AndroidUsbFlasherCardProps> = ({
  config,
  oneShotConfig,
  isDownloadingApk,
  onDownloadAndroidApk,
}) => {
  const [moduleInfo, setModuleInfo] = useState<AndroidUsbModuleInfo>(() =>
    detectAndroidUsbBridge()
  );
  const [devices, setDevices] = useState<AndroidUsbMassStorageDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isRequestingPerm, setIsRequestingPerm] = useState(false);

  const [sourceMode, setSourceMode] = useState<ImageSourceMode>('offline-builtin');
  const [localFile, setLocalFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isFlashing, setIsFlashing] = useState(false);
  const [flashProgress, setFlashProgress] = useState<AndroidUsbFlashProgress | null>(null);
  const [flashReceipt, setFlashReceipt] = useState<AndroidUsbFlashReceipt | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshDevices = () => {
    setIsScanning(true);
    setErrorMsg(null);
    try {
      const info = detectAndroidUsbBridge();
      setModuleInfo(info);
      if (!info.available) {
        setDevices([]);
        return;
      }
      const list = listAndroidUsbDevices();
      if (!list.ok) {
        setErrorMsg(list.error || 'Unable to query Android UsbManager devices.');
        setDevices([]);
      } else {
        setDevices(list.devices);
        const preferred =
          list.devices.find((d) => d.massStorage) ?? list.devices[0] ?? null;
        if (preferred) {
          setSelectedDeviceId(preferred.deviceId);
        } else {
          setSelectedDeviceId(null);
        }
      }
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    refreshDevices();
  }, []);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.deviceId === selectedDeviceId) ?? null,
    [devices, selectedDeviceId]
  );

  const handleRequestPermission = async () => {
    if (!selectedDevice) return;
    setIsRequestingPerm(true);
    setErrorMsg(null);
    try {
      const res = await requestAndroidUsbDevicePermission(selectedDevice.deviceId);
      if (!res.granted) {
        setErrorMsg(res.error || 'Android USB permission was not granted.');
      }
      refreshDevices();
    } finally {
      setIsRequestingPerm(false);
    }
  };

  const handleFlash = async () => {
    if (!moduleInfo.available) {
      setErrorMsg(
        'Open this screen inside PlatyPi.apk on your Android phone with a USB-C OTG card reader attached.'
      );
      return;
    }
    if (!selectedDevice) {
      setErrorMsg('Plug in a USB-C OTG microSD / NVMe reader and tap Scan OTG USB.');
      return;
    }
    if (!selectedDevice.massStorage) {
      setErrorMsg('Selected USB device does not expose a Bulk-Only Mass Storage interface.');
      return;
    }
    if (!selectedDevice.hasPermission) {
      setErrorMsg('Tap Grant USB Permission first so Android allows raw block writes.');
      return;
    }
    if (sourceMode === 'local-file' && !localFile) {
      setErrorMsg('Choose a .img or .img.gz image file from Android storage first.');
      return;
    }

    setIsFlashing(true);
    setErrorMsg(null);
    setFlashReceipt(null);
    setFlashProgress({
      phase: 'probing',
      writtenBytes: 0,
      totalBytes: 1,
      percent: 0,
      speedMBps: 0,
      detail: 'Preparing PlatyPiOS .img payload...',
    });

    try {
      let imageBytes: Uint8Array;
      if (sourceMode === 'local-file' && localFile) {
        imageBytes = await readPossiblyGzippedImageBlob(localFile);
      } else if (sourceMode === 'server-direct') {
        const res = await fetch('/api/pi5-os/build-direct-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ config }),
        });
        if (!res.ok) {
          throw new Error(`Could not fetch PlatyPiOS image from server (HTTP ${res.status}).`);
        }
        const blob = await res.blob();
        imageBytes = await readPossiblyGzippedImageBlob(blob);
      } else {
        const built = buildBrowserOfflinePi5BootImg({ config, oneShotConfig });
        imageBytes = built.imageBytes;
      }

      const receipt = await flashRawImageViaAndroidUsb({
        deviceId: selectedDevice.deviceId,
        deviceLabel:
          selectedDevice.productName ||
          selectedDevice.deviceName ||
          `USB ${selectedDevice.vendorId.toString(16)}:${selectedDevice.productId.toString(16)}`,
        imageBytes,
        onProgress: (p) => setFlashProgress(p),
      });
      setFlashReceipt(receipt);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Android USB-C OTG flash failed.');
    } finally {
      setIsFlashing(false);
    }
  };

  return (
    <section
      data-testid="android-usb-flasher-card"
      className="bg-[#11161D] border border-[#1E293B] rounded-xl p-5 md:p-6 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-mono text-[#5EEAD4]">
            Built Into PlatyPi.apk · Android UsbManager Mass-Storage (SCSI BBB)
          </div>
          <h4 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
            <Usb className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span>Flash Fresh Pi 5 microSD / NVMe Directly From Android APK</span>
          </h4>
          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
            <code className="font-mono text-slate-200">PlatyPi.apk</code> embeds a native{' '}
            <code className="font-mono text-slate-200">UsbManager</code> Mass-Storage SCSI module (
            <code className="font-mono text-[#5EEAD4]">window.PlatyPiUsb</code>) with{' '}
            <code className="font-mono text-slate-200">android.hardware.usb.host</code>—connect a
            USB-C OTG microSD/NVMe reader to flash <code className="font-mono text-slate-200">platypiOS.img</code>{' '}
            straight onto a fresh Raspberry Pi 5 card with no PC or root required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            data-testid="android-usb-bridge-status"
            className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono ${
              moduleInfo.available
                ? 'bg-[#0B2A27] border-[#14B8A6]/50 text-[#5EEAD4]'
                : 'bg-[#0B0F14] border-[#334155] text-slate-300'
            }`}
          >
            {moduleInfo.available
              ? `PlatyPiUsb Active · Android API ${moduleInfo.sdkInt}`
              : 'APK Native Bridge Ready on Android'}
          </span>
          <button
            type="button"
            data-testid="android-usb-scan-btn"
            disabled={isScanning}
            onClick={refreshDevices}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5EEAD4] ${isScanning ? 'animate-spin' : ''}`} />
            <span>Scan OTG USB</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Target USB-C OTG Mass Storage Device */}
        <div className="lg:col-span-6 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>1. Target USB-C OTG Reader</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">Class 0x08 · Protocol 0x50</span>
            </div>

            {moduleInfo.available ? (
              devices.length > 0 ? (
                <div className="space-y-2">
                  {devices.map((dev) => {
                    const isSelected = dev.deviceId === selectedDeviceId;
                    return (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => setSelectedDeviceId(dev.deviceId)}
                        className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                            : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">
                            {dev.productName || dev.manufacturerName || dev.deviceName}
                          </span>
                          <span className="font-mono text-[11px] text-[#5EEAD4] shrink-0">
                            VID {dev.vendorId.toString(16).padStart(4, '0')}:
                            {dev.productId.toString(16).padStart(4, '0')}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-1 flex flex-wrap gap-x-3">
                          <span>{dev.massStorage ? 'Mass Storage BBB' : 'Non-Storage USB'}</span>
                          <span>{dev.hasPermission ? 'Permission Granted' : 'Needs Permission'}</span>
                          {typeof dev.maxPacketSize === 'number' && dev.maxPacketSize > 0 && (
                            <span>MaxPkt {dev.maxPacketSize}B</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#090D12] border border-[#1E293B] text-xs text-slate-400 leading-relaxed">
                  No USB-C OTG mass-storage reader detected yet. Plug your microSD or NVMe USB-C
                  reader into the phone, then tap <strong className="text-slate-200">Scan OTG USB</strong>.
                </div>
              )
            ) : (
              <div className="p-3 rounded-lg bg-[#090D12] border border-[#1E293B] space-y-2.5 text-xs text-slate-300">
                <div className="flex items-start gap-2">
                  <Smartphone className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    You are currently in a standard web browser. Install{' '}
                    <code className="font-mono text-slate-200">PlatyPi.apk</code> on Android to
                    unlock direct native <code className="font-mono text-[#5EEAD4]">UsbManager</code>{' '}
                    block flashing over USB-C OTG.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="android-usb-download-apk-btn"
                  disabled={isDownloadingApk}
                  onClick={onDownloadAndroidApk}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {isDownloadingApk ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isDownloadingApk
                      ? 'Packaging PlatyPi.apk...'
                      : 'Download PlatyPi.apk (with USB OTG Flasher)'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {moduleInfo.available && selectedDevice && !selectedDevice.hasPermission && (
            <button
              type="button"
              data-testid="android-usb-grant-perm-btn"
              disabled={isRequestingPerm}
              onClick={() => void handleRequestPermission()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#14B8A6]/60 bg-[#0B2A27] text-xs font-bold text-[#5EEAD4] hover:bg-[#14B8A6] hover:text-[#042F2E] transition-colors"
            >
              {isRequestingPerm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>
                {isRequestingPerm ? 'Waiting for Android USB Prompt...' : 'Grant Android USB Permission'}
              </span>
            </button>
          )}
        </div>

        {/* Right: Image Source + Flash Trigger */}
        <div className="lg:col-span-6 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-[#F8FAFC]">
              2. Select Pi 5 <code className="font-mono text-[#5EEAD4]">platypiOS.img</code> Source &amp; Flash
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                data-testid="android-usb-src-offline"
                onClick={() => setSourceMode('offline-builtin')}
                className={`p-2 rounded-lg border text-left transition-colors ${
                  sourceMode === 'offline-builtin'
                    ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                    : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                }`}
              >
                <div className="font-semibold">Built-In Offline</div>
                <div className="text-[11px] text-slate-400">~39 MB Boot .img</div>
              </button>

              <button
                type="button"
                data-testid="android-usb-src-file"
                onClick={() => setSourceMode('local-file')}
                className={`p-2 rounded-lg border text-left transition-colors ${
                  sourceMode === 'local-file'
                    ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                    : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                }`}
              >
                <div className="font-semibold">Local .img / .gz</div>
                <div className="text-[11px] text-slate-400">Phone Downloads</div>
              </button>

              <button
                type="button"
                data-testid="android-usb-src-server"
                onClick={() => setSourceMode('server-direct')}
                className={`p-2 rounded-lg border text-left transition-colors ${
                  sourceMode === 'server-direct'
                    ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                    : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                }`}
              >
                <div className="font-semibold">Server Direct .gz</div>
                <div className="text-[11px] text-slate-400">69 MB Full .img</div>
              </button>
            </div>

            {sourceMode === 'local-file' && (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B]">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".img,.img.gz,.gz"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setLocalFile(picked);
                  }}
                />
                <span className="text-xs font-mono text-slate-300 truncate">
                  {localFile
                    ? `${localFile.name} (${formatDownloadSize(localFile.size)})`
                    : 'No .img or .img.gz file selected'}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0"
                >
                  <FileUp className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Choose Image</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="android-usb-flash-btn"
            disabled={isFlashing || !moduleInfo.available}
            onClick={() => void handleFlash()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:bg-[#111923] disabled:text-slate-400 disabled:border disabled:border-[#1E293B] disabled:cursor-not-allowed transition-colors"
          >
            {isFlashing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Usb className="w-4 h-4" />
            )}
            <span>
              {isFlashing
                ? `Flashing Pi 5 Card (${flashProgress?.percent ?? 0}%)...`
                : 'Flash platypiOS.img via Android UsbManager'}
            </span>
          </button>
        </div>
      </div>

      {flashProgress && (
        <div className="p-3 rounded-lg bg-[#090D12] border border-[#1E293B] space-y-1.5 text-xs">
          <div className="flex items-center justify-between font-mono text-[#5EEAD4]">
            <span>{flashProgress.detail}</span>
            <span className="tabular-nums">
              {flashProgress.percent}%{flashProgress.speedMBps > 0 ? ` · ${flashProgress.speedMBps} MB/s` : ''}
            </span>
          </div>
          <progress
            value={flashProgress.percent}
            max={100}
            aria-label="Android USB-C OTG flash progress"
            className="w-full h-2 rounded overflow-hidden accent-[#14B8A6] bg-[#11161D]"
          />
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          data-testid="android-usb-error"
          className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {flashReceipt && (
        <div
          data-testid="android-usb-receipt"
          className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            Flashed <span className="font-mono">{formatDownloadSize(flashReceipt.bytesWritten)}</span>{' '}
            ({flashReceipt.sectorsWritten.toLocaleString()} sectors) to{' '}
            <strong>{flashReceipt.deviceLabel}</strong> in{' '}
            {(flashReceipt.elapsedMs / 1000).toFixed(1)}s · MBR Signature{' '}
            <code className="font-mono text-emerald-300">0x{flashReceipt.diskSignatureHex}</code>{' '}
            verified. Insert into your Pi 5 and power on.
          </div>
        </div>
      )}
    </section>
  );
};
