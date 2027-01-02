import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { DetectedUsbDrive } from '../utils/flashDriveBuilderLogic';
import { formatDownloadSize } from '../utils/browserDownload';
import {
  formatPi5DirectImageFilename,
  formatPi5KitFilename,
  generatePi5ConfigTxtSnippet,
  generatePi5FirstBootSh,
  generatePi5NetworkSetupSh,
  getPi5BrowserAccessUrls,
  PI5_AI_PACK_SPECS,
  PI5_BOOT_MEDIA_SPECS,
  PI5_PRESET_ORDER,
  PI5_PRESETS,
  type CustomPi5Profile,
  type Pi5AiPackId,
  type Pi5BootMedia,
  type Pi5DisplayMode,
  type Pi5HotspotBand,
  type Pi5OsBuildConfig,
  type Pi5PresetId,
  type Pi5RamTierGb,
  type Pi5StorageGb,
  type Pi5StoragePlan,
  type Pi5ValidationResult,
} from '../utils/pi5ImageBuilderLogic';
import type { Pi5SshRemoteConfig } from '../utils/pi5StandaloneOsAssets';
import type { Pi5ProvisionReceipt } from './Pi5QuickFlashView';
import { InlineVerifiedSaveLinks } from './VerifiedDownloadDock';

export interface Pi5CustomImageViewProps {
  config: Pi5OsBuildConfig;
  onSelectPreset: (presetId: Pi5PresetId) => void;
  onUpdateField: <K extends keyof Pi5OsBuildConfig>(key: K, value: Pi5OsBuildConfig[K]) => void;
  customDiffCount: number;
  onResetToPresetDefaults: () => void;
  validation: Pi5ValidationResult;
  storagePlan: Pi5StoragePlan;
  capturesCount: number;
  savedProfiles: CustomPi5Profile[];
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: CustomPi5Profile) => void;
  onDeleteProfile: (profileId: string) => void;
  isBuildingDirectImage: boolean;
  directImageStatus: string | null;
  onDownloadDirectImage: () => void;
  onDownloadStandaloneBaker: () => void;
  isBuildingKit: boolean;
  kitDownloadStatus: string | null;
  onDownloadKit: () => void;
  onDownloadImagerManifest: () => void;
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
  sshRemoteConfig?: Pi5SshRemoteConfig;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

type ConfigPreviewTab = 'config-txt' | 'network-sh' | 'firstrun-sh';

const DISPLAY_MODE_OPTIONS: Array<{ id: Pi5DisplayMode; label: string; detail: string }> = [
  { id: 'touch2-auto', label: 'Pi Touch 2 Auto (5" & 7")', detail: 'Auto-scales DSI panel' },
  { id: 'touch2-5', label: '5" Touch Display 2', detail: '1.35x HiDPI landscape' },
  { id: 'touch2-7', label: '7" Touch Display 2', detail: '1.0x native landscape' },
  { id: 'hdmi-desktop', label: 'Micro-HDMI Desktop', detail: '1080p/4K monitor' },
  { id: 'headless', label: 'Headless Appliance', detail: 'Browser-only via Wi-Fi / USB-C' },
];

