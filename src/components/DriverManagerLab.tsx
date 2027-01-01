import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Search,
  Terminal,
  Usb,
  Wrench,
} from 'lucide-react';
import {
  ADAPTER_CATEGORIES,
  buildDriverInstallScript,
  EXTERNAL_ADAPTER_DRIVERS,
  isValidSafeHttpsUrl,
  lookupExternalAdapterDrivers,
  TARGET_OS_OPTIONS,
  type AdapterCategory,
  type DriverInstallResult,
  type ExternalAdapterDriver,
  type HostHardwareProbeReport,
  type MatchedAdapterDiagnosis,
  type TargetOsId,
} from '../utils/driverManagerEngine';
import { downloadTextFile } from '../utils/browserDownload';
import { T114Uf2WebFlasherPanel } from './T114Uf2WebFlasherPanel';
import { AndroidOtgHardwarePanel } from './AndroidOtgHardwarePanel';
import { WifiInterfaceModeTogglePanel } from './WifiInterfaceModeTogglePanel';

export interface DriverManagerLabProps {
  onOpenBleAudioTab?: () => void;
  onEarnGuardedXp?: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

const INSTALLED_DRIVERS_STORAGE_KEY = 'platypi_installed_adapter_drivers_v1';

interface SavedRigDriver {
  driverId: string;
  targetOs: TargetOsId;
  recordedAt: string;
}

function loadSavedRigDrivers(): SavedRigDriver[] {
  try {
    const raw = window.localStorage.getItem(INSTALLED_DRIVERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.driverId === 'string' &&
        typeof item.targetOs === 'string' &&
        typeof item.recordedAt === 'string'
    );
  } catch {
    return [];
  }
}

function detectBrowserDefaultOs(): TargetOsId {
  if (typeof navigator === 'undefined') return 'kali-debian';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('windows')) return 'windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macos';
  return 'kali-debian';
}

interface WebUsbDeviceLite {
  vendorId: number;
  productId: number;
  manufacturerName?: string;
  productName?: string;
}

