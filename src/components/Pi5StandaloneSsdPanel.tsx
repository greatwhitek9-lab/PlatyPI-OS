import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Monitor,
  Play,
  Search,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import {
  downloadFromPostEndpoint,
  formatDownloadSize,
} from '../utils/browserDownload';
import {
  formatPi5DirectImageFilename,
  PI5_APP_PORT,
  PI5_PRESETS,
  type Pi5BootMedia,
  type Pi5DisplayMode,
  type Pi5OsBuildConfig,
  validatePi5AccessConfig,
} from '../utils/pi5ImageBuilderLogic';
import {
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  type DesktopSecurityConfig,
} from '../utils/desktopBootSecurity';
import {
  collectAllHardwareDriverAssets,
  collectAllPi5StandaloneToolPackages,
  PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES,
} from '../utils/pi5FullStandaloneOsAssets';
import { PLATYPI_TOOL_CATALOG } from '../utils/platypiToolsAndA11y';
import { EXTERNAL_ADAPTER_DRIVERS } from '../utils/driverManagerEngine';
import { OsImageBootOptionsCard } from './OsImageBootOptionsCard';
import pi5SsdHeroImg from '../assets/images/pi5_ssd_hero_1798126662016.jpg';
import gotchiBootsplashImg from '../assets/images/gotchi_cyberpunk_bootsplash_1798324808144.jpg';

export interface Pi5StandaloneSsdPanelProps {
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  onMarkUsbBackupDone?: () => void;
  onReplayBootSplash?: () => void;
}

type StackInventoryTab = 'tools' | 'drivers' | 'ai' | 'boot';
type BootStagePreview = 1 | 2 | 3;

const AI_STACK_ITEMS = [
  {
    name: 'llama.cpp ARM64 (NEON / FP16)',
    path: '/opt/platypi/bin/llama-server',
    detail: 'Compiles ARM64 llama-server on Pi 5 for offline local GGUF inference.',
  },
  {
    name: 'Ollama ARM64 Agent Runtime',
    path: '/usr/local/bin/ollama',
    detail: 'Local model daemon for offline agentic workflows and CLI model switching.',
  },
  {
    name: 'Python AI Agent Virtual Environment',
    path: '/opt/platypi/ai-venv',
    detail: 'Pre-installs httpx, requests, numpy, pydantic, openai, anthropic, google-genai, litellm & scapy.',
  },
  {
    name: 'Hybrid Local/Cloud AI Router Daemon',
    path: 'platypi-ai-router.service',
    detail: 'Systemd unit managing /opt/platypi/platypi_router.py with automatic local/cloud failover.',
  },
  {
    name: 'Standby GGUF Vault Provisioner',
    path: '/usr/local/bin/platypi-install-models.sh',
    detail: 'Pulls Gemma 4 E4B, Qwen 3.5 27B/14B & Whisper weights on demand into /opt/platypi/models.',
  },
];

const BOOT_KIOSK_ITEMS = [
  {
    name: 'Two-Stage Plymouth Boot Theme (platypi-gotchi)',
    path: '/usr/share/plymouth/themes/platypi-gotchi',
    detail: 'Stage 1 displays the attached PlatyPi hexagonal emblem (/boot/firmware/splash.png), then cross-fades to Stage 2 animated cyber companion bootsplash.',
  },
  {
    name: 'Full-Screen Standalone Wayland Kiosk',
    path: 'platypi-kiosk.service',
    detail: 'Launches PlatyPi OS directly on TTY1 via cage/labwc + seatd + Chromium fullscreen kiosk (no desktop browser window chrome).',
  },
  {
    name: 'TTY1 Autologin & Graphical Boot Target',
    path: '/etc/systemd/system/getty@tty1.service.d/autologin.conf',
    detail: 'Boots silently (quiet splash logo.nologo vt.global_cursor_default=0) into graphical.target with zero manual login required.',
  },
  {
    name: 'Auto-Expanding Root Filesystem',
    path: 'platypi-resize-rootfs.service',
    detail: 'Expands the Linux ext4 root partition to 100% of any microSD card, USB 3.0 SSD, or PCIe NVMe SSD on first power-on.',
  },
  {
    name: 'Standalone Verification & Control CLI',
    path: '/usr/local/bin/platypi-os-verify.sh',
    detail: 'Run `platypi-ctl verify` to check Plymouth emblem, Wayland kiosk, AI router, hardware rules, Nmap, Wireshark, tshark, dumpcap, and Kali/Parrot binaries.',
  },
];

