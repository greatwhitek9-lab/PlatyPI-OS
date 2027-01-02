import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  HardDrive,
  MonitorPlay,
  Package,
  ShieldCheck,
  Terminal,
  Usb,
  Wrench,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import {
  downloadFromPostEndpoint,
  formatDownloadSize,
} from '../utils/browserDownload';
import {
  computeLinuxUsbStoragePlan,
  DEFAULT_LINUX_USB_CONFIG,
  formatLinuxUsbImageFilename,
  formatLinuxUsbKitFilename,
  formatLinuxUsbRunnerFilename,
  generateKaliParrotProfileEnv,
  generateLinuxUsbGrubCfg,
  generateLinuxWriteUsbSh,
  getLinuxBootMenuEntries,
  LIVE_VIEW_DESKTOP_APPS,
  PLATYPI_HOST_OPTIONAL_PACKAGES,
  SUPPORTED_HOST_SYSTEMS,
  type LinuxArchTarget,
  type LinuxBootDefaultMode,
  type LinuxUsbBuildConfig,
  validateLinuxUsbConfig,
} from '../utils/linuxUsbImageLogic';
import {
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  type DesktopSecurityConfig,
} from '../utils/desktopBootSecurity';
import { OsImageBootOptionsCard } from './OsImageBootOptionsCard';
import usbHeroImg from '../assets/images/kali_parrot_usb_hero_1798065759995.jpg';
import liveWallpaperImg from '../assets/images/linux_live_wallpaper_1798065755742.jpg';

export interface LinuxUsbBuilderPanelProps {
  versionName: string;
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  onMarkUsbBackupDone?: () => void;
}

type StudioSectionTab = 'live' | 'install' | 'flash';
type LiveStageMode = 'menu' | 'desktop';
type PreviewSnippetTab = 'writer' | 'env' | 'grub';