export const DriverManagerLab: React.FC<DriverManagerLabProps> = ({
  onOpenBleAudioTab,
  onEarnGuardedXp,
}) => {
  const [targetOs, setTargetOs] = useState<TargetOsId>(() => detectBrowserDefaultOs());
  const [category, setCategory] = useState<AdapterCategory | 'all'>('all');
  const [windowsOnlyFilter, setWindowsOnlyFilter] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDriverId, setSelectedDriverId] = useState<string>(EXTERNAL_ADAPTER_DRIVERS[0].id);

  const [probeReport, setProbeReport] = useState<HostHardwareProbeReport | null>(null);
  const [probingHost, setProbingHost] = useState<boolean>(true);
  const [probeError, setProbeError] = useState<string>('');

  const [webUsbMessage, setWebUsbMessage] = useState<string>('');
  const [pasteOpen, setPasteOpen] = useState<boolean>(false);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [pastedDiagnoses, setPastedDiagnoses] = useState<MatchedAdapterDiagnosis[]>([]);
  const [diagnosingPaste, setDiagnosingPaste] = useState<boolean>(false);

  const [installingDriver, setInstallingDriver] = useState<boolean>(false);
  const [installResult, setInstallResult] = useState<DriverInstallResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedRigDrivers, setSavedRigDrivers] = useState<SavedRigDriver[]>(() => loadSavedRigDrivers());

  const runHostProbe = useCallback(async () => {
    setProbingHost(true);
    setProbeError('');
    try {
      const res = await fetch('/api/drivers/probe');
      const data = await res.json();
      if (res.ok && data?.ok && data.report) {
        const rep = data.report as HostHardwareProbeReport;
        setProbeReport(rep);
        if (rep.platform === 'linux' && rep.availableTools.pacman && !rep.availableTools.aptGet) {
          setTargetOs('arch-blackarch');
        } else if (rep.platform === 'linux') {
          const isPi =
            rep.kernelRelease.toLowerCase().includes('rpi') ||
            rep.kernelRelease.toLowerCase().includes('raspberry') ||
            rep.note.toLowerCase().includes('raspberry') ||
            rep.detectedUsbLines.some((l) => /raspberry/i.test(l));
          if (isPi) {
            setTargetOs('pi-os');
          } else {
            setTargetOs('kali-debian');
          }
        }
      } else {
        setProbeError(data?.error || 'Could not probe host hardware.');
      }
    } catch {
      setProbeError('Host hardware probe endpoint did not respond.');
    } finally {
      setProbingHost(false);
    }
  }, []);

  useEffect(() => {
    void runHostProbe();
  }, [runHostProbe]);

  useEffect(() => {
    try {
      window.localStorage.setItem(INSTALLED_DRIVERS_STORAGE_KEY, JSON.stringify(savedRigDrivers));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedRigDrivers]);

  const filteredDrivers = useMemo(
    () =>
      lookupExternalAdapterDrivers({
        query: searchQuery,
        category,
        windowsOnly: windowsOnlyFilter,
      }),
    [searchQuery, category, windowsOnlyFilter]
  );

  const windowsOnlyDriverCount = useMemo(
    () => EXTERNAL_ADAPTER_DRIVERS.filter((d) => Boolean(d.windowsOnly)).length,
    []
  );

  const selectedDriver: ExternalAdapterDriver = useMemo(() => {
    const found =
      filteredDrivers.find((d) => d.id === selectedDriverId) ??
      EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === selectedDriverId) ??
      filteredDrivers[0] ??
      EXTERNAL_ADAPTER_DRIVERS[0];
    return found;
  }, [filteredDrivers, selectedDriverId]);

  const activeSpec = selectedDriver.osSpecs[targetOs];
  const isSavedOnRig = savedRigDrivers.some(
    (entry) => entry.driverId === selectedDriver.id && entry.targetOs === targetOs
  );

  const handleSelectDriver = (driverId: string) => {
    setSelectedDriverId(driverId);
    setInstallResult(null);
  };

  const handleWebUsbDetect = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (options: { filters: Array<Record<string, number>> }) => Promise<WebUsbDeviceLite>;
      };
    };

    if (!nav.usb || typeof nav.usb.requestDevice !== 'function') {
      setWebUsbMessage(
        'WebUSB is not available in this browser (requires Chromium/Edge over HTTPS or localhost). Paste your lsusb output or USB VID:PID in the lookup bar instead.'
      );
      return;
    }

    try {
      const device = await nav.usb.requestDevice({ filters: [] });
      const vid = device.vendorId.toString(16).padStart(4, '0').toLowerCase();
      const pid = device.productId.toString(16).padStart(4, '0').toLowerCase();
      const vidPid = `${vid}:${pid}`;
      const label = [device.manufacturerName, device.productName].filter(Boolean).join(' ').trim();

      setCategory('all');
      setSearchQuery(vidPid);
      const matches = lookupExternalAdapterDrivers({ query: vidPid, category: 'all' });
      if (matches.length > 0) {
        setSelectedDriverId(matches[0].id);
        setInstallResult(null);
        setWebUsbMessage(
          `Detected USB adapter ${label || 'Device'} (${vidPid}) and matched driver: ${matches[0].name}.`
        );
      } else {
        setWebUsbMessage(
          `Detected USB device ${label || 'Unknown'} (${vidPid}). No exact prebuilt profile matched that VID:PID — try searching by chipset name.`
        );
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        setWebUsbMessage('USB device selection cancelled.');
      } else {
        setWebUsbMessage(
          err instanceof Error ? err.message : 'Unable to read USB device via browser WebUSB.'
        );
      }
    }
  };

  const handleDiagnosePastedHardware = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteInput.trim()) return;
    setDiagnosingPaste(true);
    try {
      const res = await fetch('/api/drivers/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pasteInput }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        const list = Array.isArray(data.diagnoses) ? (data.diagnoses as MatchedAdapterDiagnosis[]) : [];
        setPastedDiagnoses(list);
        if (list.length > 0) {
          setSelectedDriverId(list[0].driverId);
          setInstallResult(null);
        } else if (Array.isArray(data.matches) && data.matches.length > 0) {
          setSelectedDriverId(data.matches[0].id);
          setInstallResult(null);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setDiagnosingPaste(false);
    }
  };

  const handleVerifyOrInstall = async (executeOnHost: boolean) => {
    setInstallingDriver(true);
    setInstallResult(null);
    try {
      const res = await fetch('/api/drivers/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: selectedDriver.id,
          targetOs,
          executeOnHost,
        }),
      });
      const data = (await res.json()) as DriverInstallResult;
      setInstallResult(data);
      if (data.ok && (data.action === 'installed' || data.action === 'already-installed')) {
        setSavedRigDrivers((prev) => {
          if (prev.some((p) => p.driverId === selectedDriver.id && p.targetOs === targetOs)) {
            return prev;
          }
          return [
            {
              driverId: selectedDriver.id,
              targetOs,
              recordedAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      }
    } catch (err: unknown) {
      setInstallResult({
        ok: false,
        driverId: selectedDriver.id,
        driverName: selectedDriver.name,
        targetOs,
        action: 'error',
        message: err instanceof Error ? err.message : 'Driver check failed.',
        checkedModules: [],
        checkedPackages: [],
        commandOutput: '',
        scriptFilename: '',
        scriptContent: '',
        officialUrl: activeSpec.officialUrl,
      });
    } finally {
      setInstallingDriver(false);
    }
  };

  const handleDownloadInstallerScript = () => {
    const script = buildDriverInstallScript(selectedDriver, targetOs);
    downloadTextFile(script.content, script.filename, 'text/plain;charset=utf-8');
  };

  const handleToggleRigSaved = () => {
    setSavedRigDrivers((prev) => {
      const exists = prev.some((p) => p.driverId === selectedDriver.id && p.targetOs === targetOs);
      if (exists) {
        return prev.filter((p) => !(p.driverId === selectedDriver.id && p.targetOs === targetOs));
      }
      return [
        {
          driverId: selectedDriver.id,
          targetOs,
          recordedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const allDiagnoses = [
    ...(probeReport?.diagnoses ?? []),
    ...pastedDiagnoses.filter(
      (pd) => !(probeReport?.diagnoses ?? []).some((hd) => hd.driverId === pd.driverId)
    ),
  ];

  return (
    <div className="space-y-6" data-testid="driver-manager-lab">
      {/* Header & OS Target Control Bar */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] text-balance">
              External Adapter &amp; Driver Manager
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Look up drivers by USB VID:PID, chipset, or model, probe connected adapters, and verify or install drivers
              for Wi-Fi, Bluetooth/BLE, SDR, LoRa/Serial, USB Ethernet, GPS, and NFC hardware.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="drivers-probe-host-btn"
              onClick={() => void runHostProbe()}
              disabled={probingHost}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probingHost ? 'animate-spin' : ''}`} aria-hidden="true" />
              {probingHost ? 'Probing Host...' : 'Probe Host Hardware'}
            </button>
            <button
              type="button"
              data-testid="drivers-webusb-btn"
              onClick={() => void handleWebUsbDetect()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" aria-hidden="true" />
              Detect USB Adapter
            </button>
          </div>
        </div>

        {/* Target OS Switcher & Search Lookup Row */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-2 border-t border-[#18202B]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-medium">Target OS:</span>
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#232F3E] bg-[#070B10] p-1"
              role="group"
              aria-label="Target operating system for driver installation"
            >
              {TARGET_OS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`driver-os-${opt.id}`}
                  onClick={() => {
                    setTargetOs(opt.id);
                    setInstallResult(null);
                  }}
                  aria-pressed={targetOs === opt.id}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    targetOs === opt.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 xl:max-w-xl">
            <div className="flex-1 flex items-center gap-2 rounded-lg border border-[#273344] bg-[#070B10] px-3 py-2 focus-within:border-cyan-400">
              <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                type="text"
                data-testid="driver-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search VID:PID (0bda:8812), chipset (RTL8812AU, CP2102), or adapter..."
                aria-label="Search external adapter drivers"
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] text-slate-400 hover:text-white whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              type="button"
              data-testid="driver-paste-toggle-btn"
              onClick={() => setPasteOpen((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#273344] bg-[#111720] text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              {pasteOpen ? 'Hide lsusb Paste' : 'Paste lsusb / IDs'}
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Filter adapters by hardware category"
        >
          {ADAPTER_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              data-testid={`driver-cat-${cat.id}`}
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                category === cat.id
                  ? 'border-cyan-400/50 bg-cyan-950/50 text-cyan-200'
                  : 'border-[#1E2631] bg-[#0F151D] text-slate-400 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="driver-filter-windows-only"
            aria-pressed={windowsOnlyFilter}
            onClick={() => {
              setWindowsOnlyFilter((v) => !v);
              if (!windowsOnlyFilter) setTargetOs('windows');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              windowsOnlyFilter
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-[#25382F] bg-[#0B1410] text-emerald-300 hover:border-emerald-400/60'
            }`}
          >
            Windows-Only ({windowsOnlyDriverCount})
          </button>
        </div>

        {/* Optional Raw lsusb / Windows Hardware ID Paste Diagnostic Box */}
        {pasteOpen && (
          <form
            onSubmit={handleDiagnosePastedHardware}
            className="rounded-lg border border-[#243140] bg-[#070B10] p-3.5 space-y-2.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="lsusb-paste-textarea" className="text-xs font-semibold text-slate-200">
                Paste output from <span className="font-mono text-cyan-300">lsusb</span>,{' '}
                <span className="font-mono text-cyan-300">lspci -nn</span>, or Windows Device Manager Hardware IDs
              </label>
              <button
                type="button"
                onClick={() =>
                  setPasteInput(
                    'Bus 001 Device 004: ID 0bda:8812 Realtek Semiconductor Corp. RTL8812AU 802.11a/b/g/n/ac\nBus 001 Device 005: ID 0bda:2838 Realtek Semiconductor Corp. RTL2838 DVB-T\nBus 001 Device 006: ID 10c4:ea60 Silicon Labs CP210x UART Bridge'
                  )
                }
                className="text-[11px] text-cyan-300 hover:text-cyan-200 underline text-left sm:text-right"
              >
                Load sample lsusb output
              </button>
            </div>
            <textarea
              id="lsusb-paste-textarea"
              data-testid="driver-lsusb-textarea"
              rows={3}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="Example: Bus 001 Device 004: ID 0bda:8812 Realtek RTL8812AU..."
              className="w-full rounded-lg border border-[#243140] bg-[#0B1017] p-2.5 font-mono text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                PlatyPiOS parses USB VID:PID &amp; PnP IDs locally and matches every needed driver.
              </span>
              <button
                type="submit"
                data-testid="driver-diagnose-paste-btn"
                disabled={diagnosingPaste || !pasteInput.trim()}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
              >
                {diagnosingPaste ? 'Scanning...' : 'Diagnose Hardware'}
              </button>
            </div>
          </form>
        )}

        {/* Quiet Inline Host Probe & WebUSB Notices */}
        {webUsbMessage && (
          <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/30 px-3.5 py-2 text-xs text-cyan-100">
            {webUsbMessage}
          </div>
        )}
        {probeError && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-100">
            {probeError}
          </div>
        )}
        {probeReport && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs text-slate-400 pt-1 border-t border-[#18202B]">
            <p className="text-slate-300">{probeReport.note}</p>
            <div className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
              Host: {probeReport.platform}/{probeReport.arch} · Kernel {probeReport.kernelRelease} · Modules:{' '}
              {probeReport.loadedModuleCount} · Catalog: {EXTERNAL_ADAPTER_DRIVERS.length} drivers
            </div>
          </div>
        )}
      </section>

      {/* Auto-Diagnosed Connected or Pasted Adapters */}
      {allDiagnoses.length > 0 && (
        <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
              Matched Hardware Findings ({allDiagnoses.length})
            </h2>
            <span className="text-xs text-slate-400">Select any finding to verify or install its driver</span>
          </div>
          <div className="divide-y divide-[#18202B]">
            {allDiagnoses.map((finding) => (
              <div
                key={`${finding.driverId}-${finding.matchedIdentifier}`}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">{finding.driverName}</span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="font-mono text-cyan-300">{finding.matchedIdentifier}</span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span
                      className={
                        finding.status === 'installed'
                          ? 'text-emerald-400 font-medium'
                          : finding.status === 'missing-driver'
                          ? 'text-amber-300 font-medium'
                          : 'text-sky-300 font-medium'
                      }
                    >
                      {finding.status === 'installed'
                        ? 'Kernel Module Loaded'
                        : finding.status === 'missing-driver'
                        ? 'Driver Not Loaded'
                        : 'Verify Package / udev'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">{finding.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectDriver(finding.driverId)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
                >
                  Open Driver
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Platypus & Naughty Platypus Heltec T114 UF2 Bootloader / WebFlasher & External BLE Adapter Binder */}
      <T114Uf2WebFlasherPanel
        onOpenBleAudioTab={onOpenBleAudioTab}
        onEarnGuardedXp={onEarnGuardedXp}
      />

      {/* Main Split Workspace: Driver Directory (7 cols) + Selected Driver Installer Console (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Adapter Driver Catalog List */}
        <section className="xl:col-span-7 rounded-xl border border-[#1E2631] bg-[#0B1017] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#18202B] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
              Verified External Adapter Drivers
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {filteredDrivers.length} of {EXTERNAL_ADAPTER_DRIVERS.length} shown
            </span>
          </div>

          {filteredDrivers.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-200">
                No external adapter drivers matched &ldquo;{searchQuery}&rdquo;.
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Try searching by vendor (Realtek, MediaTek, Atheros, Silicon Labs, FTDI, ASIX, u-blox),
                USB VID:PID (e.g. 0bda:8812), or reset the category filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('all');
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400"
              >
                Show All External Drivers
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#18202B]">
              {filteredDrivers.map((driver) => {
                const isSelected = driver.id === selectedDriver.id;
                const savedForOs = savedRigDrivers.some(
                  (r) => r.driverId === driver.id && r.targetOs === targetOs
                );
                return (
                  <button
                    key={driver.id}
                    type="button"
                    data-testid={`driver-row-${driver.id}`}
                    onClick={() => handleSelectDriver(driver.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-1.5 ${
                      isSelected ? 'bg-[#121C27]' : 'hover:bg-[#0F1620]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#F8FAFC]">{driver.name}</span>
                      <span className="text-xs text-slate-400 font-mono">
                        {driver.categoryLabel}
                        {savedForOs ? ' · On Rig' : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span>{driver.chipset}</span>
                      {driver.usbIds.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-cyan-300/90">
                            {driver.usbIds.slice(0, 3).join(', ')}
                            {driver.usbIds.length > 3 ? ` +${driver.usbIds.length - 3}` : ''}
                          </span>
                        </>
                      )}
                      {driver.inKernelSince && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400/90">{driver.inKernelSince}</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 truncate">
                      Adapters: {driver.commonAdapters.join(', ')}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Active Driver Inspector, Host Verification & Installer */}
        <aside className="xl:col-span-5 rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4 xl:sticky xl:top-20">
          <div className="space-y-1 pb-3 border-b border-[#18202B]">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>{selectedDriver.categoryLabel} · {selectedDriver.vendor}</span>
              <span className="font-mono text-cyan-300">{activeSpec.osLabel}</span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#F8FAFC]" data-testid="selected-driver-title">
              {selectedDriver.name}
            </h2>
            <p className="text-xs text-slate-400">
              Chipset: <span className="text-slate-200">{selectedDriver.chipset}</span>
            </p>
            <p className="text-xs text-slate-400">
              Capabilities: <span className="text-slate-300">{selectedDriver.capabilities.join(' · ')}</span>
            </p>
          </div>

          {/* Hardware Identifiers & Compatible Models */}
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-slate-400 font-medium">Supported Adapter Models: </span>
              <span className="text-slate-200">{selectedDriver.commonAdapters.join(', ')}</span>
            </div>
            {selectedDriver.usbIds.length > 0 && (
              <div>
                <span className="text-slate-400 font-medium">USB VID:PIDs: </span>
                <span className="font-mono text-cyan-300">{selectedDriver.usbIds.join(' · ')}</span>
              </div>
            )}
            {activeSpec.kernelModules.length > 0 && (
              <div>
                <span className="text-slate-400 font-medium">Kernel Module(s): </span>
                <span className="font-mono text-emerald-300">{activeSpec.kernelModules.join(', ')}</span>
              </div>
            )}
            {activeSpec.packages.length > 0 && (
              <div>
                <span className="text-slate-400 font-medium">Required Package(s): </span>
                <span className="font-mono text-amber-200">{activeSpec.packages.join(', ')}</span>
              </div>
            )}
            {activeSpec.blacklistModules && activeSpec.blacklistModules.length > 0 && (
              <div>
                <span className="text-slate-400 font-medium">Blacklist Conflicting Modules: </span>
                <span className="font-mono text-rose-300">{activeSpec.blacklistModules.join(', ')}</span>
              </div>
            )}
            <p className="text-slate-400 leading-relaxed pt-1">{activeSpec.notes}</p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="driver-install-verify-btn"
              onClick={() => void handleVerifyOrInstall(true)}
              disabled={installingDriver}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              {installingDriver ? 'Checking / Installing...' : 'Verify & Install on Host'}
            </button>

            <button
              type="button"
              data-testid="driver-download-script-btn"
              onClick={handleDownloadInstallerScript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download {targetOs === 'windows' ? '.ps1' : '.sh'} Installer
            </button>

            <button
              type="button"
              data-testid="driver-mark-rig-btn"
              onClick={handleToggleRigSaved}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                isSavedOnRig
                  ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
                  : 'border-[#273344] bg-[#111720] text-slate-300 hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {isSavedOnRig ? 'Recorded on Rig' : 'Mark Installed'}
            </button>
          </div>

          {/* Live Host Verification / Install Result */}
          {installResult && (
            <div
              data-testid="driver-install-output"
              className="rounded-lg border border-[#243140] bg-[#070B10] p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={
                    installResult.action === 'installed' || installResult.action === 'already-installed'
                      ? 'font-semibold text-emerald-300'
                      : installResult.action === 'error'
                      ? 'font-semibold text-rose-300'
                      : 'font-semibold text-cyan-300'
                  }
                >
                  {installResult.action === 'installed'
                    ? 'Installed on Host'
                    : installResult.action === 'already-installed'
                    ? 'Verified Installed on Host'
                    : installResult.action === 'error'
                    ? 'Verification Error'
                    : 'Installer Script & Commands Ready'}
                </span>
                {installResult.scriptFilename && (
                  <span className="font-mono text-[11px] text-slate-400">{installResult.scriptFilename}</span>
                )}
              </div>
              <p className="text-slate-300">{installResult.message}</p>
              {installResult.commandOutput && (
                <pre className="p-2.5 rounded bg-[#0B1017] border border-[#18202B] font-mono text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">
                  {installResult.commandOutput}
                </pre>
              )}
            </div>
          )}

          {/* Install Commands Block */}
          <div className="space-y-2 pt-2 border-t border-[#18202B]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Install Commands ({activeSpec.osLabel})
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('install-cmd', activeSpec.installCommands.join('\n'))}
                className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
              >
                {copiedKey === 'install-cmd' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'install-cmd' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#070B10] border border-[#1E2631] font-mono text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap">
              {activeSpec.installCommands.join('\n')}
            </pre>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-slate-300">Verify Command</span>
              <button
                type="button"
                onClick={() => void handleCopy('verify-cmd', activeSpec.verifyCommand)}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
              >
                {copiedKey === 'verify-cmd' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'verify-cmd' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-2.5 rounded-lg bg-[#070B10] border border-[#1E2631] font-mono text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">
              {activeSpec.verifyCommand}
            </pre>

            {isValidSafeHttpsUrl(activeSpec.officialUrl) && (
              <div className="pt-2 flex items-center justify-between gap-2">
                <a
                  href={activeSpec.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Official Driver / Firmware Repository
                </a>
                <span className="font-mono text-[11px] text-slate-500">HTTPS verified</span>
              </div>
            )}
          </div>

          {/* Saved Rig Drivers Summary */}
          {savedRigDrivers.length > 0 && (
            <div className="pt-3 border-t border-[#18202B] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Installed on This PlatyPiOS Rig ({savedRigDrivers.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSavedRigDrivers([])}
                  className="text-[11px] text-slate-500 hover:text-slate-300"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-1">
                {savedRigDrivers.slice(0, 6).map((item) => {
                  const drv = EXTERNAL_ADAPTER_DRIVERS.find((d) => d.id === item.driverId);
                  if (!drv) return null;
                  return (
                    <button
                      key={`${item.driverId}-${item.targetOs}`}
                      type="button"
                      onClick={() => {
                        setTargetOs(item.targetOs);
                        handleSelectDriver(item.driverId);
                      }}
                      className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0F151D] hover:bg-[#151F2B] text-xs"
                    >
                      <span className="text-slate-200 truncate">{drv.name}</span>
                      <span className="font-mono text-[11px] text-emerald-400 shrink-0">{item.targetOs}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Host Bus Tools Diagnostics Footer */}
          {probeReport && (
            <div className="pt-3 border-t border-[#18202B] flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Host tools: {Object.entries(probeReport.availableTools)
                  .filter(([, ok]) => ok)
                  .map(([k]) => k)
                  .join(', ') || 'container minimal'}
              </span>
            </div>
          )}
        </aside>
      </div>

      {/* Dedicated Wi-Fi Adapter Managed <-> Monitor Mode Toggle */}
      <WifiInterfaceModeTogglePanel />

      {/* Android Standalone Online + USB-C OTG Hardware Adapter Panel */}
      <AndroidOtgHardwarePanel
        onSelectMatchedDriver={(driverId) => {
          handleSelectDriver(driverId);
          setCategory('all');
          setWindowsOnlyFilter(false);
        }}
      />
    </div>
  );
};