export function Pi5StandaloneSsdPanel({
  captures,
  getWorkspaceSnapshotJson,
  onMarkUsbBackupDone,
  onReplayBootSplash,
}: Pi5StandaloneSsdPanelProps) {
  const [config, setConfig] = useState<Pi5OsBuildConfig>(() => ({
    ...PI5_PRESETS['pi5-nvme-pro'].defaultConfig,
    bootMedia: 'microsd',
    enablePcieGen3: false,
    displayMode: 'touch2-auto',
    hostname: 'platypi',
  }));
  const [bootConfig, setBootConfig] = useState<DesktopSecurityConfig>(() => ({
    ...DEFAULT_DESKTOP_SECURITY_CONFIG,
  }));
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emblemPreviewFailed, setEmblemPreviewFailed] = useState(false);
  const [gotchiPreviewFailed, setGotchiPreviewFailed] = useState(false);
  const [activeBootPreviewStage, setActiveBootPreviewStage] = useState<BootStagePreview>(1);
  const [inventoryTab, setInventoryTab] = useState<StackInventoryTab>('tools');
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [isBuildingImage, setIsBuildingImage] = useState(false);
  const [isBuildingBaker, setIsBuildingBaker] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'ok' | 'error';
    text: string;
    downloadUrl?: string;
    downloadFilename?: string;
    downloadBytes?: number;
  } | null>(null);

  const toolsBundle = useMemo(() => collectAllPi5StandaloneToolPackages(), []);
  const driversBundle = useMemo(() => collectAllHardwareDriverAssets(), []);
  const validation = useMemo(() => validatePi5AccessConfig(config), [config]);
  const filename = useMemo(() => formatPi5DirectImageFilename(config), [config]);

  const targetMediaLabel =
    config.bootMedia === 'nvme'
      ? 'PCIe Gen 3 NVMe SSD'
      : config.bootMedia === 'usb-ssd'
        ? 'USB 3.0 SSD'
        : 'microSD Card';

  const ddCommand = useMemo(
    () =>
      `gzip -dc ${filename} | sudo dd of=${config.bootMedia === 'microsd' ? '/dev/mmcblk0' : '/dev/sdX'} bs=4M status=progress conv=fsync && sync`,
    [filename, config.bootMedia]
  );

  const normalizedQuery = inventoryQuery.trim().toLowerCase();

  const filteredTools = useMemo(() => {
    if (!normalizedQuery) return PLATYPI_TOOL_CATALOG;
    return PLATYPI_TOOL_CATALOG.filter((tool) => {
      const haystack = [
        tool.name,
        tool.category,
        tool.kaliEquivalent ?? '',
        ...tool.pi5AptPackages,
        ...(tool.parrotAptPackages ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const filteredDrivers = useMemo(() => {
    if (!normalizedQuery) return EXTERNAL_ADAPTER_DRIVERS;
    return EXTERNAL_ADAPTER_DRIVERS.filter((drv) => {
      const piSpec = drv.osSpecs['pi-os'];
      const kaliSpec = drv.osSpecs['kali-debian'];
      const haystack = [
        drv.name,
        drv.chipset,
        drv.category,
        ...drv.usbIds,
        ...(piSpec?.packages ?? []),
        ...(piSpec?.kernelModules ?? []),
        ...(kaliSpec?.packages ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const filteredAiItems = useMemo(() => {
    if (!normalizedQuery) return AI_STACK_ITEMS;
    return AI_STACK_ITEMS.filter((item) =>
      `${item.name} ${item.path} ${item.detail}`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredBootItems = useMemo(() => {
    if (!normalizedQuery) return BOOT_KIOSK_ITEMS;
    return BOOT_KIOSK_ITEMS.filter((item) =>
      `${item.name} ${item.path} ${item.detail}`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const setTargetMedia = (media: Pi5BootMedia) => {
    setConfig((prev) => ({
      ...prev,
      bootMedia: media,
      enablePcieGen3: media === 'nvme',
    }));
  };

  const setDisplayMode = (mode: Pi5DisplayMode) => {
    setConfig((prev) => ({ ...prev, displayMode: mode }));
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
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

  const handleDownloadStandaloneImage = async () => {
    if (!validation.valid) {
      setStatusMessage({ kind: 'error', text: validation.errors.join(' ') });
      return;
    }
    setIsBuildingImage(true);
    setStatusMessage({
      kind: 'info',
      text: `Building standalone Raspberry Pi 5 OS image (${filename}) with two-stage boot emblem, Wayland kiosk, all tools, drivers & AI scripts...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/build-direct-image',
        filename,
        buildPayload(),
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setStatusMessage({
              kind: 'info',
              text: `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
            });
          },
        }
      );
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Ready & verified: ${result.filename} (${formatDownloadSize(result.bytes)} compressed · MBR + FAT32 bootfs + auto-expand ext4 rootfs). Flash directly to your ${targetMediaLabel} using Raspberry Pi Imager or balenaEtcher, insert into Pi 5, and power on.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) onMarkUsbBackupDone();
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build Pi 5 standalone OS image.',
      });
    } finally {
      setIsBuildingImage(false);
    }
  };

  const handleDownloadBaker = async () => {
    if (!validation.valid) {
      setStatusMessage({ kind: 'error', text: validation.errors.join(' ') });
      return;
    }
    setIsBuildingBaker(true);
    setStatusMessage({
      kind: 'info',
      text: 'Generating full standalone Pi 5 ARM64 bare-metal OS baker script...',
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/standalone-baker',
        'build-platypi-standalone-os.sh',
        { config }
      );
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Saved build-platypi-standalone-os.sh (${formatDownloadSize(result.bytes)}). Run with sudo on Linux or WSL2 to bake a complete 6 GiB auto-expanding bare-metal ARM64 .img.xz for microSD, USB SSD, or NVMe.`,
        downloadUrl: result.objectUrl,
        downloadFilename: result.filename,
        downloadBytes: result.bytes,
      });
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to download baker script.',
      });
    } finally {
      setIsBuildingBaker(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="pi5-standalone-ssd-panel">
      {/* HERO SPLIT */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cp-muted)]">
                <span>Raspberry Pi 5 (BCM2712 arm64)</span>
                <span aria-hidden="true">·</span>
                <span>Standalone Operating System</span>
                <span aria-hidden="true">·</span>
                <span>Full-Screen Wayland Boot</span>
              </div>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                True standalone PlatyPi OS — flash to SD card or NVMe and power on.
              </h2>
              <p className="text-sm text-[var(--cp-muted)] max-w-xl leading-relaxed">
                Single direct-flash <code className="font-mono text-xs text-[#5EEAD4]">.img.gz</code>{' '}
                built as a complete Raspberry Pi 5 appliance. Boots straight into the PlatyPi startup
                emblem, transitions through the animated cyber bootsplash, and launches full-screen
                PlatyPi OS with all {toolsBundle.totalCatalogTools} Kali/Parrot/Pi 5 tools, Nmap,
                Wireshark, tshark, libpcap/dumpcap, all {driversBundle.totalAdapters} hardware
                drivers, and local AI agents.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-300">Target Pi 5 boot media</div>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg"
                role="group"
                aria-label="Raspberry Pi 5 boot media"
              >
                <button
                  type="button"
                  data-testid="pi5-media-microsd"
                  aria-pressed={config.bootMedia === 'microsd'}
                  onClick={() => setTargetMedia('microsd')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    config.bootMedia === 'microsd'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  microSD Card
                </button>
                <button
                  type="button"
                  data-testid="pi5-media-nvme"
                  aria-pressed={config.bootMedia === 'nvme'}
                  onClick={() => setTargetMedia('nvme')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    config.bootMedia === 'nvme'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  PCIe NVMe SSD (Gen 3)
                </button>
                <button
                  type="button"
                  data-testid="pi5-media-usb-ssd"
                  aria-pressed={config.bootMedia === 'usb-ssd'}
                  onClick={() => setTargetMedia('usb-ssd')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    config.bootMedia === 'usb-ssd'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  USB 3.0 SSD
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isBuildingImage}
                onClick={() => void handleDownloadStandaloneImage()}
                data-testid="btn-download-pi5-ssd-img"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {isBuildingImage
                    ? 'Building Standalone OS...'
                    : 'Download Pi 5 Standalone OS (.img.gz)'}
                </span>
              </button>

              <button
                type="button"
                disabled={isBuildingBaker}
                onClick={() => void handleDownloadBaker()}
                data-testid="btn-download-pi5-baker-sh"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Terminal className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                <span>{isBuildingBaker ? 'Generating...' : 'Bare-Metal Baker (.sh)'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#090C10]">
            {!heroImgFailed ? (
              <img
                src={pi5SsdHeroImg}
                alt="Raspberry Pi 5 anodized enclosure alongside NVMe SSD hardware"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-8 bg-gradient-to-br from-[#0F172A] via-[#11161D] to-[#1A1310]">
                <HardDrive className="w-12 h-12 text-[#5EEAD4]" />
                <div className="text-sm font-semibold text-slate-200">Pi 5 Standalone OS</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/30 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-medium text-[#5EEAD4]">
                Direct Flash · microSD, USB SSD &amp; NVMe
              </div>
              <div className="font-mono text-xs text-slate-200 mt-1 break-all tabular-nums">
                {filename}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-6 md:px-8 py-4 border-t border-[var(--cp-border)] bg-[#0B0F14] text-xs">
          <div>
            <div className="text-slate-400">Board Target</div>
            <div className="font-semibold text-[#F8FAFC] mt-0.5">Raspberry Pi 5 (arm64)</div>
          </div>
          <div>
            <div className="text-slate-400">Boot Media</div>
            <div className="font-semibold text-[#F8FAFC] mt-0.5">{targetMediaLabel}</div>
          </div>
          <div>
            <div className="text-slate-400">Bundled Stack</div>
            <div className="font-semibold text-[#5EEAD4] mt-0.5 tabular-nums">
              {toolsBundle.totalCatalogTools} Tools · {driversBundle.totalAdapters} Drivers · AI
            </div>
          </div>
          <div>
            <div className="text-slate-400">Image Check</div>
            <div className="font-semibold mt-0.5 flex items-center gap-1.5">
              {validation.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400">Ready to flash</span>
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
          data-testid="pi5-ssd-download-status"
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
                data-testid="pi5-ssd-inline-save-link"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Save {statusMessage.downloadFilename}</span>
              </a>
            )}
        </div>
      )}

      {/* TWO-STAGE STARTUP SEQUENCE PREVIEW */}
      <section
        data-testid="pi5-boot-sequence-preview"
        className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-[#F8FAFC]">
              Power-On Two-Stage Boot Sequence
            </h3>
            <p className="text-xs text-[var(--cp-muted)] mt-1">
              On Pi 5 power-on, firmware and Plymouth display the PlatyPi startup emblem first, then
              cross-fade into the animated cyber bootsplash before launching full-screen PlatyPi OS.
            </p>
          </div>
          {onReplayBootSplash && (
            <button
              type="button"
              data-testid="btn-preview-live-boot-sequence"
              onClick={onReplayBootSplash}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-[#5EEAD4] border border-[#24303D] transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span>Preview Live Boot Sequence</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setActiveBootPreviewStage(1)}
            aria-pressed={activeBootPreviewStage === 1}
            className={`text-left rounded-xl border overflow-hidden transition-colors bg-[#090D12] ${
              activeBootPreviewStage === 1
                ? 'border-[#14B8A6] ring-1 ring-inset ring-[#14B8A6]/40'
                : 'border-[#1E293B] hover:border-slate-600'
            }`}
          >
            <div className="h-36 bg-[#06090D] flex items-center justify-center p-4 border-b border-[#1E293B]">
              {!emblemPreviewFailed ? (
                <img
                  src="/pwa-512x512.png"
                  alt="Stage 1 PlatyPi hexagonal startup emblem"
                  onError={() => setEmblemPreviewFailed(true)}
                  className="h-28 w-28 object-contain"
                />
              ) : (
                <Cpu className="w-10 h-10 text-[#5EEAD4]" />
              )}
            </div>
            <div className="p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                01. Startup Emblem Splash
              </div>
              <div className="font-mono text-[11px] text-[#5EEAD4]">
                /boot/firmware/splash.png
              </div>
              <p className="text-[11px] text-slate-400">
                Displays the attached PlatyPi emblem immediately on power-on with rainbow splash and
                console text suppressed.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveBootPreviewStage(2)}
            aria-pressed={activeBootPreviewStage === 2}
            className={`text-left rounded-xl border overflow-hidden transition-colors bg-[#090D12] ${
              activeBootPreviewStage === 2
                ? 'border-[#14B8A6] ring-1 ring-inset ring-[#14B8A6]/40'
                : 'border-[#1E293B] hover:border-slate-600'
            }`}
          >
            <div className="h-36 bg-[#06090D] relative overflow-hidden border-b border-[#1E293B]">
              {!gotchiPreviewFailed ? (
                <img
                  src={gotchiBootsplashImg}
                  alt="Stage 2 animated cyber companion bootsplash"
                  onError={() => setGotchiPreviewFailed(true)}
                  className="w-full h-full object-cover opacity-85"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Monitor className="w-10 h-10 text-[#5EEAD4]" />
                </div>
              )}
            </div>
            <div className="p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                02. Animated Bootsplash Sequence
              </div>
              <div className="font-mono text-[11px] text-[#5EEAD4]">
                plymouth: platypi-gotchi
              </div>
              <p className="text-[11px] text-slate-400">
                Cross-fades smoothly into the animated cyber companion splash while hardware
                drivers, RF rules &amp; AI services initialize.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveBootPreviewStage(3)}
            aria-pressed={activeBootPreviewStage === 3}
            className={`text-left rounded-xl border overflow-hidden transition-colors bg-[#090D12] ${
              activeBootPreviewStage === 3
                ? 'border-[#14B8A6] ring-1 ring-inset ring-[#14B8A6]/40'
                : 'border-[#1E293B] hover:border-slate-600'
            }`}
          >
            <div className="h-36 bg-[#070B10] flex flex-col items-center justify-center gap-2 p-4 border-b border-[#1E293B]">
              <Monitor className="w-9 h-9 text-[#5EEAD4]" aria-hidden="true" />
              <div className="font-mono text-[11px] text-slate-200">
                cage / labwc · TTY1 · Fullscreen
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                http://127.0.0.1:{PI5_APP_PORT}/
              </div>
            </div>
            <div className="p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                03. Full-Screen Standalone OS
              </div>
              <div className="font-mono text-[11px] text-[#5EEAD4]">
                platypi-kiosk.service
              </div>
              <p className="text-[11px] text-slate-400">
                Launches PlatyPi OS edge-to-edge on HDMI or Pi Touch Display 2 with zero desktop
                browser framing or manual login.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* STANDALONE OS STACK INVENTORY */}
      <section
        data-testid="pi5-standalone-inventory"
        className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-[#F8FAFC]">
              Included Standalone Pi 5 OS Stack
            </h3>
            <p className="text-xs text-[var(--cp-muted)] mt-1">
              Every Kali, Parrot, and Pi 5 package, packet capture tool, external hardware driver,
              and local AI agent bundled into the standalone build.
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="pi5-inventory-search"
              value={inventoryQuery}
              onChange={(e) => setInventoryQuery(e.target.value)}
              placeholder="Filter tools, drivers, AI, or services..."
              aria-label="Filter standalone Pi 5 OS inventory"
              className="w-full bg-[#090D12] border border-[#24303D] focus:border-[#14B8A6] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Standalone Pi 5 OS stack sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg"
        >
          {(
            [
              {
                id: 'tools',
                label: `Tools & Capture (${toolsBundle.allUniquePackages.length})`,
                icon: Wrench,
              },
              {
                id: 'drivers',
                label: `Hardware Drivers (${driversBundle.totalAdapters})`,
                icon: Cpu,
              },
              {
                id: 'ai',
                label: `AI Agents (${AI_STACK_ITEMS.length})`,
                icon: Bot,
              },
              {
                id: 'boot',
                label: `Boot & Kiosk (${BOOT_KIOSK_ITEMS.length})`,
                icon: Monitor,
              },
            ] as Array<{
              id: StackInventoryTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((tab) => {
            const Icon = tab.icon;
            const active = inventoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`pi5-inventory-tab-${tab.id}`}
                aria-selected={active}
                onClick={() => setInventoryTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-[#14B8A6] text-[#042F2E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {inventoryTab === 'tools' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#1E293B] bg-[#0B0F14] p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#F8FAFC]">
                Packet Capture &amp; Network Recon Layer (Nmap · Wireshark · tshark · libpcap/dumpcap)
              </div>
              <p className="text-slate-400 leading-relaxed">
                Installs <span className="font-mono text-[#5EEAD4]">nmap</span>,{' '}
                <span className="font-mono text-[#5EEAD4]">wireshark</span>,{' '}
                <span className="font-mono text-[#5EEAD4]">tshark</span>,{' '}
                <span className="font-mono text-[#5EEAD4]">tcpdump</span>,{' '}
                <span className="font-mono text-[#5EEAD4]">libpcap0.8</span>, and configures
                non-root <span className="font-mono text-slate-200">dumpcap</span> capabilities for
                full Linux ARM64 capture parity. Npcap is Windows-only;{' '}
                <span className="font-mono text-slate-300">install_wireshark_npcap_win.bat</span> is
                bundled alongside <span className="font-mono text-slate-300">install_wireshark_pi5.sh</span>{' '}
                for cross-platform reference.
              </p>
              <div className="text-[11px] text-slate-400 tabular-nums">
                Zero-truncation arsenal: {toolsBundle.totalCatalogTools} catalog tools ·{' '}
                {toolsBundle.pi5AptPackages.length} Pi 5/Kali APT packages ·{' '}
                {toolsBundle.parrotAptPackages.length} Parrot APT packages ·{' '}
                {toolsBundle.coreStandalonePackages.length} core standalone OS packages.
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-[#1E293B] divide-y divide-[#1E293B] bg-[#090D12]">
              {filteredTools.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">
                  No catalog tools matched &ldquo;{inventoryQuery}&rdquo;.
                </div>
              ) : (
                filteredTools.map((tool) => (
                  <div
                    key={tool.id}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100">{tool.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {tool.category}
                        {tool.kaliEquivalent ? ` · Kali: ${tool.kaliEquivalent}` : ''}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-[#5EEAD4] sm:text-right break-all">
                      {Array.from(
                        new Set([...tool.pi5AptPackages, ...(tool.parrotAptPackages ?? [])])
                      ).join(', ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {inventoryTab === 'drivers' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#1E293B] bg-[#0B0F14] p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-[#F8FAFC]">
                Kernel Modules, SDR/NFC Blacklist &amp; Non-Root udev Rules
              </div>
              <p className="text-slate-400">
                Installs <span className="font-mono text-slate-200">99-platypi-hardware.rules</span>,{' '}
                <span className="font-mono text-slate-200">platypi-hardware-blacklist.conf</span> (
                {driversBundle.blacklistModules.length} blacklisted DVB/NFC modules), and boot-time
                autoload modules:{' '}
                <span className="font-mono text-[#5EEAD4]">
                  {PLATYPI_SAFE_BOOT_AUTOLOAD_MODULES.join(', ')}
                </span>
                .
              </p>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-[#1E293B] divide-y divide-[#1E293B] bg-[#090D12]">
              {filteredDrivers.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">
                  No hardware drivers matched &ldquo;{inventoryQuery}&rdquo;.
                </div>
              ) : (
                filteredDrivers.map((drv) => {
                  const piSpec = drv.osSpecs['pi-os'];
                  return (
                    <div
                      key={drv.id}
                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100">{drv.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {drv.chipset} · USB IDs: {drv.usbIds.join(', ')}
                        </div>
                      </div>
                      <div className="font-mono text-[11px] text-[#5EEAD4] sm:text-right break-all">
                        {(piSpec?.packages ?? []).join(', ') || 'kernel built-in'}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {inventoryTab === 'ai' && (
          <div className="rounded-lg border border-[#1E293B] divide-y divide-[#1E293B] bg-[#090D12]">
            {filteredAiItems.length === 0 ? (
              <div className="p-4 text-xs text-slate-400">
                No AI agent components matched &ldquo;{inventoryQuery}&rdquo;.
              </div>
            ) : (
              filteredAiItems.map((item) => (
                <div key={item.name} className="px-4 py-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{item.name}</span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">{item.path}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{item.detail}</p>
                </div>
              ))
            )}
          </div>
        )}

        {inventoryTab === 'boot' && (
          <div className="rounded-lg border border-[#1E293B] divide-y divide-[#1E293B] bg-[#090D12]">
            {filteredBootItems.length === 0 ? (
              <div className="p-4 text-xs text-slate-400">
                No boot or kiosk items matched &ldquo;{inventoryQuery}&rdquo;.
              </div>
            ) : (
              filteredBootItems.map((item) => (
                <div key={item.name} className="px-4 py-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{item.name}</span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">{item.path}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{item.detail}</p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* SIMPLE 3-STEP FLASH GUIDE + QUICK SETTINGS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-[#F8FAFC]">
              Flash to SD Card or NVMe in 3 Steps
            </h3>
            <p className="text-xs text-[var(--cp-muted)] mt-1">
              Insert the flashed drive, power on your Pi 5, and PlatyPi OS launches full-screen as a
              standalone operating system.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">
                01. Download the standalone Pi 5 OS image
              </div>
              <p className="text-slate-400 mt-1">
                Saves <span className="font-mono text-[#5EEAD4]">{filename}</span> with MBR + FAT32
                bootfs, two-stage boot splash emblem, auto-expanding rootfs, and full standalone OS
                provisioners.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">
                02. Write straight to your {targetMediaLabel}
              </div>
              <p className="text-slate-400 mt-1">
                Open <strong>Raspberry Pi Imager</strong> → Choose Device: <strong>Pi 5</strong> →
                Choose OS → <strong>Use custom</strong> → select{' '}
                <span className="font-mono text-slate-300">{filename}</span> → select your{' '}
                {targetMediaLabel} → Write.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">
                03. Insert drive &amp; power on Pi 5
              </div>
              <p className="text-slate-400 mt-1">
                Shows the PlatyPi startup emblem → animated cyber bootsplash → launches full-screen
                standalone PlatyPi OS on HDMI / Touch Display 2 (also reachable at{' '}
                <span className="font-mono text-[#5EEAD4]">
                  http://{config.hostname}.local:{PI5_APP_PORT}
                </span>{' '}
                or hotspot <span className="font-mono text-slate-300">10.42.0.1</span>).
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#070A0E] border border-[#1E293B] flex items-center justify-between gap-3">
            <code className="font-mono text-[11px] text-[#5EEAD4] break-all">{ddCommand}</code>
            <button
              type="button"
              onClick={() => copyText('pi5-dd', ddCommand)}
              className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              {copiedId === 'pi5-dd' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === 'pi5-dd' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
          <h3 className="text-base font-semibold text-[#F8FAFC]">Standalone Pi 5 Options</h3>
          <div className="space-y-4 text-xs">
            <label className="block space-y-1.5">
              <span className="text-slate-300 font-medium">Pi 5 Hostname</span>
              <input
                type="text"
                value={config.hostname}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    hostname: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                  }))
                }
                className="w-full bg-[#090D12] border border-[#24303D] rounded-lg px-3 py-2 font-mono text-slate-100"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-slate-300 font-medium block">Startup Display Mode</span>
              <div className="inline-flex flex-wrap gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg">
                {(
                  [
                    ['touch2-auto', 'Full-Screen Auto'],
                    ['hdmi-desktop', 'HDMI Full-Screen'],
                    ['headless', 'Headless'],
                  ] as Array<[Pi5DisplayMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDisplayMode(mode)}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.displayMode === mode
                        ? 'bg-[#14B8A6] text-[#042F2E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 space-y-2.5 border-t border-[#1E293B]">
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={config.enableHotspot}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, enableHotspot: e.target.checked }))
                  }
                  className="mt-0.5 rounded accent-[#14B8A6]"
                />
                <span>Enable built-in Wi-Fi Hotspot (10.42.0.1)</span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={config.enableUsbGadget}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, enableUsbGadget: e.target.checked }))
                  }
                  className="mt-0.5 rounded accent-[#14B8A6]"
                />
                <span>Enable USB-C Ethernet Gadget (10.55.0.1)</span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={config.includeWorkspaceSnapshot}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      includeWorkspaceSnapshot: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded accent-[#14B8A6]"
                />
                <span>Embed current Gotchi &amp; workspace snapshot</span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={config.includeCapturesFolder}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, includeCapturesFolder: e.target.checked }))
                  }
                  className="mt-0.5 rounded accent-[#14B8A6]"
                />
                <span>Embed saved captures ({captures.length})</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <OsImageBootOptionsCard
        bootConfig={bootConfig}
        onChange={setBootConfig}
        platformLabel="Pi 5 Standalone OS"
      />
    </div>
  );
}
