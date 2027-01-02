import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Terminal,
  Wifi,
} from 'lucide-react';
import type { DetectedUsbDrive } from '../utils/flashDriveBuilderLogic';
import { formatDownloadSize } from '../utils/browserDownload';
import {
  buildPi5OneShotInstallCommand,
  PI5_BOOTFS_BUNDLE_FILENAME,
  PI5_BUNDLED_FLASH_FILENAME,
  PI5_ONE_SHOT_FILENAME,
  type Pi5OneShotConfig,
} from '../utils/pi5OneShotInstaller';
import {
  formatPi5DirectImageFilename,
  formatPi5KitFilename,
  getPi5BrowserAccessUrls,
  type Pi5OsBuildConfig,
} from '../utils/pi5ImageBuilderLogic';
import type { Pi5SshRemoteConfig } from '../utils/pi5StandaloneOsAssets';
import { PiImagerGuideCard } from './PiImagerGuideCard';
import { Pi5ConnectHubCard } from './Pi5ConnectHubCard';
import { InlineVerifiedSaveLinks } from './VerifiedDownloadDock';

export interface Pi5ProvisionReceipt {
  targetDir: string;
  filesWritten: number;
  totalBytes: number;
  verifiedChecksums: number;
  checksumMismatches: string[];
  snapshotWritten: boolean;
  capturesWritten: number;
  builtVersion: string;
}

export interface Pi5QuickFlashViewProps {
  oneShotConfig: Pi5OneShotConfig;
  onUpdateOneShotConfig: (patch: Partial<Pi5OneShotConfig>) => void;
  isBuildingBundledFlash: boolean;
  bundledFlashStatus: string | null;
  onDownloadBundledFlash: () => void;
  isBuildingBootfsBundle: boolean;
  onDownloadBootfsBundle: () => void;
  onDirectProvisionAlongsidePios: () => void;
  isBuildingOneShot: boolean;
  oneShotStatus: string | null;
  onDownloadOneShot: () => void;

  config: Pi5OsBuildConfig;
  capturesCount: number;
  isBuildingDirectImage: boolean;
  directImageStatus: string | null;
  onDownloadDirectImage: () => void;
  onDownloadStandaloneBaker: () => void;
  isBuildingKit: boolean;
  kitDownloadStatus: string | null;
  onDownloadKit: () => void;
  onDownloadImagerManifest: () => void;
  isDownloadingApk: boolean;
  apkDownloadStatus: string | null;
  onDownloadAndroidApk: () => void;
  onDownloadAndroidKit: () => void;
  phoneLinkMode?: 'standalone-wifi' | 'linked-pi5-ssh';
  onOpenPi5SshLinkPopup?: (simulateOnline?: boolean) => void;
  sshRemoteConfig: Pi5SshRemoteConfig;
  onUpdateSshRemoteConfig: (patch: Partial<Pi5SshRemoteConfig>) => void;
  isDownloadingSshPack: boolean;
  sshPackStatus: string | null;
  onDownloadClientSshPack: () => void;
  detectedDrives: DetectedUsbDrive[];
  isScanningDrives: boolean;
  scanNote: string | null;
  onRefreshDrives: () => void;
  mountPathInput: string;
  onMountPathChange: (value: string) => void;
  isProvisioning: boolean;
  provisionProgressText: string | null;
  provisionError: string | null;
  provisionReceipt: Pi5ProvisionReceipt | null;
  onDirectProvision: () => void;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onOpenCustomBuilder: () => void;
}

