import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Radio,
  RefreshCw,
  ShieldAlert,
  Usb,
  Wifi,
} from 'lucide-react';
import {
  detectOtgCapabilities,
  requestNativeOtgPermission,
  requestWebUsbOtgDevice,
  scanAllAndroidOtgAdapters,
  SUPPORTED_OTG_FAMILIES,
  type AttachedOtgAdapter,
  type OtgTransportCapabilities,
} from '../utils/androidOtgBridge';

export interface AndroidOtgHardwarePanelProps {
  onSelectMatchedDriver?: (driverId: string) => void;
}

export const AndroidOtgHardwarePanel: React.FC<AndroidOtgHardwarePanelProps> = ({
  onSelectMatchedDriver,
}) => {
  const [capabilities, setCapabilities] = useState<OtgTransportCapabilities>(() =>
    detectOtgCapabilities()
  );
  const [devices, setDevices] = useState<AttachedOtgAdapter[]>([]);
  const [scanning, setScanning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Scan attached USB-C OTG adapters (Wi-Fi, SDR, BLE/Ubertooth, LoRa/Biscuit, GPS, or card readers).'
  );
  const [requestingId, setRequestingId] = useState<number | null>(null);

  const runOtgScan = useCallback(async () => {
    setScanning(true);
    try {
      const res = await scanAllAndroidOtgAdapters();
      setCapabilities(res.capabilities);
      setDevices(res.devices);
      setStatusMessage(res.note);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void runOtgScan();
  }, [runOtgScan]);

  const handlePairWebUsb = async () => {
    const paired = await requestWebUsbOtgDevice();
    if (paired.ok && paired.adapter) {
      setDevices((prev) => {
        const filtered = prev.filter((d) => d.vidPid !== paired.adapter!.vidPid);
        return [paired.adapter!, ...filtered];
      });
      setStatusMessage(`Paired ${paired.adapter.productName} (${paired.adapter.vidPid}) via WebUSB.`);
    } else if (paired.error) {
      setStatusMessage(paired.error);
    }
  };

  const handleRequestPermission = async (deviceId: number) => {
    setRequestingId(deviceId);
    try {
      const res = await requestNativeOtgPermission(deviceId);
      if (res.granted) {
        setStatusMessage('Android USB OTG permission granted. Re-scanning attached hardware...');
        await runOtgScan();
      } else {
        setStatusMessage(res.error || 'Android USB permission was not granted.');
      }
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <section
      aria-label="Android Standalone Online and USB OTG Hardware"
      data-testid="android-otg-hardware-panel"
      className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
            <span className="text-cyan-300 font-semibold">
              Android Standalone + USB OTG Hardware
            </span>
            <span className={capabilities.navigatorOnline ? 'text-emerald-400' : 'text-amber-300'}>
              {capabilities.navigatorOnline ? 'Online (Phone Wi-Fi / Cell Ready)' : 'Offline (Local Cache)'}
            </span>
            <span className="text-slate-400">
              {capabilities.nativeApkBridge
                ? 'Transport: Native PlatyPiUsb OTG'
                : capabilities.webUsb
                  ? 'Transport: WebUSB'
                  : 'Transport: Browser Guide Mode'}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
            USB-C OTG Adapter Detection (Wi-Fi, SDR, BLE &amp; Serial)
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] max-w-3xl">
            Run PlatyPi standalone on Android over Wi-Fi or cellular with zero computer OS install. Plug in external adapters via USB-C OTG to detect chipsets, grant Android USB permissions, and match drivers automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="otg-scan-btn"
            disabled={scanning}
            onClick={() => void runOtgScan()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            {scanning ? 'Scanning OTG...' : 'Scan USB OTG'}
          </button>
          <button
            type="button"
            data-testid="otg-pair-webusb-btn"
            onClick={() => void handlePairWebUsb()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635] transition-colors whitespace-nowrap shrink-0"
          >
            <Usb className="w-3.5 h-3.5" aria-hidden="true" />
            Pair USB Adapter
          </button>
        </div>
      </div>

      <p className="text-xs font-mono text-slate-300 border-t border-[#18202B] pt-3">
        {statusMessage}
      </p>

      {devices.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="otg-device-list">
          {devices.map((dev) => (
            <div
              key={dev.id}
              className="rounded-lg border border-[#24303D] bg-[#070B10] p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {dev.productName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {dev.manufacturerName} · VID:PID <span className="text-cyan-300">{dev.vidPid}</span> · {dev.transport}
                  </div>
                </div>
                {dev.hasPermission ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Ready
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-amber-300 shrink-0">
                    Needs permission
                  </span>
                )}
              </div>

              <div className="text-xs font-medium text-slate-200">{dev.supportLabel}</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{dev.androidNote}</p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!dev.hasPermission && dev.deviceId !== null && (
                  <button
                    type="button"
                    disabled={requestingId === dev.deviceId}
                    onClick={() => void handleRequestPermission(dev.deviceId!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Usb className="w-3.5 h-3.5" aria-hidden="true" />
                    {requestingId === dev.deviceId ? 'Requesting...' : 'Grant USB Permission'}
                  </button>
                )}
                {dev.matchedDriver && onSelectMatchedDriver && (
                  <button
                    type="button"
                    onClick={() => onSelectMatchedDriver(dev.matchedDriver!.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-cyan-500/40 bg-cyan-950/30 text-cyan-200 hover:bg-cyan-900/40 whitespace-nowrap shrink-0"
                  >
                    <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                    Open Driver ({dev.matchedDriver.chipset})
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Honest Android USB Wi-Fi Capability Note */}
      <div className="rounded-lg border border-[#2B261C] bg-[#13100A] p-3 flex items-start gap-2.5 text-xs text-amber-100/90 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong className="text-amber-300">Wi-Fi Adapter Note on Stock Android:</strong>{' '}
          Unrooted Android kernels allow PlatyPi.apk to detect USB OTG Wi-Fi adapters and grant USB Host permissions, and allow direct rootless access to SDRs (RTL-SDR/HackRF), Ubertooth/BLE, Biscuit/Heltec T114, GPS, and card readers. Full 802.11 raw monitor mode &amp; injection requires a kernel driver via Termux/NetHunter/chroot, the Kali/Parrot Linux USB overlay, or a Raspberry Pi 5.
        </div>
      </div>

      {/* Supported OTG Hardware Families */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {SUPPORTED_OTG_FAMILIES.map((family) => {
          const Icon =
            family.id === 'wifi-adapters'
              ? Wifi
              : family.id === 'sdr-rf' || family.id === 'ble-ubertooth'
                ? Radio
                : family.id === 'mass-storage'
                  ? Usb
                  : Cpu;
          return (
            <div
              key={family.id}
              className="rounded-lg border border-[#1E2631] bg-[#070B10] p-3 space-y-1"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F1F5F9]">
                <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>{family.label}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                IDs: {family.vendorIdsHex.join(', ')}
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">{family.examples}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
