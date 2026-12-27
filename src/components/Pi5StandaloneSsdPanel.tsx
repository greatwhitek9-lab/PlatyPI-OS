import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  HardDrive,
  Terminal,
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
  type Pi5OsBuildConfig,
  validatePi5AccessConfig,
} from '../utils/pi5ImageBuilderLogic';
import {
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  type DesktopSecurityConfig,
} from '../utils/desktopBootSecurity';
import { OsImageBootOptionsCard } from './OsImageBootOptionsCard';
import pi5SsdHeroImg from '../assets/images/pi5_ssd_hero_1798126662016.jpg';

export interface Pi5StandaloneSsdPanelProps {
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  onMarkUsbBackupDone?: () => void;
}

export function Pi5StandaloneSsdPanel({
  captures,
  getWorkspaceSnapshotJson,
  onMarkUsbBackupDone,
}: Pi5StandaloneSsdPanelProps) {
  const [config, setConfig] = useState<Pi5OsBuildConfig>(() => ({
    ...PI5_PRESETS['pi5-nvme-pro'].defaultConfig,
    bootMedia: 'nvme',
    enablePcieGen3: true,
    hostname: 'platypi',
  }));
  const [bootConfig, setBootConfig] = useState<DesktopSecurityConfig>(() => ({
    ...DEFAULT_DESKTOP_SECURITY_CONFIG,
  }));
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isBuildingImage, setIsBuildingImage] = useState(false);
  const [isBuildingBaker, setIsBuildingBaker] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'ok' | 'error';
    text: string;
  } | null>(null);

  const validation = useMemo(() => validatePi5AccessConfig(config), [config]);
  const filename = useMemo(() => formatPi5DirectImageFilename(config), [config]);
  const ddCommand = useMemo(
    () => `gzip -dc ${filename} | sudo dd of=/dev/sdX bs=4M status=progress conv=fsync && sync`,
    [filename]
  );

  const setSsdMedia = (media: Pi5BootMedia) => {
    setConfig((prev) => ({
      ...prev,
      bootMedia: media,
      enablePcieGen3: media === 'nvme',
    }));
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

  const handleDownloadSsdImage = async () => {
    if (!validation.valid) {
      setStatusMessage({ kind: 'error', text: validation.errors.join(' ') });
      return;
    }
    setIsBuildingImage(true);
    setStatusMessage({
      kind: 'info',
      text: `Building standalone Raspberry Pi 5 SSD image (${filename})...`,
    });
    try {
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/build-direct-image',
        filename,
        buildPayload()
      );
      if (!result.ok) throw new Error(result.error);
      setStatusMessage({
        kind: 'ok',
        text: `Downloaded ${result.filename} (${formatDownloadSize(result.bytes)} compressed · 69 MB MBR + FAT32 bootfs + auto-expand ext4 rootfs). Write directly to your SSD using Raspberry Pi Imager or balenaEtcher, attach to Pi 5, and power on.`,
      });
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) onMarkUsbBackupDone();
    } catch (err: unknown) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to build Pi 5 SSD image.',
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
      text: 'Generating standalone Pi 5 ARM64 bare-metal baker script...',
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
        text: `Saved build-platypi-standalone-os.sh (${formatDownloadSize(result.bytes)}). Run with sudo on Linux or WSL2 to bake a full bare-metal ARM64 SSD image.`,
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
                <span>Raspberry Pi 5</span>
                <span aria-hidden="true">·</span>
                <span>Standalone OS Image</span>
                <span aria-hidden="true">·</span>
                <span>Direct Write to SSD</span>
              </div>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                One standalone Pi 5 image — write straight to SSD.
              </h2>
              <p className="text-sm text-[var(--cp-muted)] max-w-xl leading-relaxed">
                Single direct-flash <code className="font-mono text-xs text-[#5EEAD4]">.img.gz</code>{' '}
                built for Raspberry Pi 5 (BCM2712 arm64). Pre-configured with auto-expanding rootfs,
                SSH, mDNS (<code className="font-mono text-xs text-slate-200">{config.hostname}.local</code>),
                Wi-Fi Hotspot, USB-C gadget networking, and passive RF udev rules.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-300">Target SSD connection</div>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-lg"
                role="group"
                aria-label="Raspberry Pi 5 SSD interface"
              >
                <button
                  type="button"
                  onClick={() => setSsdMedia('nvme')}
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
                  onClick={() => setSsdMedia('usb-ssd')}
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
                onClick={() => void handleDownloadSsdImage()}
                data-testid="btn-download-pi5-ssd-img"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isBuildingImage ? 'Building SSD Image...' : 'Download Pi 5 SSD Image (.img.gz)'}
                </span>
              </button>

              <button
                type="button"
                disabled={isBuildingBaker}
                onClick={() => void handleDownloadBaker()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1E293B] text-slate-100 border border-[#24303D] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Terminal className="w-4 h-4 text-[#5EEAD4]" />
                <span>{isBuildingBaker ? 'Generating...' : 'Bare-Metal Baker (.sh)'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#090C10]">
            {!heroImgFailed ? (
              <img
                src={pi5SsdHeroImg}
                alt="Matte black M.2 NVMe SSD enclosure beside an anodized Raspberry Pi 5 case on dark slate"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-8 bg-gradient-to-br from-[#0F172A] via-[#11161D] to-[#1A1310]">
                <HardDrive className="w-12 h-12 text-[#5EEAD4]" />
                <div className="text-sm font-semibold text-slate-200">Pi 5 Standalone SSD Image</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/25 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-medium text-[#5EEAD4]">
                Direct Write · No Raspberry Pi OS Step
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
            <div className="text-slate-400">SSD Interface</div>
            <div className="font-semibold text-[#F8FAFC] mt-0.5">
              {config.bootMedia === 'nvme' ? 'PCIe Gen 3 NVMe' : 'USB 3.0 SSD'}
            </div>
          </div>
          <div>
            <div className="text-slate-400">First-Boot Address</div>
            <div className="font-mono font-semibold text-[#5EEAD4] mt-0.5">
              http://{config.hostname}.local:{PI5_APP_PORT}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Image Check</div>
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
          className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
            statusMessage.kind === 'ok'
              ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
              : statusMessage.kind === 'error'
                ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                : 'bg-slate-900/70 border-[#24303D] text-slate-200'
          }`}
        >
          {statusMessage.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : statusMessage.kind === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <Download className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{statusMessage.text}</span>
        </div>
      )}

      {/* SIMPLE 3-STEP WRITE GUIDE + QUICK SETTINGS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-[#F8FAFC]">Write to SSD in 3 Steps</h3>
            <p className="text-xs text-[var(--cp-muted)] mt-1">
              One standalone image — no layering, no second installer pass required.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">01. Download the single SSD image</div>
              <p className="text-slate-400 mt-1">
                Saves <span className="font-mono text-[#5EEAD4]">{filename}</span> with MBR +
                FAT32 bootfs and an auto-expanding Linux root partition.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">
                02. Flash straight onto your SSD
              </div>
              <p className="text-slate-400 mt-1">
                Open <strong>Raspberry Pi Imager</strong> → Choose OS → <strong>Use custom</strong> →
                select <span className="font-mono text-slate-300">{filename}</span> → pick your SSD →
                Write (or use balenaEtcher / <span className="font-mono text-slate-300">dd</span>).
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1E293B]">
              <div className="font-semibold text-[#F8FAFC]">03. Attach SSD &amp; power on Pi 5</div>
              <p className="text-slate-400 mt-1">
                Rootfs expands automatically on first boot. Open{' '}
                <span className="font-mono text-[#5EEAD4]">http://{config.hostname}.local:{PI5_APP_PORT}</span>{' '}
                or connect over SSH / hotspot <span className="font-mono text-slate-300">10.42.0.1</span>.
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
          <h3 className="text-base font-semibold text-[#F8FAFC]">Image Options</h3>
          <div className="space-y-3 text-xs">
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

            <div className="pt-2 space-y-2.5 border-t border-[#1E293B]">
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={config.enableHotspot}
                  onChange={(e) => setConfig((prev) => ({ ...prev, enableHotspot: e.target.checked }))}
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
                    setConfig((prev) => ({ ...prev, includeWorkspaceSnapshot: e.target.checked }))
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
        platformLabel="Pi 5 SSD"
      />
    </div>
  );
}