export const Pi5QuickFlashView: React.FC<Pi5QuickFlashViewProps> = ({
  oneShotConfig,
  onUpdateOneShotConfig,
  isBuildingBundledFlash,
  bundledFlashStatus,
  onDownloadBundledFlash,
  isBuildingBootfsBundle,
  onDownloadBootfsBundle,
  onDirectProvisionAlongsidePios,
  isBuildingOneShot,
  oneShotStatus,
  onDownloadOneShot,
  config,
  capturesCount,
  isBuildingDirectImage,
  directImageStatus,
  onDownloadDirectImage,
  onDownloadStandaloneBaker,
  isBuildingKit,
  kitDownloadStatus,
  onDownloadKit,
  onDownloadImagerManifest,
  isDownloadingApk,
  apkDownloadStatus,
  onDownloadAndroidApk,
  onDownloadAndroidKit,
  phoneLinkMode = 'standalone-wifi',
  onOpenPi5SshLinkPopup,
  sshRemoteConfig,
  onUpdateSshRemoteConfig,
  isDownloadingSshPack,
  sshPackStatus,
  onDownloadClientSshPack,
  detectedDrives,
  isScanningDrives,
  scanNote,
  onRefreshDrives,
  mountPathInput,
  onMountPathChange,
  isProvisioning,
  provisionProgressText,
  provisionError,
  provisionReceipt,
  copiedId,
  onCopy,
  onOpenCustomBuilder,
}) => {
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const oneShotCommand = buildPi5OneShotInstallCommand(origin, oneShotConfig);
  const directImageFilename = formatPi5DirectImageFilename(config);
  const urls = getPi5BrowserAccessUrls(config);
  const hostLabel = oneShotConfig.keepExistingHostname
    ? 'raspberrypi.local'
    : `${oneShotConfig.hostname}.local`;

  const toggleWorkspaceCarryover = (checked: boolean) => {
    onUpdateOneShotConfig({
      includeWorkspaceSnapshot: checked,
      includeCapturesFolder: checked,
    });
  };

  return (
    <div className="space-y-5" data-testid="pi5-quick-flash-view">
      {/* PRIMARY WORKFLOW: CUSTOM PI 5 OS IMAGER (PI OS + PLATYPI OS + KALI & PARROT REPOS) */}
      <section
        data-testid="pi5-bundled-flash-hero"
        className="bg-[#11161D] border border-[#1E293B] rounded-xl p-5 md:p-6 space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-mono text-[#5EEAD4]">
              Custom Pi 5 OS Imager · No Separate Bare-Metal Bake Needed
            </div>
            <h3 className="text-lg md:text-xl font-bold text-[#F8FAFC] tracking-tight">
              Custom Raspberry Pi 5 OS Imager
            </h3>
            <p className="text-xs md:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Combines official 64-bit Raspberry Pi OS, PlatyPi OS, and safely pinned Kali Linux
              (<code className="font-mono text-slate-200">kali-rolling</code>) + Parrot OS (
              <code className="font-mono text-slate-200">lory</code>) tool repos into a single
              flash—ready for full usage on first boot without any separate bare-metal bake.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
            Pi OS 64-bit · Kali + Parrot Pin 100
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Option A: Single-File Custom Pi 5 OS Imager (.sh) */}
          <div className="lg:col-span-6 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 md:p-5 flex flex-col justify-between gap-3.5 min-w-0">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                  <Package className="w-4 h-4 text-[#14B8A6] shrink-0" />
                  <span>Option A · Custom Pi 5 OS Imager</span>
                </div>
                <span className="text-[11px] font-mono text-[#5EEAD4] truncate">
                  {PI5_BUNDLED_FLASH_FILENAME}
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Builds a complete Raspberry Pi 5 <code className="font-mono text-slate-200">.img.xz</code>{' '}
                (or flashes <code className="font-mono text-slate-200">--flash=/dev/sdX</code>) with
                PlatyPi OS, offline Node 22, and pinned Kali &amp; Parrot APT repos pre-wired.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="pi5-bundled-flash-download-btn"
                  disabled={isBuildingBundledFlash}
                  onClick={onDownloadBundledFlash}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                >
                  {isBuildingBundledFlash ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isBuildingBundledFlash
                      ? 'Packaging Imager...'
                      : 'Download Custom Pi 5 Imager (.sh)'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pi5-quick-download-manifest-btn"
                  onClick={onDownloadImagerManifest}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Pi Imager Repo (.json)</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono text-slate-400 bg-[#090D12] border border-[#1E293B] rounded-lg px-3 py-2 break-all">
                Linux / WSL2: <span className="text-slate-200">sudo bash ./{PI5_BUNDLED_FLASH_FILENAME}</span>
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">
                Supports <code className="font-mono text-slate-300">--desktop</code> (default),{' '}
                <code className="font-mono text-slate-300">--lite</code>, and{' '}
                <code className="font-mono text-slate-300">--flash=/dev/sdX</code>. No bare-metal bake required.
              </div>
            </div>
          </div>

          {/* Option B: Flashed Standard Pi OS in Raspberry Pi Imager? Bundle onto bootfs */}
          <div className="lg:col-span-6 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 md:p-5 flex flex-col justify-between gap-3.5 min-w-0">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                  <HardDrive className="w-4 h-4 text-[#14B8A6] shrink-0" />
                  <span>Option B · Using Raspberry Pi Imager? Bundle onto bootfs</span>
                </div>
                <button
                  type="button"
                  onClick={onRefreshDrives}
                  disabled={isScanningDrives}
                  className="inline-flex items-center gap-1 text-[11px] text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${isScanningDrives ? 'animate-spin' : ''}`} />
                  <span>Scan Drives</span>
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Flash Raspberry Pi OS (64-bit) in Imager with your Wi-Fi &amp; user settings. Before
                ejecting, bundle PlatyPi onto <code className="font-mono text-slate-200">bootfs</code>{' '}
                below — or grab the Windows/macOS ZIP helper.
              </p>

              {detectedDrives.length > 0 ? (
                <div className="space-y-1.5">
                  {detectedDrives.map((drive) => (
                    <button
                      key={drive.mountPath}
                      type="button"
                      onClick={() => onMountPathChange(drive.mountPath)}
                      className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs flex justify-between gap-2 ${
                        mountPathInput === drive.mountPath
                          ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                          : 'bg-[#090D12] border-[#1E293B] text-slate-300'
                      }`}
                    >
                      <span className="font-mono truncate">{drive.mountPath}</span>
                      <span className="font-mono text-slate-400 shrink-0">{drive.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Enter a mounted Pi OS <code className="font-mono text-slate-300">bootfs</code> path
                  below (e.g. <code className="font-mono text-slate-300">E:\</code> or{' '}
                  <code className="font-mono text-slate-300">/Volumes/bootfs</code>), or download
                  the Windows/macOS Bootfs Bundle ZIP.
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <label className="sr-only" htmlFor="pi5-bootfs-path">
                  bootfs mount path
                </label>
                <input
                  id="pi5-bootfs-path"
                  type="text"
                  value={mountPathInput}
                  onChange={(e) => onMountPathChange(e.target.value)}
                  placeholder="E:\ or /Volumes/bootfs"
                  className="flex-1 min-w-0 bg-[#090D12] border border-[#1E293B] rounded-lg px-3 py-2 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#14B8A6]"
                />
                <button
                  type="button"
                  data-testid="pi5-inject-alongside-btn"
                  disabled={isProvisioning || !mountPathInput.trim()}
                  onClick={onDirectProvisionAlongsidePios}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#14B8A6]/60 bg-[#16202C] text-[#5EEAD4] hover:bg-[#14B8A6] hover:text-[#042F2E] text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
                >
                  {isProvisioning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5" />
                  )}
                  <span>{isProvisioning ? 'Bundling...' : 'Bundle onto bootfs'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E293B]">
              <button
                type="button"
                data-testid="pi5-bootfs-bundle-download-btn"
                disabled={isBuildingBootfsBundle}
                onClick={onDownloadBootfsBundle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-[#F8FAFC] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {isBuildingBootfsBundle ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                )}
                <span>
                  {isBuildingBootfsBundle
                    ? 'Packaging Bundle...'
                    : `Download Bootfs Bundle (.zip)`}
                </span>
              </button>
              <span className="text-[11px] font-mono text-slate-400">
                Win/Mac helper: {PI5_BOOTFS_BUNDLE_FILENAME}
              </span>
            </div>
          </div>
        </div>

        {bundledFlashStatus && (
          <div
            data-testid="pi5-bundled-flash-status"
            className="p-2.5 rounded-lg bg-[#090D12] border border-[#14B8A6]/40 text-xs font-mono text-[#5EEAD4] space-y-2"
          >
            <div>{bundledFlashStatus}</div>
            <InlineVerifiedSaveLinks
              filenames={[
                PI5_BUNDLED_FLASH_FILENAME,
                PI5_BOOTFS_BUNDLE_FILENAME,
                'platypi-pi5-imager.json',
              ]}
            />
          </div>
        )}
        {provisionProgressText && !provisionError && (
          <div className="text-xs font-mono text-[#5EEAD4]">{provisionProgressText}</div>
        )}
        {provisionError && (
          <div
            role="alert"
            className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
            <span>{provisionError}</span>
          </div>
        )}
        {provisionReceipt && (
          <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Bundled {provisionReceipt.filesWritten} files (
              {formatDownloadSize(provisionReceipt.totalBytes)}) onto {provisionReceipt.targetDir}.
            </span>
          </div>
        )}

        {/* SHARED CLEAN INSTALL OPTIONS + KALI & PARROT TOOL REPOS */}
        <div className="pt-3 border-t border-[#1E293B] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200">
              Imager &amp; Tool Repository Options (Applies to Custom Imager, bootfs &amp; One-Shot)
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              APT Priority 100 pinning keeps Pi OS core safe
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-kali"
                checked={oneShotConfig.enableKaliToolRepo}
                onChange={(e) =>
                  onUpdateOneShotConfig({ enableKaliToolRepo: e.target.checked })
                }
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">
                  Kali Linux Repo (<code className="font-mono text-[#5EEAD4]">kali-rolling</code>)
                </div>
                <div className="text-[11px] text-slate-400">
                  Signed ARM64 repo for Wi-Fi, SDR &amp; net tools
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-parrot"
                checked={oneShotConfig.enableParrotToolRepo}
                onChange={(e) =>
                  onUpdateOneShotConfig({ enableParrotToolRepo: e.target.checked })
                }
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">
                  Parrot OS Repo (<code className="font-mono text-[#5EEAD4]">lory</code>)
                </div>
                <div className="text-[11px] text-slate-400">
                  Signed ARM64 repo for DFIR, anonymity &amp; forensics
                </div>
              </div>
            </label>

            <div className="p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] space-y-1">
              <label
                htmlFor="pi5-tool-profile-select"
                className="block font-semibold text-[#F8FAFC]"
              >
                Kali / Parrot Tool Pack
              </label>
              <select
                id="pi5-tool-profile-select"
                data-testid="pi5-oneshot-tool-profile"
                value={oneShotConfig.kaliParrotToolProfile}
                onChange={(e) =>
                  onUpdateOneShotConfig({
                    kaliParrotToolProfile: e.target.value as Pi5OneShotConfig['kaliParrotToolProfile'],
                  })
                }
                className="w-full bg-[#090D12] border border-[#1E293B] rounded-md px-2 py-1 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="essential-rf-net">Essential RF &amp; Net Pack (nmap, aircrack, rtl-sdr)</option>
                <option value="full-arsenal">Full Kali + Parrot Arsenal (bettercap, kismet, radare2)</option>
                <option value="repos-only">Repos Only (install via platypi-ctl on demand)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-desktop"
                checked={oneShotConfig.installDesktopShortcut}
                onChange={(e) =>
                  onUpdateOneShotConfig({ installDesktopShortcut: e.target.checked })
                }
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">Pi OS Desktop Icon</div>
                <div className="text-[11px] text-slate-400">
                  Adds app menu &amp; Desktop shortcut
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-kiosk"
                checked={oneShotConfig.enableAutostartKiosk}
                onChange={(e) =>
                  onUpdateOneShotConfig({ enableAutostartKiosk: e.target.checked })
                }
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">Auto-Launch on Login</div>
                <div className="text-[11px] text-slate-400">
                  Opens Chromium cockpit after Pi OS boots
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-hotspot"
                checked={oneShotConfig.enableHotspotAndUsbGadget}
                onChange={(e) =>
                  onUpdateOneShotConfig({ enableHotspotAndUsbGadget: e.target.checked })
                }
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">Field Hotspot &amp; USB-C</div>
                <div className="text-[11px] text-slate-400">
                  Off by default to keep Pi Wi-Fi intact
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]">
              <input
                type="checkbox"
                data-testid="pi5-oneshot-opt-snapshot"
                checked={
                  oneShotConfig.includeWorkspaceSnapshot && oneShotConfig.includeCapturesFolder
                }
                onChange={(e) => toggleWorkspaceCarryover(e.target.checked)}
                className="mt-0.5 rounded border-[#334155] bg-[#090D12] accent-[#14B8A6]"
              />
              <div>
                <div className="font-semibold text-[#F8FAFC]">Carry Snapshot &amp; Captures</div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Includes {capturesCount} capture{capturesCount === 1 ? '' : 's'}
                </div>
              </div>
            </label>
          </div>
        </div>
      </section>

      {/* SECTION 2: ALREADY RUNNING RASPBERRY PI OS? ONE-SHOT INSTALL */}
      <section
        data-testid="pi5-oneshot-hero"
        className="bg-[#11161D] border border-[#1E293B] rounded-xl p-5 md:p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-mono text-[#5EEAD4]">
              Pi 5 Already Running Raspberry Pi OS · Non-Destructive
            </div>
            <h4 className="text-base font-bold text-[#F8FAFC]">
              One-Shot Install onto an Existing Raspberry Pi OS
            </h4>
          </div>
          <div className="text-xs font-mono text-slate-400">
            Uninstall anytime: sudo platypi-ctl uninstall
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                <Terminal className="w-4 h-4 text-[#14B8A6] shrink-0" />
                <span>Paste One Command on Your Pi 5 (Online)</span>
              </div>
              <button
                type="button"
                data-testid="pi5-oneshot-copy-cmd"
                onClick={() => onCopy('pi5-oneshot-cmd', oneShotCommand)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#16202C] border border-[#334155] hover:border-[#14B8A6] text-xs font-semibold text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedId === 'pi5-oneshot-cmd' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'pi5-oneshot-cmd' ? 'Copied' : 'Copy Command'}</span>
              </button>
            </div>

            <div
              data-testid="pi5-oneshot-command-box"
              className="p-3 rounded-lg bg-[#090D12] border border-[#1E293B] font-mono text-xs text-[#E2E8F0] select-all leading-relaxed"
            >
              <code className="break-all">{oneShotCommand}</code>
            </div>

            <div className="text-[11px] text-slate-400">
              Auto-elevates <code className="font-mono text-slate-300">sudo</code>, installs Node 22
              if missing, configures Heltec T114 / SDR udev + Touch Display 2, and starts{' '}
              <code className="font-mono text-slate-300">platypi.service</code>.
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between gap-3 min-w-0">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F8FAFC]">Offline Single-File (.sh)</span>
                <span className="text-[11px] font-mono text-[#5EEAD4] truncate">
                  {PI5_ONE_SHOT_FILENAME}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Copy onto a USB stick for a Pi 5 with no Wi-Fi and run{' '}
                <code className="font-mono text-slate-200">bash ./{PI5_ONE_SHOT_FILENAME}</code>.
              </p>
              <button
                type="button"
                data-testid="pi5-oneshot-download-btn"
                disabled={isBuildingOneShot}
                onClick={onDownloadOneShot}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-[#14B8A6]/60 bg-[#16202C] hover:bg-[#14B8A6] hover:text-[#042F2E] text-xs font-bold text-[#5EEAD4] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {isBuildingOneShot ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isBuildingOneShot
                    ? 'Packaging One-Shot Installer...'
                    : 'Download Offline One-Shot (.sh)'}
                </span>
              </button>
            </div>

            {oneShotStatus && (
              <div
                data-testid="pi5-oneshot-status"
                className="p-2.5 rounded-lg bg-[#090D12] border border-[#14B8A6]/40 text-xs font-mono text-[#5EEAD4] space-y-2"
              >
                <div>{oneShotStatus}</div>
                <InlineVerifiedSaveLinks filenames={[PI5_ONE_SHOT_FILENAME]} />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 3: ACCESS & ANDROID COMPANION */}
      <section
        data-testid="pi5-browser-access-section"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
      >
        <div className="lg:col-span-6 bg-[#11161D] border border-[#1E293B] rounded-xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F8FAFC]">
              Open PlatyPi OS After Pi 5 Boots
            </h4>
            <span className="text-xs font-mono text-[#5EEAD4] tabular-nums">
              Port {oneShotConfig.appPort}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">On the Pi 5 Desktop / Touch 2</div>
                <div className="font-mono font-semibold text-[#F8FAFC] truncate">
                  http://localhost:{oneShotConfig.appPort}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onCopy('pi5-local-url', `http://localhost:${oneShotConfig.appPort}`)
                }
                className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white font-mono text-[11px] whitespace-nowrap shrink-0"
              >
                {copiedId === 'pi5-local-url' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedId === 'pi5-local-url' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">
                  From any laptop or phone on the same Wi-Fi / LAN
                </div>
                <div className="font-mono font-semibold text-[#5EEAD4] truncate">
                  http://{hostLabel}:{oneShotConfig.appPort}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onCopy('pi5-mdns-url', `http://${hostLabel}:${oneShotConfig.appPort}`)
                }
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-mono text-[11px] whitespace-nowrap shrink-0"
              >
                {copiedId === 'pi5-mdns-url' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedId === 'pi5-mdns-url' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] font-mono text-slate-400">
            Pi 5 CLI: <span className="text-slate-200">platypi-ctl repos</span> ·{' '}
            <span className="text-slate-200">install-kali-tools</span> ·{' '}
            <span className="text-slate-200">install-parrot-tools</span>
          </div>
        </div>

        {/* Maintained Single Universal Android Companion APK */}
        <div
          data-testid="pi5-android-apk-card"
          className="lg:col-span-6 bg-[#11161D] border border-[#1E293B] rounded-xl p-4 md:p-5 flex flex-col justify-between gap-3.5"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#14B8A6] shrink-0" />
                <h4 className="text-sm font-bold text-[#F8FAFC]">
                  Android Phone Companion (PlatyPi.apk)
                </h4>
              </div>
              <span className="text-[11px] font-mono text-[#5EEAD4]">
                {phoneLinkMode === 'linked-pi5-ssh' ? 'Linked to Pi 5' : 'Standalone + Auto-Link'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Runs 100% standalone on Android using your phone&apos;s Wi-Fi and auto-links to your
              Raspberry Pi 5 over SSH at{' '}
              <code className="font-mono text-slate-200">{hostLabel}:{oneShotConfig.appPort}</code>{' '}
              or <code className="font-mono text-slate-200">{urls.hotspotUrl.replace('http://', '')}</code>{' '}
              after flashing with Raspberry Pi Imager.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="pi5-download-android-apk"
              disabled={isDownloadingApk}
              onClick={onDownloadAndroidApk}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
            >
              {isDownloadingApk ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isDownloadingApk ? 'Packaging APK...' : 'Download PlatyPi.apk'}</span>
            </button>

            {onOpenPi5SshLinkPopup && (
              <button
                type="button"
                data-testid="pi5-preview-ssh-popup-btn"
                onClick={() => onOpenPi5SshLinkPopup(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#14B8A6]/45 bg-[#0B2A27] hover:bg-[#0E3632] text-xs font-semibold text-[#5EEAD4] transition-colors whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Pi 5 SSH Link Pop-Up</span>
              </button>
            )}

            <button
              type="button"
              data-testid="pi5-download-android-kit"
              onClick={onDownloadAndroidKit}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>APK Studio Kit (.zip)</span>
            </button>
          </div>

          {apkDownloadStatus && (
            <div
              data-testid="pi5-android-apk-status"
              className="p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B] text-xs font-mono text-[#5EEAD4] space-y-2"
            >
              <div>{apkDownloadStatus}</div>
              <InlineVerifiedSaveLinks
                filenames={['PlatyPi.apk', 'PlatyPi-Android-APK-Kit.zip']}
              />
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3B: THOROUGH RASPBERRY PI IMAGER (PI FLASHER) GUIDE */}
      <PiImagerGuideCard
        config={config}
        oneShotConfig={oneShotConfig}
        copiedId={copiedId}
        onCopy={onCopy}
        onDownloadBootfsBundle={onDownloadBootfsBundle}
        onDownloadImagerManifest={onDownloadImagerManifest}
      />

      {/* SECTION 4: COLLAPSIBLE ADVANCED TOOLS (OFFLINE IMAGE, KIT & SSH TUNNELS) */}
      <section className="bg-[#11161D] border border-[#1E293B] rounded-xl p-4 md:p-5">
        <button
          type="button"
          data-testid="pi5-advanced-drawer-toggle"
          aria-expanded={showAdvancedDrawer}
          onClick={() => setShowAdvancedDrawer((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <div>
            <div className="text-sm font-semibold text-[#F8FAFC]">
              Optional Offline Image (.img.gz), Kit (.zip) &amp; Remote SSH Tunnels
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Custom Pi 5 Imager above needs no separate bare-metal bake; expand for raw artifacts &amp; SSH keys
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EEAD4] whitespace-nowrap shrink-0">
            <span>{showAdvancedDrawer ? 'Hide Advanced Tools' : 'Show Advanced Tools'}</span>
            {showAdvancedDrawer ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {showAdvancedDrawer && (
          <div className="mt-5 pt-5 border-t border-[#1E293B] space-y-5">
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#F8FAFC]">
                  Optional Custom Hardware Profile &amp; Offline Disk Artifacts
                </div>
                <button
                  type="button"
                  data-testid="pi5-open-custom-builder-btn"
                  onClick={onOpenCustomBuilder}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EEAD4] hover:text-white whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Open Custom Profile</span>
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Download standalone FAT32 <code className="font-mono text-slate-300">.img.gz</code>{' '}
                overlays, full multi-OS kits, or optional CI/WSL2 Debian rootfs scripts when needed.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="pi5-download-direct-image"
                  title={`Download ${directImageFilename}`}
                  disabled={isBuildingDirectImage}
                  onClick={onDownloadDirectImage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
                >
                  {isBuildingDirectImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  )}
                  <span>
                    {isBuildingDirectImage ? 'Building .img.gz...' : 'Direct Image (.img.gz)'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pi5-quick-download-kit"
                  disabled={isBuildingKit}
                  onClick={onDownloadKit}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>{isBuildingKit ? 'Packaging...' : 'Full Pi 5 Kit (.zip)'}</span>
                </button>
                <button
                  type="button"
                  data-testid="pi5-download-standalone-baker"
                  onClick={onDownloadStandaloneBaker}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#334155] bg-[#11161D] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Optional Rootfs Script (.sh)</span>
                </button>
              </div>
              {(directImageStatus || kitDownloadStatus) && (
                <div
                  data-testid="pi5-kit-download-status"
                  className="p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B] text-xs font-mono text-[#5EEAD4] space-y-2"
                >
                  <div>{directImageStatus || kitDownloadStatus}</div>
                  <InlineVerifiedSaveLinks
                    filenames={[
                      directImageFilename,
                      formatPi5KitFilename(config),
                      'build-platypi-standalone-os.sh',
                      'platypi-pi5-imager.json',
                    ]}
                  />
                </div>
              )}
            </div>

            <Pi5ConnectHubCard
              config={config}
              sshConfig={sshRemoteConfig}
              onUpdateSshConfig={onUpdateSshRemoteConfig}
              isDownloadingSshPack={isDownloadingSshPack}
              sshPackStatus={sshPackStatus}
              onDownloadClientSshPack={onDownloadClientSshPack}
              copiedId={copiedId}
              onCopy={onCopy}
            />
          </div>
        )}
      </section>
    </div>
  );
};
