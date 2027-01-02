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
  computeWindowsUsbStoragePlan,
  DEFAULT_WINDOWS_USB_CONFIG,
  formatWindowsUsbImageFilename,
  formatWindowsUsbKitFilename,
  formatWindowsUsbLauncherFilename,
  generateWindowsLiveLauncherBat,
  generateWindowsUsbEnv,
  generateWindowsWriteUsbPs1,
  getWindowsLaunchMenuEntries,
  type WindowsLaunchDefaultMode,
  type WindowsUsbBuildConfig,
  validateWindowsUsbConfig,
  WINDOWS_LIVE_PREVIEW_APPS,
} from '../utils/windowsUsbImageLogic';
import {
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  type DesktopSecurityConfig,
} from '../utils/desktopBootSecurity';
import { OsImageBootOptionsCard } from './OsImageBootOptionsCard';
import windowsHeroImg from '../assets/images/windows_usb_hero_1798126661584.jpg';
import liveWallpaperImg from '../assets/images/linux_live_wallpaper_1798065755742.jpg';

export interface WindowsUsbBuilderPanelProps {
  versionName: string;
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  onMarkUsbBackupDone?: () => void;
}

type StudioSectionTab = 'live' | 'install' | 'flash';
type LiveStageMode = 'menu' | 'desktop';
type SnippetTab = 'bat' | 'writer' | 'env';