export const Pi5CustomImageView: React.FC<Pi5CustomImageViewProps> = ({
  config,
  onSelectPreset,
  onUpdateField,
  customDiffCount,
  onResetToPresetDefaults,
  validation,
  storagePlan,
  capturesCount,
  savedProfiles,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  isBuildingDirectImage,
  directImageStatus,
  onDownloadDirectImage,
  onDownloadStandaloneBaker,
  isBuildingKit,
  kitDownloadStatus,
  onDownloadKit,
  onDownloadImagerManifest,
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
  onDirectProvision,
  sshRemoteConfig,
  copiedId,
  onCopy,
}) => {
  const [profileNameInput, setProfileNameInput] = useState('');
  const [showConfigInspector, setShowConfigInspector] = useState(false);
  const [previewTab, setPreviewTab] = useState<ConfigPreviewTab>('config-txt');
  const [outputTab, setOutputTab] = useState<'kit' | 'bootfs'>('kit');

  const urls = useMemo(() => getPi5BrowserAccessUrls(config), [config]);
  const directImageFilename = useMemo(() => formatPi5DirectImageFilename(config), [config]);
  const kitFilename = useMemo(() => formatPi5KitFilename(config), [config]);

  const previewContent = useMemo(() => {
    if (previewTab === 'config-txt') return generatePi5ConfigTxtSnippet(config);
    if (previewTab === 'network-sh') return generatePi5NetworkSetupSh(config);
    return generatePi5FirstBootSh(config, sshRemoteConfig);
  }, [config, previewTab, sshRemoteConfig]);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = profileNameInput.trim();
    if (!trimmed) return;
    onSaveProfile(trimmed);
    setProfileNameInput('');
  };

  return (
    <div className="space-y-6" data-testid="pi5-custom-builder-view">
      {/* BASE PRESET + SAVED PROFILES BAR */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span>Base Pi 5 Profile</span>
              <span aria-hidden="true">·</span>
              <span>
                {customDiffCount > 0
                  ? `${customDiffCount} custom override${customDiffCount === 1 ? '' : 's'} active`
                  : 'Using preset defaults'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {PI5_PRESET_ORDER.map((id) => {
                const spec = PI5_PRESETS[id];
                const active = config.presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectPreset(id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                        : 'bg-[#0B0F14] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {spec.name}
                  </button>
                );
              })}
              {customDiffCount > 0 && (
                <button
                  type="button"
                  onClick={onResetToPresetDefaults}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white border border-[#334155] bg-[#0B0F14] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveSubmit}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto"
          >
            <label className="sr-only" htmlFor="pi5-profile-name">
              Save custom Pi 5 profile name
            </label>
            <input
              id="pi5-profile-name"
              data-testid="pi5-profile-name-input"
              type="text"
              value={profileNameInput}
              onChange={(e) => setProfileNameInput(e.target.value)}
              placeholder="Save build profile (e.g. NVMe Field Rig)"
              maxLength={40}
              className="flex-1 min-w-0 sm:w-56 bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="submit"
              data-testid="pi5-save-profile-btn"
              disabled={!profileNameInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#16202C] border border-[#334155] hover:border-[#14B8A6] text-xs font-semibold text-slate-100 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Save Profile</span>
            </button>
          </form>
        </div>

        {savedProfiles.length > 0 && (
          <div
            data-testid="pi5-saved-profiles-list"
            className="pt-3 border-t border-[var(--cp-border)] flex flex-wrap items-center gap-2"
          >
            <span className="text-xs text-slate-400 mr-1">Saved Profiles:</span>
            {savedProfiles.map((prof) => (
              <div
                key={prof.id}
                className="inline-flex items-center rounded-lg border border-[#24303D] bg-[#0B0F14] overflow-hidden text-xs"
              >
                <button
                  type="button"
                  onClick={() => onLoadProfile(prof)}
                  className="px-2.5 py-1.5 text-slate-200 hover:bg-[#16202C] hover:text-white transition-colors whitespace-nowrap"
                >
                  {prof.name}
                  <span className="font-mono text-[11px] text-[#5EEAD4] ml-1.5">
                    · {PI5_BOOT_MEDIA_SPECS[prof.config.bootMedia].shortLabel}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete saved profile ${prof.name}`}
                  onClick={() => onDeleteProfile(prof.id)}
                  className="px-2 py-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 border-l border-[#1E293B]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* VALIDATION ERRORS / WARNINGS */}
      {(!validation.valid || validation.warnings.length > 0 || storagePlan.ramFitWarning) && (
        <div className="space-y-2" data-testid="pi5-validation-alerts">
          {validation.errors.map((err, i) => (
            <div
              key={i}
              role="alert"
              className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{err}</span>
            </div>
          ))}
          {storagePlan.ramFitWarning && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{storagePlan.ramFitWarning}</span>
            </div>
          )}
          {validation.warnings.map((warn, i) => (
            <div
              key={i}
              className="p-3 rounded-lg bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {/* MAIN TWO-COLUMN CUSTOMIZATION GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: HARDWARE, BOOT MEDIA & BROWSER ACCESS */}
        <div className="xl:col-span-6 space-y-6">
          {/* Hardware & Storage Card */}
          <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              1. Raspberry Pi 5 Hardware &amp; Boot Storage
            </h3>

            {/* RAM Tier */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-400">Pi 5 Board Memory</span>
              <div className="grid grid-cols-3 gap-2">
                {([4, 8, 16] as Pi5RamTierGb[]).map((ram) => (
                  <button
                    key={ram}
                    type="button"
                    data-testid={`pi5-ram-${ram}`}
                    onClick={() => onUpdateField('ramTierGb', ram)}
                    className={`py-2 px-3 rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors ${
                      config.ramTierGb === ram
                        ? 'bg-[#0F1B1D] border-[#14B8A6] text-[#5EEAD4]'
                        : 'bg-[#0B0F14] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {ram} GB RAM
                  </button>
                ))}
              </div>
            </div>

            {/* Boot Media */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-400">Boot Media Target</span>
              <div className="grid grid-cols-3 gap-2">
                {(['microsd', 'usb-ssd', 'nvme'] as Pi5BootMedia[]).map((media) => (
                  <button
                    key={media}
                    type="button"
                    data-testid={`pi5-custom-media-${media}`}
                    onClick={() => {
                      onUpdateField('bootMedia', media);
                      if (media === 'nvme') onUpdateField('enablePcieGen3', true);
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      config.bootMedia === media
                        ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                        : 'bg-[#0B0F14] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {PI5_BOOT_MEDIA_SPECS[media].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Storage Size + Live Gauge */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Storage Capacity</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {storagePlan.totalRequiredGb.toFixed(1)} GB / {storagePlan.usableStorageGb.toFixed(1)} GB usable ({storagePlan.usagePercent}%)
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([16, 32, 64, 128, 256] as Pi5StorageGb[]).map((gb) => (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => onUpdateField('storageGb', gb)}
                    className={`py-1.5 rounded-lg border text-xs font-mono tabular-nums transition-colors ${
                      config.storageGb === gb
                        ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E] font-bold'
                        : 'bg-[#0B0F14] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {gb} GB
                  </button>
                ))}
              </div>
              <div className="h-2 w-full rounded-full bg-[#090D12] overflow-hidden border border-[#1E293B]">
                <div
                  className={`h-full transition-all ${
                    !storagePlan.fitsStorage
                      ? 'bg-rose-500'
                      : storagePlan.lowHeadroomWarning
                        ? 'bg-amber-400'
                        : 'bg-[#14B8A6]'
                  }`}
                  style={{ width: `${storagePlan.usagePercent}%` }}
                />
              </div>
            </div>

            {/* PCIe Gen 3 + Display Mode */}
            <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer text-xs">
              <div>
                <div className="font-semibold text-slate-200">
                  Enable PCIe Gen 3 Speed (dtparam=pciex1_gen=3)
                </div>
                <div className="text-slate-400 mt-0.5">
                  Unlocks ~850 MB/s on compatible M.2 NVMe HAT+ drives
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.enablePcieGen3}
                onChange={(e) => onUpdateField('enablePcieGen3', e.target.checked)}
                className="h-4 w-4 accent-[#14B8A6]"
              />
            </label>

            <div className="space-y-1.5">
              <label htmlFor="pi5-display-mode" className="text-xs text-slate-400 block">
                Local Display &amp; Kiosk Profile
              </label>
              <select
                id="pi5-display-mode"
                value={config.displayMode}
                onChange={(e) => onUpdateField('displayMode', e.target.value as Pi5DisplayMode)}
                className="w-full bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              >
                {DISPLAY_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.detail}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Browser Access (Hotspot + USB-C Gadget) Card */}
          <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              2. Browser Access (Wi-Fi Hotspot &amp; USB-C Ethernet Gadget)
            </h3>

            <div className="space-y-1.5">
              <label htmlFor="pi5-hostname-input" className="text-xs text-slate-400 block">
                Pi 5 mDNS Hostname (reaches browser at <code className="font-mono text-[#5EEAD4]">{urls.mdnsUrl}</code>)
              </label>
              <input
                id="pi5-hostname-input"
                data-testid="pi5-hostname-input"
                type="text"
                value={config.hostname}
                onChange={(e) => onUpdateField('hostname', e.target.value)}
                placeholder="platypi"
                className="w-full bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>

            {/* Wi-Fi Hotspot Toggle + Fields */}
            <div className="p-3.5 rounded-xl bg-[#0B0F14] border border-[#1E293B] space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <Wifi className="w-4 h-4 text-[#14B8A6]" />
                  <span>Built-in Wi-Fi Hotspot ({config.hotspotIp}:3000)</span>
                </span>
                <input
                  type="checkbox"
                  checked={config.enableHotspot}
                  onChange={(e) => onUpdateField('enableHotspot', e.target.checked)}
                  className="h-4 w-4 accent-[#14B8A6]"
                />
              </label>

              {config.enableHotspot && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1E293B]">
                  <div>
                    <label htmlFor="pi5-hotspot-ssid" className="text-[11px] text-slate-400 block mb-1">
                      Hotspot SSID
                    </label>
                    <input
                      id="pi5-hotspot-ssid"
                      data-testid="pi5-hotspot-ssid-input"
                      type="text"
                      value={config.hotspotSsid}
                      onChange={(e) => onUpdateField('hotspotSsid', e.target.value)}
                      maxLength={32}
                      className="w-full bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pi5-hotspot-pass" className="text-[11px] text-slate-400 block mb-1">
                      WPA2 Passphrase (8–63 chars)
                    </label>
                    <input
                      id="pi5-hotspot-pass"
                      data-testid="pi5-hotspot-password-input"
                      type="text"
                      value={config.hotspotPassword}
                      onChange={(e) => onUpdateField('hotspotPassword', e.target.value)}
                      maxLength={63}
                      className="w-full bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">Wi-Fi Band</span>
                    <div className="inline-flex rounded-lg bg-[#090D12] border border-[#1E293B] p-0.5">
                      {(['5ghz', '2.4ghz'] as Pi5HotspotBand[]).map((band) => (
                        <button
                          key={band}
                          type="button"
                          onClick={() => onUpdateField('hotspotBand', band)}
                          className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                            config.hotspotBand === band
                              ? 'bg-[#14B8A6] text-[#042F2E] font-bold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {band === '5ghz' ? '5 GHz (Fast)' : '2.4 GHz (Range)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* USB-C Ethernet Gadget Toggle */}
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[#0B0F14] border border-[#1E293B] cursor-pointer">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <Cable className="w-4 h-4 text-[#38BDF8]" />
                  <span>USB-C Ethernet Gadget Mode ({config.usbGadgetIp}:3000)</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Enables <code className="font-mono text-slate-300">dwc2,dr_mode=peripheral</code>{' '}
                  + <code className="font-mono text-slate-300">g_ether</code> + DHCP on{' '}
                  <code className="font-mono text-slate-300">usb0</code> so any laptop or phone
                  plugged into USB-C opens PlatyPi immediately.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.enableUsbGadget}
                onChange={(e) => onUpdateField('enableUsbGadget', e.target.checked)}
                className="h-4 w-4 accent-[#14B8A6] mt-0.5"
              />
            </label>
          </section>
        </div>

        {/* RIGHT COLUMN: LOCAL AI, HARDWARE STACK, PAYLOAD TABLE & LIVE CONFIG PREVIEW */}
        <div className="xl:col-span-6 space-y-6">
          {/* Offline AI & Pi 5 Hardware Modules */}
          <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              3. Local AI Weights &amp; Pi 5 Hardware Modules
            </h3>

            <div className="space-y-2">
              {(['none', 'edge-3b', 'edge-4b', 'edge-4b-coder-7b'] as Pi5AiPackId[]).map((aiId) => {
                const spec = PI5_AI_PACK_SPECS[aiId];
                const active = config.aiPackId === aiId;
                return (
                  <button
                    key={aiId}
                    type="button"
                    data-testid={`pi5-ai-${aiId}`}
                    onClick={() => onUpdateField('aiPackId', aiId)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#0F1B1D] border-[#14B8A6]'
                        : 'bg-[#0B0F14] border-[#1E293B] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F8FAFC]">{spec.label}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[#5EEAD4] shrink-0">
                        {spec.minRamGb} GB+ RAM
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{spec.summary}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--cp-border)] text-xs">
              {(
                [
                  ['includeT114Meshtastic', 'Heltec T114 v2 / Meshtastic udev'],
                  ['includeSdrSpectrum', 'RTL-SDR & HackRF Spectrum Stack'],
                  ['includeWifiMonitorTools', 'USB Wi-Fi Adapter & tshark CLI'],
                  ['includeGpsGnss', 'USB GPS / GNSS (gpsd)'],
                  ['includeAndroidCompanionApk', 'Bundle Android PlatyPi.apk on Pi 5'],
                  ['includeWorkspaceSnapshot', 'Embed Live Workspace Snapshot'],
                  ['includeCapturesFolder', `Include Captures (${capturesCount} saved)`],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] cursor-pointer hover:border-[#334155]"
                >
                  <span className="text-slate-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config[key])}
                    onChange={(e) => onUpdateField(key, e.target.checked)}
                    className="h-4 w-4 accent-[#14B8A6]"
                  />
                </label>
              ))}
            </div>

            {/* Payload Storage Breakdown Table */}
            <div className="pt-3 border-t border-[var(--cp-border)]">
              <div className="text-xs font-semibold text-slate-300 mb-2">
                Storage Breakdown ({config.storageGb} GB {PI5_BOOT_MEDIA_SPECS[config.bootMedia].shortLabel})
              </div>
              <div className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-lg bg-[#0B0F14] text-xs">
                {storagePlan.groups.map((grp) => (
                  <div key={grp.id} className="px-3 py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200">{grp.label}</div>
                      <div className="text-[11px] text-slate-400 truncate">{grp.detail}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[#5EEAD4] shrink-0">
                      {grp.sizeGb.toFixed(2)} GB
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Unified Output Panel (Custom Imager Package vs Mounted Drive Converter) */}
          <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                4. Build Custom Pi 5 OS Package &amp; Manifest
              </h3>
              <div className="inline-flex rounded-lg bg-[#090D12] border border-[#1E293B] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setOutputTab('kit')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    outputTab === 'kit'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Custom Image &amp; Kit
                </button>
                <button
                  type="button"
                  onClick={() => setOutputTab('bootfs')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    outputTab === 'bootfs'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Inject Mounted bootfs
                </button>
              </div>
            </div>

            {outputTab === 'kit' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Packages your customized{' '}
                  <code className="font-mono text-[#5EEAD4]">.img.gz</code> disk image, Imager
                  manifest, and all-in-one kit with the full{' '}
                  <code className="font-mono text-[#5EEAD4]">platypi_system/</code> runtime, OpenSSH,
                  and pinned Kali (<code className="font-mono text-slate-200">kali-rolling</code>) +
                  Parrot (<code className="font-mono text-slate-200">lory</code>) tool repos—ready
                  for full usage with no separate bare-metal bake required.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="pi5-custom-download-direct-image-btn"
                    title={`Download ${directImageFilename}`}
                    disabled={isBuildingDirectImage || !validation.valid}
                    onClick={onDownloadDirectImage}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-45 transition-opacity max-w-full min-w-0"
                  >
                    {isBuildingDirectImage ? (
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">
                      {isBuildingDirectImage
                        ? 'Building Custom Pi 5 Image...'
                        : 'Download Custom Pi 5 Image (.img.gz)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="pi5-custom-download-kit-btn"
                    title={`Download ${kitFilename}`}
                    disabled={isBuildingKit || !validation.valid}
                    onClick={onDownloadKit}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 disabled:opacity-45 whitespace-nowrap"
                  >
                    {isBuildingKit ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    )}
                    <span>{isBuildingKit ? 'Building Kit...' : 'Full Pi 5 Kit (.zip)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDownloadImagerManifest}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 whitespace-nowrap"
                  >
                    <Cpu className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>Pi Imager Repo (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDownloadStandaloneBaker}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#334155] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-semibold text-slate-200 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>Optional Rootfs Script (.sh)</span>
                  </button>
                </div>
                {(directImageStatus || kitDownloadStatus) && (
                  <div className="p-2.5 rounded-lg bg-[#090D12] border border-[#1E293B] text-xs font-mono text-[#5EEAD4] space-y-2">
                    <div>{directImageStatus || kitDownloadStatus}</div>
                    <InlineVerifiedSaveLinks
                      filenames={[
                        directImageFilename,
                        kitFilename,
                        'platypi-pi5-imager.json',
                        'build-platypi-standalone-os.sh',
                      ]}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Mounted standard-flashed bootfs path (injects PlatyPiOS &amp; arms cmdline.txt)
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshDrives}
                    disabled={isScanningDrives}
                    className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white"
                  >
                    <RefreshCw className={`w-3 h-3 ${isScanningDrives ? 'animate-spin' : ''}`} />
                    <span>Scan</span>
                  </button>
                </div>
                {detectedDrives.length > 0 ? (
                  <div className="space-y-1.5">
                    {detectedDrives.map((drive) => (
                      <button
                        key={drive.mountPath}
                        type="button"
                        onClick={() => onMountPathChange(drive.mountPath)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex justify-between ${
                          mountPathInput === drive.mountPath
                            ? 'bg-[#0F1B1D] border-[#14B8A6] text-white'
                            : 'bg-[#0B0F14] border-[#1E293B] text-slate-300'
                        }`}
                      >
                        <span className="font-mono">{drive.mountPath}</span>
                        <span className="font-mono text-slate-400">{drive.label}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    {scanNote || 'Mount a flashed Pi 5 bootfs drive and enter its path below.'}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={mountPathInput}
                    onChange={(e) => onMountPathChange(e.target.value)}
                    placeholder="E:\ or /Volumes/bootfs"
                    className="flex-1 min-w-0 bg-[#090D12] border border-[#1E293B] rounded-lg px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                  />
                  <button
                    type="button"
                    disabled={isProvisioning || !mountPathInput.trim() || !validation.valid}
                    onClick={onDirectProvision}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    {isProvisioning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <HardDrive className="w-3.5 h-3.5" />
                    )}
                    <span>{isProvisioning ? 'Converting...' : 'Inject & Convert Mounted Drive'}</span>
                  </button>
                </div>
                {provisionProgressText && !provisionError && (
                  <div className="text-xs font-mono text-[#5EEAD4]">{provisionProgressText}</div>
                )}
                {provisionError && (
                  <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
                    {provisionError}
                  </div>
                )}
                {provisionReceipt && (
                  <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Wrote {provisionReceipt.filesWritten} files (
                      {formatDownloadSize(provisionReceipt.totalBytes)}) to{' '}
                      {provisionReceipt.targetDir}.
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Collapsible Live Generated Pi 5 Config Inspector */}
          <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5">
            <button
              type="button"
              data-testid="pi5-config-inspector-toggle"
              aria-expanded={showConfigInspector}
              onClick={() => setShowConfigInspector((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-200 hover:text-white"
            >
              <span>Inspect Generated Pi 5 Boot &amp; Network Files</span>
              <span className="inline-flex items-center gap-1 text-[#5EEAD4] whitespace-nowrap shrink-0">
                <span>{showConfigInspector ? 'Hide Preview' : 'Show Live Preview'}</span>
                {showConfigInspector ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showConfigInspector && (
              <div className="mt-4 pt-3 border-t border-[#1E293B] space-y-3" data-testid="pi5-config-preview-box">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex flex-wrap rounded-lg bg-[#090D12] border border-[#1E293B] p-0.5 text-xs">
                    {(
                      [
                        ['config-txt', 'config.txt'],
                        ['network-sh', 'platypi-pi5-network.sh'],
                        ['firstrun-sh', 'platypi-firstrun.sh'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPreviewTab(id)}
                        className={`px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                          previewTab === id
                            ? 'bg-[#14B8A6] text-[#042F2E] font-bold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopy(`preview-${previewTab}`, previewContent)}
                    className="inline-flex items-center gap-1 text-xs font-mono text-[#5EEAD4] hover:text-white"
                  >
                    {copiedId === `preview-${previewTab}` ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === `preview-${previewTab}` ? 'Copied' : 'Copy File'}</span>
                  </button>
                </div>

                <pre className="p-3 rounded-lg bg-[#090D12] border border-[#1E293B] text-[11px] font-mono text-slate-300 overflow-x-auto max-h-72 whitespace-pre-wrap break-words leading-relaxed">
                  <code>{previewContent}</code>
                </pre>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