export function LinuxUsbBuilderPanel({
  versionName,
  captures,
  getWorkspaceSnapshotJson,
  onMarkUsbBackupDone,
}: LinuxUsbBuilderPanelProps) {
  const [config, setConfig] = useState<LinuxUsbBuildConfig>(() => ({
    ...DEFAULT_LINUX_USB_CONFIG,
  }));
  const [bootConfig, setBootConfig] = useState<DesktopSecurityConfig>(() => ({
    ...DEFAULT_DESKTOP_SECURITY_CONFIG,
  }));
  const [activeTab, setActiveTab] = useState<StudioSectionTab>('live');
  const [liveStage, setLiveStage] = useState<LiveStageMode>('menu');
  const [selectedEntryIndex, setSelectedEntryIndex] = useState<number>(0);
  const [selectedLiveAppId, setSelectedLiveAppId] = useState<string>('cockpit');
  const [installStepIndex, setInstallStepIndex] = useState<number>(0);
  const [previewSnippet, setPreviewSnippet] = useState<PreviewSnippetTab>('writer');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);

  const [isBuildingImage, setIsBuildingImage] = useState(false);
  const [isBuildingKit, setIsBuildingKit] = useState(false);
  const [isBuildingRunner, setIsBuildingRunner] = useState(false);
  const [isBuildingWriter, setIsBuildingWriter] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'ok' | 'error';
    text: string;
    downloadUrl?: string;
    downloadFilename?: string;
    downloadBytes?: number;
  } | null>(null);

  const validation = useMemo(() => validateLinuxUsbConfig(config), [config]);
  const storagePlan = useMemo(
    () => computeLinuxUsbStoragePlan(config, captures.length),
    [config, captures.length]
  );
  const launchEntries = useMemo(
    () => getLinuxBootMenuEntries(config, versionName),
    [config, versionName]
  );
  const imgFilename = useMemo(() => formatLinuxUsbImageFilename(config), [config]);
  const kitFilename = useMemo(() => formatLinuxUsbKitFilename(config), [config]);
  const runnerFilename = useMemo(() => formatLinuxUsbRunnerFilename(config), [config]);
  const grubPreview = useMemo(
    () => generateLinuxUsbGrubCfg(config, versionName),
    [config, versionName]
  );
  const envPreview = useMemo(
    () => generateKaliParrotProfileEnv(config, versionName),
    [config, versionName]
  );
  const writerPreview = useMemo(
    () => generateLinuxWriteUsbSh(config, versionName),
    [config, versionName]
  );
  const ddCommand = useMemo(
    () =>
      `gzip -dc ${imgFilename} | sudo dd of=/dev/sdX bs=4M status=progress conv=fsync && sync`,
    [imgFilename]
  );
  const selectedLiveApp =
    LIVE_VIEW_DESKTOP_APPS.find((a) => a.id === selectedLiveAppId) ?? LIVE_VIEW_DESKTOP_APPS[0];

  const installSteps = useMemo(
    () => [
      {
        title: 'Detect Existing Kali or Parrot Host',
        summary: 'Verifies /etc/os-release and keeps your host kernel, tools, and desktop untouched.',
        command: 'grep -E "PRETTY_NAME|ID=" /etc/os-release && uname -m',
      },
      {
        title: 'Optional Host Dependencies',
        summary: config.installAptPackages
          ? `Checks and installs ${PLATYPI_HOST_OPTIONAL_PACKAGES.slice(0, 6).join(', ')} and related passive RF tools.`
          : 'Offline mode enabled (--skip-apt). Skips apt-get and installs strictly from the USB drive.',
        command: config.installAptPackages
          ? `sudo apt-get update && sudo apt-get install -y ${PLATYPI_HOST_OPTIONAL_PACKAGES.join(' ')}`
          : 'sudo bash INSTALL-PLATYPI-OS.sh --skip-apt',
      },
      {
        title: `Copy PlatyPi OS Overlay to ${config.installPath}`,
        summary: 'Installs PlatyPi OS runtime plus any saved captures, Gotchi state, and USB data folder.',
        command: `sudo mkdir -p ${config.installPath} && sudo cp -Rf platypi_system/. ${config.installPath}/`,
      },
      {
        title: 'RF udev Rules & Background Service',
        summary: 'Enables non-root access for SDR/BLE/RF adapters and sets up platypi.service.',
        command: 'sudo systemctl enable --now platypi.service && sudo systemctl status platypi',
      },
      {
        title: 'Desktop Launcher & Command Ready',
        summary: `Adds /usr/local/bin/platypi-os and a desktop icon opening http://127.0.0.1:${config.appPort}.`,
        command: `platypi-os  # http://127.0.0.1:${config.appPort}`,
      },
    ],
    [config.appPort, config.installAptPackages, config.installPath]
  );

  const updateField = <K extends keyof LinuxUsbBuildConfig>(
    key: K,
    value: LinuxUsbBuildConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const buildPayload = () => {
    const workspaceSnapshotJson = config.includeWorkspaceSnapshot
      ? getWorkspaceSnapshotJson()
      : null;
    const captureExports = config.includeCapturesFolder
      ? captures.map((c) => ({
          filename:
            c.filename ||
            `${c.id}_${c.protocol.toLowerCase().replace(/[^a-z0-9]/g, '_')}.json`,
          content: JSON.stringify(c, null, 2),
        }))
      : [];
    return { config, bootConfig, workspaceSnapshotJson, captureExports };
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
  };

  const handleDownloadImage = async () => {
    if (!validation.valid) {
      setStatusMessage({ kind: 'error', text: validation.errors.join(' ') });
      return;
    }
    setIsBuildingImage(true);
    setStatusMessage({
      kind: 'info',
      text: `Building PlatyPi OS writable USB image ${imgFilename}...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/linux-usb/build-image',
        imgFilename,
        buildPayload(),
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setStatusMessage({
              kind: 'info',
              text: `Downloading ${imgFilename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
            });
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setStatusMessage({
        kind: 'ok',
        text: `Ready & verified: ${result.filename} (${formatDownloadSize(result.bytes)} compressed · 69 MB raw writable MBR + FAT32 + ext4). Write to any USB drive with Rufus, balenaEtcher, Raspberry Pi Imager, or dd, then plug into your Kali or Parrot machine.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build PlatyPi OS USB image.',
      });
    } finally {
      setIsBuildingImage(false);
    }
  };

  const handleDownloadKit = async () => {
    if (!validation.valid) {
      setStatusMessage({ kind: 'error', text: validation.errors.join(' ') });
      return;
    }
    setIsBuildingKit(true);
    setStatusMessage({
      kind: 'info',
      text: `Packaging ${kitFilename} for existing writable USB drives...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/linux-usb/build-kit',
        kitFilename,
        buildPayload(),
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setStatusMessage({
              kind: 'info',
              text: `Downloading ${kitFilename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
            });
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setStatusMessage({
        kind: 'ok',
        text: `Ready & verified: ${result.filename} (${formatDownloadSize(result.bytes)}). Extract to any USB drive to run PlatyPi OS Live View or Install on top of Kali or Parrot.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build PlatyPi OS USB kit.',
      });
    } finally {
      setIsBuildingKit(false);
    }
  };

  const handleDownloadRunner = async () => {
    setIsBuildingRunner(true);
    setStatusMessage({
      kind: 'info',
      text: `Generating PlatyPi OS Live / Install launcher (${runnerFilename})...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/linux-usb/runner-script',
        runnerFilename,
        { config }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setStatusMessage({
        kind: 'ok',
        text: `Saved ${result.filename} (${formatDownloadSize(result.bytes)}). Supports --live-persistent, --live, --install, and --check.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate launcher script.',
      });
    } finally {
      setIsBuildingRunner(false);
    }
  };

  const handleDownloadWriter = async () => {
    setIsBuildingWriter(true);
    setStatusMessage({
      kind: 'info',
      text: 'Generating safe USB drive writer script (write-platypi-usb.sh)...',
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/linux-usb/writer-script',
        'write-platypi-usb.sh',
        { config }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setStatusMessage({
        kind: 'ok',
        text: `Saved write-platypi-usb.sh (${formatDownloadSize(result.bytes)}). Safely writes ${imgFilename} to a USB stick with root-disk protection.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate USB writer script.',
      });
    } finally {
      setIsBuildingWriter(false);
    }
  };

  const handleLaunchEntryAction = (entryIndex: number) => {
    setSelectedEntryIndex(entryIndex);
    const entry = launchEntries[entryIndex];
    if (!entry) return;
    if (entry.mode === 'install') {
      setActiveTab('install');
      setInstallStepIndex(0);
    } else {
      setLiveStage('desktop');
      setSelectedLiveAppId(
        entry.mode === 'recovery'
          ? 'rf-probe'
          : entry.mode === 'live'
            ? 'ram-only'
            : 'cockpit'
      );
    }
  };

  return (
    <div className="space-y-6" data-testid="linux-usb-studio">
      {/* HERO SPLIT SECTION */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cp-muted)]">
                <span>PlatyPi OS</span>
                <span aria-hidden="true">·</span>
                <span>Writable USB Image</span>
                <span aria-hidden="true">·</span>
                <span>Overlay for Kali &amp; Parrot Hosts</span>
              </div>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                PlatyPi OS writable USB image — runs on top of Kali &amp; Parrot.
              </h2>
              <p className="text-sm text-[var(--cp-muted)] max-w-xl leading-relaxed">
                This does <strong className="text-slate-100">not</strong> replace Kali or Parrot OS.
                Write this single PlatyPi OS image to a USB drive, plug it into your existing Kali
                Linux or Parrot OS machine, and choose <strong className="text-slate-100">Live View</strong>{' '}
                (with optional writable USB saves) or <strong className="text-slate-100">Install</strong>{' '}
                directly on top of the host.
              </p>
            </div>

            {/* Default Mode Selector */}
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-300">Default launch option</div>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg"
                role="group"
                aria-label="Default PlatyPi OS USB launch mode"
              >
                {(
                  [
                    ['live-persistent', 'Live + USB Save'],
                    ['live', 'Live (RAM Only)'],
                    ['install', 'Install on Host'],
                  ] as Array<[LinuxBootDefaultMode, string]>
                ).map(([mode, label]) => {
                  const active = config.defaultBootMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateField('defaultBootMode', mode)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#14B8A6] text-[#042F2E]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-400">
                Leaves your existing Kali Linux or Parrot OS installation, kernel, and files untouched.
              </p>
            </div>

            {/* Primary Download Controls */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isBuildingImage}
                onClick={() => void handleDownloadImage()}
                data-testid="btn-download-linux-usb-img"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{isBuildingImage ? 'Building Image...' : 'Download PlatyPi OS Image (.img.gz)'}</span>
              </button>

              <button
                type="button"
                disabled={isBuildingKit}
                onClick={() => void handleDownloadKit()}
                data-testid="btn-download-linux-usb-kit"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Package className="w-4 h-4 text-[#5EEAD4]" />
                <span>{isBuildingKit ? 'Packaging...' : 'USB Kit (.zip)'}</span>
              </button>

              <button
                type="button"
                disabled={isBuildingRunner}
                onClick={() => void handleDownloadRunner()}
                data-testid="btn-download-linux-usb-runner"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Terminal className="w-4 h-4 text-slate-300" />
                <span>{isBuildingRunner ? 'Generating...' : 'Live / Install Script'}</span>
              </button>
            </div>
          </div>

          {/* Hero Hardware Visual */}
          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#090C10]">
            {!heroImgFailed ? (
              <img
                src={usbHeroImg}
                alt="Anodized aluminum writable USB flash drive on dark brushed slate"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-8 bg-gradient-to-br from-[#0F172A] via-[#11161D] to-[#1A1310]">
                <Usb className="w-12 h-12 text-[#5EEAD4]" />
                <div className="text-sm font-semibold text-slate-200">PlatyPi OS Writable USB</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/25 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-medium text-[#5EEAD4]">
                Writable Overlay · Works on Kali &amp; Parrot
              </div>
              <div className="font-mono text-xs text-slate-200 mt-1 break-all tabular-nums">
                {imgFilename}
              </div>
            </div>
          </div>
        </div>

        {/* Single-Row Spec Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-6 md:px-8 py-4 border-t border-[var(--cp-border)] bg-[#0B0F14] text-xs">
          <div>
            <div className="text-slate-400">Host Compatibility</div>
            <div className="font-semibold text-[#F8FAFC] mt-0.5">
              Kali Linux &amp; Parrot OS
            </div>
          </div>
          <div>
            <div className="text-slate-400">Image Footprint</div>
            <div className="font-mono font-semibold text-[#F8FAFC] mt-0.5 tabular-nums">
              {storagePlan.rawImageMb} MB raw · ~{storagePlan.compressedEstimateMb} MB .gz
            </div>
          </div>
          <div>
            <div className="text-slate-400">Writable USB Drive</div>
            <div className="font-mono font-semibold text-[#5EEAD4] mt-0.5 tabular-nums">
              {storagePlan.recommendedUsbGb} GB+ ({config.volumeLabel})
            </div>
          </div>
          <div>
            <div className="text-slate-400">Overlay Check</div>
            <div className="font-semibold mt-0.5 flex items-center gap-1.5">
              {validation.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400">Non-destructive · Ready</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-amber-400">Fix settings</span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Download / Build Feedback Banner */}
      {statusMessage && (
        <div
          role="status"
          data-testid="linux-usb-download-status"
          className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${
            statusMessage.kind === 'ok'
              ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
              : statusMessage.kind === 'error'
                ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                : 'bg-slate-900/70 border-[#24303D] text-slate-200'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {statusMessage.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : statusMessage.kind === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <Download className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{statusMessage.text}</span>
          </div>
          {statusMessage.kind === 'ok' &&
            statusMessage.downloadUrl &&
            statusMessage.downloadFilename && (
              <a
                href={statusMessage.downloadUrl}
                download={statusMessage.downloadFilename}
                data-testid="linux-usb-inline-save-link"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Save {statusMessage.downloadFilename}</span>
              </a>
            )}
        </div>
      )}

      {/* WORKSPACE MODE TABS: LIVE VIEW | INSTALL OPTION | WRITE TO USB */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cp-border)] pb-3">
        <div
          role="tablist"
          aria-label="PlatyPi OS writable USB workspace mode"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[var(--cp-border)] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'live'}
            data-testid="tab-linux-usb-live"
            onClick={() => setActiveTab('live')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'live'
                ? 'bg-[#14B8A6] text-[#042F2E]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            <span>Live View</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'install'}
            data-testid="tab-linux-usb-install"
            onClick={() => setActiveTab('install')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'install'
                ? 'bg-[#14B8A6] text-[#042F2E]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Install Option</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'flash'}
            data-testid="tab-linux-usb-flash"
            onClick={() => setActiveTab('flash')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'flash'
                ? 'bg-[#14B8A6] text-[#042F2E]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span>Write to USB &amp; Layout</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Architecture:</span>
          <select
            aria-label="Target host CPU architecture"
            value={config.archTarget}
            onChange={(e) => updateField('archTarget', e.target.value as LinuxArchTarget)}
            className="bg-[#0B0F14] border border-[#24303D] rounded-md px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="universal">x86_64 + ARM64 (Universal)</option>
            <option value="amd64">x86_64 (amd64 PC/Laptop)</option>
            <option value="arm64">ARM64 (VM / ARM Laptop)</option>
          </select>
        </div>
      </div>

      {/* SECTION 1: INTERACTIVE LIVE VIEW PREVIEW */}
      {activeTab === 'live' && (
        <section className="space-y-4" data-testid="linux-usb-live-view">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#F8FAFC]">
                PlatyPi OS Live View Preview
              </h3>
              <p className="text-xs text-[var(--cp-muted)] mt-0.5">
                Plug the writable USB into your existing Kali Linux or Parrot OS machine and launch
                PlatyPi OS directly — saving progress back to USB or running strictly in RAM.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#0B0F14] border border-[var(--cp-border)] rounded-lg">
              <button
                type="button"
                onClick={() => setLiveStage('menu')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  liveStage === 'menu'
                    ? 'bg-[#17202B] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                USB Launch Menu
              </button>
              <button
                type="button"
                onClick={() => setLiveStage('desktop')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  liveStage === 'desktop'
                    ? 'bg-[#17202B] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Live Overlay Window
              </button>
            </div>
          </div>

          {liveStage === 'menu' ? (
            <div className="bg-[#070A0E] border border-[#24303D] rounded-xl p-6 md:p-8 font-mono space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1E293B] text-xs text-slate-400">
                <span>PlatyPi OS v{versionName} · Writable USB ({config.volumeLabel})</span>
                <span>Runs on top of Kali &amp; Parrot</span>
              </div>

              <div className="space-y-1.5" role="listbox" aria-label="PlatyPi OS USB launch options">
                {launchEntries.map((entry) => {
                  const selected = selectedEntryIndex === entry.index;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => setSelectedEntryIndex(entry.index)}
                      onDoubleClick={() => handleLaunchEntryAction(entry.index)}
                      className={`w-full text-left px-4 py-3 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        selected
                          ? 'bg-[#14B8A6] text-[#042F2E] font-semibold'
                          : 'text-slate-200 hover:bg-[#11161D]'
                      }`}
                    >
                      <span className="text-xs md:text-sm truncate">{entry.title}</span>
                      <span
                        className={`text-xs whitespace-nowrap shrink-0 ${
                          selected ? 'text-[#042F2E]/80' : 'text-slate-500'
                        }`}
                      >
                        {entry.mode === 'install'
                          ? `Installs to ${config.installPath}`
                          : entry.mode === 'live-persistent'
                            ? 'Saves to USB'
                            : 'Zero writes'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {launchEntries[selectedEntryIndex] && (
                <div className="pt-4 border-t border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-4 font-sans">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-semibold text-[#F8FAFC]">
                      {launchEntries[selectedEntryIndex].shortTitle}
                    </div>
                    <p className="text-xs text-slate-400">
                      {launchEntries[selectedEntryIndex].description}
                    </p>
                    <div className="font-mono text-[11px] text-[#5EEAD4] pt-1 break-all">
                      {launchEntries[selectedEntryIndex].command}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchEntryAction(selectedEntryIndex)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
                  >
                    <span>
                      {launchEntries[selectedEntryIndex].mode === 'install'
                        ? 'Open Install Option'
                        : 'Preview Live View'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="relative rounded-xl border border-[#24303D] overflow-hidden min-h-[420px] flex flex-col bg-[#090C10]">
              {!wallpaperFailed && (
                <img
                  src={liveWallpaperImg}
                  alt="Dark topographic PlatyPi OS Live View backdrop"
                  referrerPolicy="no-referrer"
                  onError={() => setWallpaperFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-[#090C10]/55" />

              {/* Simulated Live Overlay Top Bar */}
              <div className="relative z-10 flex items-center justify-between gap-4 px-4 py-2 bg-[#090C10]/85 border-b border-white/10 text-xs text-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-semibold text-white whitespace-nowrap">PlatyPi OS Live View</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 truncate">Overlay on Kali / Parrot Host</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300 shrink-0">
                  <span className="hidden sm:inline">
                    {config.enablePersistence ? 'USB Writable' : 'RAM Only'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('install')}
                    className="font-sans px-3 py-1 rounded bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Install PlatyPi OS
                  </button>
                </div>
              </div>

              <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 items-start">
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {LIVE_VIEW_DESKTOP_APPS.map((app) => {
                    const active = selectedLiveAppId === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          if (app.id === 'installer') {
                            setActiveTab('install');
                          } else {
                            setSelectedLiveAppId(app.id);
                          }
                        }}
                        className={`text-left p-3.5 rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#11161D]/95 border-[#14B8A6] text-white'
                            : 'bg-[#090C10]/75 border-white/10 text-slate-200 hover:bg-[#11161D]/85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{app.title}</span>
                          <span className="text-[11px] text-slate-400">{app.category}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{app.description}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-7 bg-[#090C10]/92 border border-[#24303D] rounded-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1E293B] bg-[#11161D] text-xs">
                    <span className="font-mono text-slate-200">
                      operator@host:/media/{config.volumeLabel}$
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('live-cmd', selectedLiveApp.command)}
                      className="inline-flex items-center gap-1 text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'live-cmd' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === 'live-cmd' ? 'Copied' : 'Copy command'}</span>
                    </button>
                  </div>
                  <div className="p-4 font-mono text-xs space-y-2.5 leading-relaxed">
                    <div className="text-[#5EEAD4]">$ {selectedLiveApp.command}</div>
                    {selectedLiveApp.sampleOutput.map((line, i) => (
                      <div key={i} className="text-slate-300">
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Host Compatibility Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {SUPPORTED_HOST_SYSTEMS.map((host) => (
              <div
                key={host.id}
                className="p-4 rounded-xl bg-[#11161D] border border-[var(--cp-border)] text-xs space-y-1"
              >
                <div className="font-semibold text-[#F8FAFC]">{host.label}</div>
                <p className="text-slate-400 leading-relaxed">{host.notes}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 2: INSTALL OPTION WIZARD */}
      {activeTab === 'install' && (
        <section className="space-y-6" data-testid="linux-usb-install-view">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Install PlatyPi OS on Top of Your Machine
                </h3>
                <p className="text-xs text-[var(--cp-muted)] mt-1">
                  Run <code className="font-mono text-[#5EEAD4]">sudo bash INSTALL-PLATYPI-OS.sh</code> from
                  the USB drive. Your existing Kali Linux or Parrot OS stays intact, and you can
                  remove PlatyPi OS cleanly anytime with <code className="font-mono text-slate-300">--uninstall</code>.
                </p>
              </div>

              <div className="space-y-2">
                {installSteps.map((step, idx) => {
                  const active = installStepIndex === idx;
                  return (
                    <button
                      key={step.title}
                      type="button"
                      onClick={() => setInstallStepIndex(idx)}
                      className={`w-full text-left p-4 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#0B0F14] border-[#14B8A6]'
                          : 'bg-[#0B0F14]/40 border-[#1E293B] hover:border-[#24303D]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#F8FAFC] tabular-nums">
                          0{idx + 1}. {step.title}
                        </span>
                        {idx < installStepIndex && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[var(--cp-muted)] mt-1">{step.summary}</p>
                      {active && (
                        <div className="mt-3 p-2.5 rounded bg-[#070A0E] font-mono text-xs text-[#5EEAD4] break-all">
                          {step.command}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => copyText('install-cmd', 'sudo bash INSTALL-PLATYPI-OS.sh')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] whitespace-nowrap shrink-0"
                >
                  {copiedId === 'install-cmd' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedId === 'install-cmd'
                      ? 'Copied install command'
                      : 'Copy install command'}
                  </span>
                </button>
                <div className="text-xs text-slate-400 font-mono">
                  Offline: --skip-apt · Remove: --uninstall
                </div>
              </div>
            </div>

            {/* Installer Settings */}
            <div className="lg:col-span-5 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#5EEAD4]" />
                <h3 className="text-base font-semibold text-[#F8FAFC]">Overlay Install Options</h3>
              </div>

              <div className="space-y-3 text-xs">
                <label className="block space-y-1.5">
                  <span className="text-slate-300 font-medium">Install Directory</span>
                  <input
                    type="text"
                    value={config.installPath}
                    onChange={(e) => updateField('installPath', e.target.value)}
                    className="w-full bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 font-mono text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-300 font-medium">Local Service Port</span>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={config.appPort}
                    onChange={(e) => updateField('appPort', Number(e.target.value) || 3000)}
                    className="w-full bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 font-mono text-slate-100 tabular-nums"
                  />
                </label>

                <div className="pt-2 space-y-2.5 border-t border-[#1E293B]">
                  {(
                    [
                      ['enableRfUdevRules', 'Install passive RF / BLE / SDR udev rules'],
                      ['enableSystemdAutostart', 'Auto-start PlatyPi OS via systemd service'],
                      ['enableDesktopShortcut', 'Add Desktop & Applications menu shortcut'],
                      ['installAptPackages', 'Check & install missing host packages via apt-get'],
                      ['enableTorRouting', 'Include local Tor SOCKS5 config (127.0.0.1:9050)'],
                      ['includeWorkspaceSnapshot', 'Bundle current Gotchi & workspace snapshot'],
                      ['includeCapturesFolder', `Bundle saved captures (${captures.length})`],
                    ] as Array<[keyof LinuxUsbBuildConfig, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-start gap-2.5 cursor-pointer text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(config[key])}
                        onChange={(e) => updateField(key, e.target.checked)}
                        className="mt-0.5 rounded border-[#24303D] accent-[#14B8A6]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#1E293B] text-slate-400">
                  Estimated disk footprint on host:{' '}
                  <span className="font-mono text-slate-200 tabular-nums">
                    ~{storagePlan.installDiskMb} MB
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 3: WRITE TO USB & PARTITION LAYOUT */}
      {activeTab === 'flash' && (
        <section className="space-y-6" data-testid="linux-usb-flash-view">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Write PlatyPi OS to a USB Drive
                </h3>
                <p className="text-xs text-[var(--cp-muted)] mt-1">
                  Write <span className="font-mono text-slate-200">{imgFilename}</span> directly to
                  any 8 GB+ USB drive. The resulting drive is writable so Live View saves captures
                  and progress straight back onto the stick.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
                  <div className="font-semibold text-[#F8FAFC]">1. Download</div>
                  <p className="text-slate-400 mt-1">
                    Save <span className="font-mono text-slate-300">.img.gz</span> using the button above.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
                  <div className="font-semibold text-[#F8FAFC]">2. Write to USB</div>
                  <p className="text-slate-400 mt-1">
                    Use Rufus, balenaEtcher, Raspberry Pi Imager, or <span className="font-mono text-slate-300">write-platypi-usb.sh</span>.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
                  <div className="font-semibold text-[#F8FAFC]">3. Plug In &amp; Run</div>
                  <p className="text-slate-400 mt-1">
                    Insert into your Kali or Parrot machine and run <strong>Live View</strong> or <strong>Install</strong>.
                  </p>
                </div>
              </div>

              {/* Partition Layout Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#24303D] text-slate-400">
                      <th className="py-2 pr-3 font-medium">Part</th>
                      <th className="py-2 pr-3 font-medium">Label</th>
                      <th className="py-2 pr-3 font-medium">Filesystem</th>
                      <th className="py-2 pr-3 font-medium">Size</th>
                      <th className="py-2 font-medium">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]">
                    {storagePlan.partitionLayout.map((p) => (
                      <tr key={p.number} className="text-slate-200">
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{p.number}</td>
                        <td className="py-2.5 pr-3 font-mono text-[#5EEAD4]">{p.label}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{p.fsType}</td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap tabular-nums">
                          {p.sizeLabel}
                        </td>
                        <td className="py-2.5 text-slate-400">{p.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Volume Label & Writable Storage */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1E293B] text-xs">
                <label className="block space-y-1.5">
                  <span className="text-slate-300 font-medium">USB Volume Label (max 11 chars)</span>
                  <input
                    type="text"
                    maxLength={11}
                    value={config.volumeLabel}
                    onChange={(e) =>
                      updateField('volumeLabel', e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))
                    }
                    className="w-full bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 font-mono text-slate-100"
                  />
                </label>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-slate-300 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.enablePersistence}
                      onChange={(e) => updateField('enablePersistence', e.target.checked)}
                      className="accent-[#14B8A6]"
                    />
                    <span>Writable USB storage ({config.persistenceSizeGb} GB)</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={32}
                    disabled={!config.enablePersistence}
                    value={config.persistenceSizeGb}
                    onChange={(e) => updateField('persistenceSizeGb', Number(e.target.value))}
                    className="w-full accent-[#14B8A6] disabled:opacity-40"
                  />
                </div>
              </div>

              {/* One-command USB Writer Script Download */}
              <div className="pt-3 border-t border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
                    <span>Safe Terminal USB Writer Helper</span>
                  </div>
                  <p className="mt-0.5">
                    Downloads <span className="font-mono text-slate-300">write-platypi-usb.sh</span>{' '}
                    with root-disk safety checks so you can flash from Linux or macOS cleanly.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBuildingWriter}
                  onClick={() => void handleDownloadWriter()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>{isBuildingWriter ? 'Generating...' : 'Download Writer Script'}</span>
                </button>
              </div>

              <div className="p-3 rounded-lg bg-[#070A0E] border border-[#1E293B] flex items-center justify-between gap-3">
                <code className="font-mono text-[11px] text-[#5EEAD4] break-all">{ddCommand}</code>
                <button
                  type="button"
                  onClick={() => copyText('dd-cmd', ddCommand)}
                  className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedId === 'dd-cmd' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'dd-cmd' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Live Generated Config Inspector */}
            <div className="lg:col-span-5 bg-[#11161D] border border-[var(--cp-border)] rounded-xl overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#24303D] bg-[#0B0F14]">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['writer', 'write.sh'],
                      ['env', 'usb.env'],
                      ['grub', 'grub.cfg'],
                    ] as Array<[PreviewSnippetTab, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewSnippet(id)}
                      className={`px-2.5 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                        previewSnippet === id
                          ? 'bg-[#17202B] text-[#5EEAD4]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `snippet-${previewSnippet}`,
                      previewSnippet === 'writer'
                        ? writerPreview
                        : previewSnippet === 'env'
                          ? envPreview
                          : grubPreview
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedId === `snippet-${previewSnippet}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === `snippet-${previewSnippet}` ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-[420px] leading-relaxed">
                {previewSnippet === 'writer'
                  ? writerPreview
                  : previewSnippet === 'env'
                    ? envPreview
                    : grubPreview}
              </pre>
            </div>
          </div>
        </section>
      )}

      <OsImageBootOptionsCard
        bootConfig={bootConfig}
        onChange={setBootConfig}
        platformLabel="Linux USB"
      />
    </div>
  );
}