export function WindowsUsbBuilderPanel({
  versionName,
  captures,
  getWorkspaceSnapshotJson,
  onMarkUsbBackupDone,
}: WindowsUsbBuilderPanelProps) {
  const [config, setConfig] = useState<WindowsUsbBuildConfig>(() => ({
    ...DEFAULT_WINDOWS_USB_CONFIG,
  }));
  const [bootConfig, setBootConfig] = useState<DesktopSecurityConfig>(() => ({
    ...DEFAULT_DESKTOP_SECURITY_CONFIG,
  }));
  const [activeTab, setActiveTab] = useState<StudioSectionTab>('live');
  const [liveStage, setLiveStage] = useState<LiveStageMode>('menu');
  const [selectedEntryIndex, setSelectedEntryIndex] = useState<number>(0);
  const [selectedAppId, setSelectedAppId] = useState<string>('usb-live');
  const [installStepIndex, setInstallStepIndex] = useState<number>(0);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('bat');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);

  const [isBuildingImage, setIsBuildingImage] = useState(false);
  const [isBuildingKit, setIsBuildingKit] = useState(false);
  const [isBuildingBat, setIsBuildingBat] = useState(false);
  const [isBuildingWriter, setIsBuildingWriter] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'ok' | 'error';
    text: string;
    downloadUrl?: string;
    downloadFilename?: string;
    downloadBytes?: number;
  } | null>(null);

  const validation = useMemo(() => validateWindowsUsbConfig(config), [config]);
  const storagePlan = useMemo(
    () => computeWindowsUsbStoragePlan(config, captures.length),
    [config, captures.length]
  );
  const launchEntries = useMemo(
    () => getWindowsLaunchMenuEntries(config, versionName),
    [config, versionName]
  );
  const imgFilename = formatWindowsUsbImageFilename();
  const kitFilename = formatWindowsUsbKitFilename();
  const batFilename = formatWindowsUsbLauncherFilename();

  const batPreview = useMemo(
    () => generateWindowsLiveLauncherBat(config, versionName),
    [config, versionName]
  );
  const writerPreview = useMemo(
    () => generateWindowsWriteUsbPs1(config, versionName),
    [config, versionName]
  );
  const envPreview = useMemo(
    () => generateWindowsUsbEnv(config, versionName),
    [config, versionName]
  );
  const selectedApp =
    WINDOWS_LIVE_PREVIEW_APPS.find((a) => a.id === selectedAppId) ?? WINDOWS_LIVE_PREVIEW_APPS[0];

  const installSteps = useMemo(
    () => [
      {
        title: 'Copy PlatyPi OS Runtime from USB',
        summary: `Transfers platypi_system\\ and any saved USB data into ${config.installFolder}.`,
        command: `New-Item -ItemType Directory -Force "${config.installFolder}"`,
      },
      {
        title: 'Check Node.js Runtime',
        summary: 'Uses portable node.exe on USB or installs Node.js LTS via winget if absent.',
        command: 'winget install --id OpenJS.NodeJS.LTS -e',
      },
      {
        title: 'Optional Packet Tools (Skip Anytime)',
        summary: config.includeOptionalWingetTools
          ? 'Shows quick winget hints for Npcap and Wireshark without altering Windows.'
          : 'Skipped — strictly PlatyPi OS runtime.',
        command: 'winget install Insecure.Npcap WiresharkFoundation.Wireshark',
      },
      {
        title: 'Create Desktop & Start Menu Shortcuts',
        summary: `Adds PlatyPi OS shortcuts launching http://127.0.0.1:${config.appPort}.`,
        command: `powershell -ExecutionPolicy Bypass -File .\\INSTALL-PLATYPI-WINDOWS.ps1`,
      },
    ],
    [config.appPort, config.includeOptionalWingetTools, config.installFolder]
  );

  const updateField = <K extends keyof WindowsUsbBuildConfig>(
    key: K,
    value: WindowsUsbBuildConfig[K]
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
      text: `Building writable Windows USB image ${imgFilename}...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/windows-usb/build-image',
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
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Ready & verified: ${result.filename} (${formatDownloadSize(result.bytes)} compressed · 69 MB raw FAT32). Write to a USB stick with Rufus, balenaEtcher, or Raspberry Pi Imager, then double-click RUN-PLATYPI-LIVE.bat on Windows.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) onMarkUsbBackupDone();
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build Windows USB image.',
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
    setStatusMessage({ kind: 'info', text: `Packaging ${kitFilename} for any USB drive...` });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/windows-usb/build-kit',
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
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Ready & verified: ${result.filename} (${formatDownloadSize(result.bytes)}). Unzip directly onto any USB drive root and double-click RUN-PLATYPI-LIVE.bat.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build Windows USB kit.',
      });
    } finally {
      setIsBuildingKit(false);
    }
  };

  const handleDownloadBat = async () => {
    setIsBuildingBat(true);
    setStatusMessage({ kind: 'info', text: `Generating ${batFilename}...` });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/windows-usb/launcher-bat',
        batFilename,
        { config }
      );
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Saved ${result.filename} (${formatDownloadSize(result.bytes)}). Supports --persistent, --temp, --install, and --check.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate launcher.',
      });
    } finally {
      setIsBuildingBat(false);
    }
  };

  const handleDownloadWriter = async () => {
    setIsBuildingWriter(true);
    setStatusMessage({ kind: 'info', text: 'Generating Write-PlatyPi-USB.ps1 helper...' });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/windows-usb/writer-script',
        'Write-PlatyPi-USB.ps1',
        { config }
      );
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Saved Write-PlatyPi-USB.ps1 (${formatDownloadSize(result.bytes)}). Lists USB drives and walks through flashing with Rufus, balenaEtcher, or RPi Imager.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate writer helper.',
      });
    } finally {
      setIsBuildingWriter(false);
    }
  };

  const handleEntryAction = (idx: number) => {
    setSelectedEntryIndex(idx);
    const entry = launchEntries[idx];
    if (!entry) return;
    if (entry.mode === 'install') {
      setActiveTab('install');
      setInstallStepIndex(0);
    } else {
      setLiveStage('desktop');
      setSelectedAppId(
        entry.mode === 'live-temp' ? 'temp-mode' : entry.mode === 'check' ? 'check' : 'usb-live'
      );
    }
  };

  return (
    <div className="space-y-6" data-testid="windows-usb-studio">
      {/* HERO SPLIT */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cp-muted)]">
                <span>PlatyPi OS</span>
                <span aria-hidden="true">·</span>
                <span>Windows 10 / 11</span>
                <span aria-hidden="true">·</span>
                <span>Direct USB Launch</span>
              </div>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                PlatyPi OS writable USB image for Windows 10 &amp; 11.
              </h2>
              <p className="text-sm text-[var(--cp-muted)] max-w-xl leading-relaxed">
                Write this single image to a USB drive, plug it into any Windows 10 or 11 PC, and
                double-click <code className="font-mono text-xs text-[#5EEAD4]">RUN-PLATYPI-LIVE.bat</code>{' '}
                to launch PlatyPi OS straight from USB — or run the installer to place it cleanly on
                top of Windows without touching system files.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-300">Default launch option</div>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg"
                role="group"
                aria-label="Default Windows USB launch mode"
              >
                {(
                  [
                    ['live-persistent', 'Live + USB Save'],
                    ['live-temp', 'Zero-Trace Temp'],
                    ['install', 'Install to Windows'],
                  ] as Array<[WindowsLaunchDefaultMode, string]>
                ).map(([mode, label]) => {
                  const active = config.defaultLaunchMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateField('defaultLaunchMode', mode)}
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
                Works plug-and-play on FAT32 USB drives — Windows recognizes it immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isBuildingImage}
                onClick={() => void handleDownloadImage()}
                data-testid="btn-download-win-usb-img"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{isBuildingImage ? 'Building Image...' : 'Download Windows USB Image (.img.gz)'}</span>
              </button>

              <button
                type="button"
                disabled={isBuildingKit}
                onClick={() => void handleDownloadKit()}
                data-testid="btn-download-win-usb-kit"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Package className="w-4 h-4 text-[#5EEAD4]" />
                <span>{isBuildingKit ? 'Packaging...' : 'USB Kit (.zip)'}</span>
              </button>

              <button
                type="button"
                disabled={isBuildingBat}
                onClick={() => void handleDownloadBat()}
                data-testid="btn-download-win-usb-bat"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Terminal className="w-4 h-4 text-slate-300" />
                <span>{isBuildingBat ? 'Generating...' : 'Launcher (.bat)'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#090C10]">
            {!heroImgFailed ? (
              <img
                src={windowsHeroImg}
                alt="Brushed gunmetal USB flash drive beside a matte black Windows laptop on dark slate"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-8 bg-gradient-to-br from-[#0F172A] via-[#11161D] to-[#1A1310]">
                <Usb className="w-12 h-12 text-[#5EEAD4]" />
                <div className="text-sm font-semibold text-slate-200">Windows Writable USB</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/25 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-medium text-[#5EEAD4]">
                Plug-and-Play · Windows 10 &amp; 11
              </div>
              <div className="font-mono text-xs text-slate-200 mt-1 break-all tabular-nums">
                {imgFilename}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-6 md:px-8 py-4 border-t border-[var(--cp-border)] bg-[#0B0F14] text-xs">
          <div>
            <div className="text-slate-400">Host Support</div>
            <div className="font-semibold text-[#F8FAFC] mt-0.5">Windows 11 / 10 (x64)</div>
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
            <div className="text-slate-400">Safety Check</div>
            <div className="font-semibold mt-0.5 flex items-center gap-1.5">
              {validation.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400">Ready to write</span>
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

      {statusMessage && (
        <div
          role="status"
          data-testid="win-usb-download-status"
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
                data-testid="win-usb-inline-save-link"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Save {statusMessage.downloadFilename}</span>
              </a>
            )}
        </div>
      )}

      {/* TABS */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cp-border)] pb-3">
        <div
          role="tablist"
          aria-label="Windows USB workspace mode"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[var(--cp-border)] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'live'}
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
      </div>

      {activeTab === 'live' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#F8FAFC]">Windows Live Launch Preview</h3>
              <p className="text-xs text-[var(--cp-muted)] mt-0.5">
                Plug the USB into any Windows PC and run PlatyPi OS directly — no admin rights or
                OS changes required.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#0B0F14] border border-[var(--cp-border)] rounded-lg">
              <button
                type="button"
                onClick={() => setLiveStage('menu')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  liveStage === 'menu' ? 'bg-[#17202B] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                USB Launch Menu
              </button>
              <button
                type="button"
                onClick={() => setLiveStage('desktop')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  liveStage === 'desktop' ? 'bg-[#17202B] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Live Session Window
              </button>
            </div>
          </div>

          {liveStage === 'menu' ? (
            <div className="bg-[#070A0E] border border-[#24303D] rounded-xl p-6 md:p-8 font-mono space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1E293B] text-xs text-slate-400">
                <span>PlatyPi OS v{versionName} · Windows USB ({config.volumeLabel})</span>
                <span>E:\RUN-PLATYPI-LIVE.bat</span>
              </div>

              <div className="space-y-1.5">
                {launchEntries.map((entry) => {
                  const selected = selectedEntryIndex === entry.index;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedEntryIndex(entry.index)}
                      onDoubleClick={() => handleEntryAction(entry.index)}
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
                          ? 'Installs locally'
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
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEntryAction(selectedEntryIndex)}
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
            <div className="relative rounded-xl border border-[#24303D] overflow-hidden min-h-[400px] flex flex-col bg-[#090C10]">
              {!wallpaperFailed && (
                <img
                  src={liveWallpaperImg}
                  alt="Dark topographic PlatyPi OS backdrop"
                  referrerPolicy="no-referrer"
                  onError={() => setWallpaperFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-[#090C10]/55" />
              <div className="relative z-10 flex items-center justify-between gap-4 px-4 py-2 bg-[#090C10]/85 border-b border-white/10 text-xs text-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-semibold text-white whitespace-nowrap">PlatyPi OS Live View</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 truncate">Windows USB Drive (E:\)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('install')}
                  className="px-3 py-1 rounded bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Install to Windows
                </button>
              </div>

              <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 items-start">
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {WINDOWS_LIVE_PREVIEW_APPS.map((app) => {
                    const active = selectedAppId === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          if (app.id === 'installer') setActiveTab('install');
                          else setSelectedAppId(app.id);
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
                    <span className="font-mono text-slate-200">C:\Windows\System32\cmd.exe</span>
                    <button
                      type="button"
                      onClick={() => copyText('win-live-cmd', selectedApp.command)}
                      className="inline-flex items-center gap-1 text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'win-live-cmd' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === 'win-live-cmd' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-4 font-mono text-xs space-y-2.5 leading-relaxed">
                    <div className="text-[#5EEAD4]">&gt; {selectedApp.command}</div>
                    {selectedApp.sampleOutput.map((line, i) => (
                      <div key={i} className="text-slate-300">
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'install' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-[#F8FAFC]">
                Install PlatyPi OS onto Windows
              </h3>
              <p className="text-xs text-[var(--cp-muted)] mt-1">
                Right-click <code className="font-mono text-[#5EEAD4]">INSTALL-PLATYPI-WINDOWS.ps1</code>{' '}
                and choose <strong>Run with PowerShell</strong>. Windows system files stay intact,
                and <code className="font-mono text-slate-300">-Uninstall</code> removes it cleanly.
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
          </div>

          <div className="lg:col-span-5 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#5EEAD4]" />
              <h3 className="text-base font-semibold text-[#F8FAFC]">Windows Install Options</h3>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1.5">
                <span className="text-slate-300 font-medium">Install Folder</span>
                <input
                  type="text"
                  value={config.installFolder}
                  onChange={(e) => updateField('installFolder', e.target.value)}
                  className="w-full bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 font-mono text-slate-100"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-slate-300 font-medium">Local Port</span>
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
                    ['createDesktopShortcut', 'Create Desktop shortcut (PlatyPi OS)'],
                    ['createStartMenuShortcut', 'Create Start Menu shortcut'],
                    ['offerPortableNodeDownload', 'Include portable node.exe folder guidance'],
                    ['includeOptionalWingetTools', 'Include Npcap / Wireshark winget hints'],
                    ['includeWorkspaceSnapshot', 'Bundle current Gotchi & workspace snapshot'],
                    ['includeCapturesFolder', `Bundle saved captures (${captures.length})`],
                  ] as Array<[keyof WindowsUsbBuildConfig, string]>
                ).map(([key, label]) => (
                  <label key={key} className="flex items-start gap-2.5 cursor-pointer text-slate-200">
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
            </div>
          </div>
        </section>
      )}

      {activeTab === 'flash' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-[#F8FAFC]">Write Windows USB Image</h3>
              <p className="text-xs text-[var(--cp-muted)] mt-1">
                Write <span className="font-mono text-slate-200">{imgFilename}</span> directly to
                any 8 GB+ USB stick with Rufus, balenaEtcher, or Raspberry Pi Imager.
              </p>
            </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1E293B] text-xs">
              <label className="block space-y-1.5">
                <span className="text-slate-300 font-medium">USB Volume Label</span>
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

            <div className="pt-3 border-t border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
                  <span>PowerShell USB Helper</span>
                </div>
                <p className="mt-0.5">Lists attached USB drives and guides flashing safely.</p>
              </div>
              <button
                type="button"
                disabled={isBuildingWriter}
                onClick={() => void handleDownloadWriter()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>{isBuildingWriter ? 'Generating...' : 'Download Writer (.ps1)'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#11161D] border border-[var(--cp-border)] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#24303D] bg-[#0B0F14]">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['bat', 'LIVE.bat'],
                    ['writer', 'Write.ps1'],
                    ['env', 'win.env'],
                  ] as Array<[SnippetTab, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSnippetTab(id)}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                      snippetTab === id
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
                    `win-snip-${snippetTab}`,
                    snippetTab === 'bat'
                      ? batPreview
                      : snippetTab === 'writer'
                        ? writerPreview
                        : envPreview
                  )
                }
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                {copiedId === `win-snip-${snippetTab}` ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === `win-snip-${snippetTab}` ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-[400px] leading-relaxed">
              {snippetTab === 'bat'
                ? batPreview
                : snippetTab === 'writer'
                  ? writerPreview
                  : envPreview}
            </pre>
          </div>
        </section>
      )}

      <OsImageBootOptionsCard
        bootConfig={bootConfig}
        onChange={setBootConfig}
        platformLabel="Windows USB"
      />
    </div>
  );
}
