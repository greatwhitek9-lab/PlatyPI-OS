import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FolderTree,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Trash2,
  Usb,
} from 'lucide-react';
import { formatDownloadSize } from '../utils/browserDownload';
import {
  PLATYPI_EDITION_ORDER,
  PLATYPI_EDITIONS,
  type PlatyPiEditionId,
  type PlatyPiEditionSpec,
} from '../utils/editionBundlesLogic';
import {
  AI_PACK_META,
  CAPACITY_TIER_META,
  computeCapacityUsagePercent,
  formatCustomBundleFilename,
  type CustomUsbProfile,
  type DetectedUsbDrive,
  type FlashDriveAiPackId,
  type FlashDriveCapacityTier,
  type FlashDrivePlanSummary,
  type FlashDriveProvisionOptions,
} from '../utils/flashDriveBuilderLogic';
import type {
  UsbHostOs,
  UsbRootTreeNode,
  VentoyCreationStep,
} from '../utils/ventoyUsbWorkflowLogic';
import type { ProvisionReceiptSummary } from './UsbQuickCreateView';

export interface FolderManifestSummary {
  editionId: PlatyPiEditionId;
  name: string;
  folderName: string;
  zipFilename: string;
  versionName: string;
  fileCount: number;
  totalBytes: number;
  materializedOnDisk: boolean;
  materializedPath: string;
  sections: Array<{
    section: string;
    label: string;
    fileCount: number;
    totalBytes: number;
    sampleFiles: string[];
  }>;
}

export interface UsbCustomBuilderViewProps {
  selectedEdition: PlatyPiEditionId;
  activeEdition: PlatyPiEditionSpec;
  onSelectBaseEdition: (editionId: PlatyPiEditionId) => void;
  options: FlashDriveProvisionOptions;
  onUpdateOption: <K extends keyof FlashDriveProvisionOptions>(
    key: K,
    value: FlashDriveProvisionOptions[K]
  ) => void;
  customDiffCount: number;
  onResetToBaseDefaults: () => void;
  plan: FlashDrivePlanSummary;
  capturesCount: number;
  savedProfiles: CustomUsbProfile[];
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: CustomUsbProfile) => void;
  onDeleteProfile: (profileId: string) => void;
  isBuildingCustomZip: boolean;
  customZipStatus: string | null;
  onDownloadCustomZip: () => void;
  onDownloadOneShotScript: (target: 'ps1' | 'sh') => void;
  isBuildingOverlay: boolean;
  overlayStatus: string | null;
  onDownloadOverlayZip: () => void;
  detectedDrives: DetectedUsbDrive[];
  isScanningDrives: boolean;
  scanNote: string | null;
  onRefreshDrives: () => void;
  mountPathInput: string;
  onMountPathChange: (val: string) => void;
  isProvisioning: boolean;
  provisionProgressText: string | null;
  provisionError: string | null;
  provisionReceipt: ProvisionReceiptSummary | null;
  onDirectProvision: () => void;
  folderManifest: FolderManifestSummary | null;
  loadingManifest: boolean;
  materializingScope: PlatyPiEditionId | 'all' | null;
  materializeStatus: string | null;
  onMaterializeVariantFolders: (scope: PlatyPiEditionId | 'all') => void;
  usbTreePreview: UsbRootTreeNode[];
  ventoyHostOs: UsbHostOs;
  onChangeVentoyHostOs: (os: UsbHostOs) => void;
  ventoySteps: VentoyCreationStep[];
  completedVentoySteps: Record<string, boolean>;
  onToggleVentoyStep: (id: string) => void;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

type CustomOutputTab = 'bundle' | 'direct' | 'disk';

export function UsbCustomBuilderView({
  selectedEdition,
  activeEdition,
  onSelectBaseEdition,
  options,
  onUpdateOption,
  customDiffCount,
  onResetToBaseDefaults,
  plan,
  capturesCount,
  savedProfiles,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  isBuildingCustomZip,
  customZipStatus,
  onDownloadCustomZip,
  onDownloadOneShotScript,
  isBuildingOverlay,
  overlayStatus,
  onDownloadOverlayZip,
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
  folderManifest,
  loadingManifest,
  materializingScope,
  materializeStatus,
  onMaterializeVariantFolders,
  usbTreePreview,
  ventoyHostOs,
  onChangeVentoyHostOs,
  ventoySteps,
  completedVentoySteps,
  onToggleVentoyStep,
  copiedId,
  onCopy,
}: UsbCustomBuilderViewProps) {
  const [outputTab, setOutputTab] = useState<CustomOutputTab>('bundle');
  const [profileNameInput, setProfileNameInput] = useState('');
  const [showLayoutDrawer, setShowLayoutDrawer] = useState(false);
  const [showVentoyDrawer, setShowVentoyDrawer] = useState(false);

  const usagePct = computeCapacityUsagePercent(plan);
  const customFilename = formatCustomBundleFilename(options.targetLabel);
  const ventoyCheckedCount = ventoySteps.filter((s) => completedVentoySteps[s.id]).length;

  const handleSaveProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = profileNameInput.trim();
    if (!trimmed) return;
    onSaveProfile(trimmed);
    setProfileNameInput('');
  };

  return (
    <div className="space-y-6" data-testid="usb-custom-builder-view">
      {/* BASE TEMPLATE & SAVED CUSTOM PROFILES BAR */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-bold text-[#F8FAFC]">
              Custom USB Drive Configuration
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Start from any base tier, then customize capacity, volume label, AI model vault,
              kits, and embedded workspace data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div
              role="group"
              aria-label="Choose starting base variant"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B1016] border border-[#1E293B] rounded-lg max-w-full"
            >
              {PLATYPI_EDITION_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`custom-base-${id}`}
                  onClick={() => onSelectBaseEdition(id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selectedEdition === id
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {PLATYPI_EDITIONS[id].name}
                </button>
              ))}
            </div>

            {customDiffCount > 0 && (
              <button
                type="button"
                data-testid="custom-reset-defaults-btn"
                onClick={onResetToBaseDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#16202C] border border-[#2D3F53] text-slate-200 hover:text-white whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset ({customDiffCount} change{customDiffCount === 1 ? '' : 's'})</span>
              </button>
            )}
          </div>
        </div>

        {/* Saved Custom Profiles (Save & Reload Reusable Builds) */}
        <div className="pt-4 border-t border-[var(--cp-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
            <span className="inline-flex items-center gap-1.5 text-slate-400 shrink-0">
              <Bookmark className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Saved Profiles:</span>
            </span>
            {savedProfiles.length === 0 ? (
              <span className="text-slate-500">None saved yet — save your current mix on the right.</span>
            ) : (
              savedProfiles.map((prof) => (
                <div
                  key={prof.id}
                  data-testid={`saved-usb-profile-${prof.id}`}
                  className="inline-flex items-center rounded-lg border border-[#243244] bg-[#0D1218] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onLoadProfile(prof)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-white hover:bg-[#16202C] transition-colors whitespace-nowrap"
                    title={`Load ${prof.name} (${prof.options.targetLabel} · ${CAPACITY_TIER_META[prof.options.capacityTier].rawGb} GB)`}
                  >
                    {prof.name}
                    <span className="font-mono text-[10px] text-slate-400 ml-1.5">
                      {CAPACITY_TIER_META[prof.options.capacityTier].rawGb}G
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProfile(prof.id)}
                    aria-label={`Delete saved profile ${prof.name}`}
                    className="px-1.5 py-1 text-slate-500 hover:text-red-400 hover:bg-[#16202C] border-l border-[#243244] transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSaveProfileSubmit} className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <label htmlFor="custom-profile-name" className="sr-only">
              Custom USB profile name
            </label>
            <input
              id="custom-profile-name"
              data-testid="custom-profile-name-input"
              type="text"
              value={profileNameInput}
              maxLength={36}
              onChange={(e) => setProfileNameInput(e.target.value)}
              placeholder="Name this build (e.g. Field 32GB)"
              className="flex-1 sm:flex-none sm:w-52 min-w-0 px-3 py-1.5 text-xs bg-[#0D1218] border border-[#1E293B] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="submit"
              data-testid="save-custom-profile-btn"
              disabled={!profileNameInput.trim()}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#16202C] border border-[#2D3F53] text-[#5EEAD4] hover:text-white disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              Save Profile
            </button>
          </form>
        </div>
      </section>

      {/* TWO-COLUMN CUSTOM CONFIGURATION MATRIX */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Capacity, Label, Meter & Offline AI Tier */}
        <div className="lg:col-span-6 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-bold text-[#F8FAFC]">Drive Capacity &amp; Volume Label</h4>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                ~{plan.totalEstimatedGb.toFixed(1)} / {plan.usableCapacityGb.toFixed(1)} GB
              </span>
            </div>

            {/* Visual Storage Usage Meter */}
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#090D12] border border-[#1E293B] overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    plan.fitsSelectedCapacity ? 'bg-[#14B8A6]' : 'bg-amber-400'
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>
                  Core {plan.baseSoftwareMb} MB · AI {plan.aiModelReservationGb} GB
                </span>
                <span className={plan.fitsSelectedCapacity ? 'text-emerald-400' : 'text-amber-400'}>
                  {plan.fitsSelectedCapacity ? `${usagePct}% used · Fits cleanly` : 'Exceeds usable space'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['16gb', '32gb', '64gb', '128gb-plus'] as FlashDriveCapacityTier[]).map((tier) => {
                const meta = CAPACITY_TIER_META[tier];
                const active = options.capacityTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    data-testid={`custom-capacity-${tier}`}
                    onClick={() => onUpdateOption('capacityTier', tier)}
                    className={`p-2.5 text-left rounded-lg border text-xs transition-colors ${
                      active
                        ? 'bg-[#0B2A27] border-[#14B8A6] text-white'
                        : 'bg-[#0D1218] border-[#1E293B] text-slate-300 hover:border-[#38BDF8]'
                    }`}
                  >
                    <div className="font-mono font-semibold">
                      {meta.rawGb >= 128 ? '128 GB+' : `${meta.rawGb} GB`}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      ~{meta.usableGb.toFixed(1)} GB
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <label htmlFor="custom-volume-label" className="text-xs text-slate-300 block">
                USB Volume Label (uppercase, up to 11 characters)
              </label>
              <input
                id="custom-volume-label"
                data-testid="custom-volume-label-input"
                type="text"
                value={options.targetLabel}
                maxLength={11}
                onChange={(e) =>
                  onUpdateOption(
                    'targetLabel',
                    e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                  )
                }
                placeholder="VENTOY"
                className="w-full px-3 py-2 text-xs font-mono bg-[#0D1218] border border-[#1E293B] rounded-lg text-white focus:outline-none focus:border-[#14B8A6]"
              />
            </div>
          </div>

          {/* Offline AI Tier Selection */}
          <div className="pt-4 border-t border-[var(--cp-border)] space-y-2.5">
            <h4 className="text-sm font-bold text-[#F8FAFC]">Offline Local AI Model Tier</h4>
            <div className="space-y-2">
              {(['none', 'edge-4b', 'hybrid-14b', 'hybrid-27b'] as FlashDriveAiPackId[]).map((id) => {
                const meta = AI_PACK_META[id];
                const active = options.aiPackId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`custom-ai-${id}`}
                    onClick={() => onUpdateOption('aiPackId', id)}
                    className={`w-full p-3 text-left rounded-lg border text-xs transition-colors ${
                      active
                        ? 'bg-[#0B2A27] border-[#14B8A6] text-white'
                        : 'bg-[#0D1218] border-[#1E293B] text-slate-300 hover:border-[#38BDF8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>{meta.shortLabel}</span>
                      <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
                        {meta.sizeGb > 0 ? `+${meta.sizeGb.toFixed(1)} GB` : '0 GB'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Granular Kits & Live Payload Breakdown */}
        <div className="lg:col-span-6 bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-bold text-[#F8FAFC]">Components, Kits &amp; Embedded Data</h4>
              <span className="text-xs text-slate-400">Toggle exactly what ships on your drive</span>
            </div>

            <div className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#0D1218]">
              {(
                [
                  [
                    'includeOfflineApk',
                    'Offline Android APK (PlatyPi.apk)',
                    '100% local Android installer for USB-C OTG deployment',
                  ],
                  [
                    'includePiSdKit',
                    'Raspberry Pi 4 / 5 Bootable SD Kit',
                    'Pi Imager overlay scripts and arm64 kiosk manifest',
                  ],
                  [
                    'includeAndroidKit',
                    'Android Gradle / Capacitor Source Kit',
                    'Full source kit for custom local APK builds',
                  ],
                  [
                    'includeWiresharkDrivers',
                    'Wireshark / Npcap Scripts & 3D Assets',
                    'External adapter helpers, Npcap setup, and 3D companion models',
                  ],
                  [
                    'includeVentoyIgnoreConfig',
                    'Clean Ventoy Boot Menu (.ventoyignore)',
                    'Keeps Ventoy boot menu strictly limited to your ISOs/ folder',
                  ],
                  [
                    'includeWorkspaceSnapshot',
                    'Embed Live Workspace Snapshot',
                    'Saves current companions, XP, settings, and layouts to USB',
                  ],
                  [
                    'includeCapturesFolder',
                    `Embed Saved Captures (${capturesCount} artifact${capturesCount === 1 ? '' : 's'})`,
                    'Includes your saved study captures inside captures/ on the USB',
                  ],
                ] as Array<[keyof FlashDriveProvisionOptions, string, string]>
              ).map(([key, label, desc]) => (
                <label
                  key={key}
                  className="p-3 flex items-start gap-3 cursor-pointer hover:bg-[#131A24] transition-colors"
                >
                  <input
                    type="checkbox"
                    data-testid={`custom-toggle-${key}`}
                    checked={Boolean(options[key])}
                    onChange={(e) => onUpdateOption(key, e.target.checked as never)}
                    className="mt-0.5 rounded border-[#334155] text-[#14B8A6] focus:ring-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#F8FAFC]">{label}</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">{desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Live Computed Payload Breakdown Table */}
          <div className="pt-4 border-t border-[var(--cp-border)] space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-bold text-[#F8FAFC]">Live Payload Breakdown</h4>
              <span className="font-mono text-xs text-[#5EEAD4] tabular-nums">
                {plan.groups.filter((g) => g.included).length} / {plan.groups.length} groups included
              </span>
            </div>
            <div className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#0D1218] text-xs">
              {plan.groups.map((group) => (
                <div
                  key={group.id}
                  className={`px-3 py-2 flex items-center justify-between gap-3 ${
                    group.included ? 'text-slate-200' : 'text-slate-500 line-through'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{group.title}</div>
                    <div className="font-mono text-[11px] text-slate-400 truncate">{group.folder}</div>
                  </div>
                  <div className="font-mono text-[11px] tabular-nums shrink-0">
                    {group.included ? `${group.estimatedMb} MB` : 'Excluded'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* UNIFIED CUSTOM BUILD OUTPUT SECTION */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--cp-border)]">
          <div>
            <h3 className="text-base md:text-lg font-bold text-[#F8FAFC]">
              Build &amp; Write Your Custom USB Drive
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Every output below applies your exact custom configuration (label{' '}
              <span className="font-mono text-slate-200">{options.targetLabel || 'VENTOY'}</span>,{' '}
              <span className="font-mono text-slate-200">{AI_PACK_META[options.aiPackId].shortLabel}</span>).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Choose custom USB output method"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B1016] border border-[#1E293B] rounded-lg self-start md:self-auto max-w-full"
          >
            {(
              [
                { id: 'bundle', label: 'Custom ZIP & Scripts' },
                { id: 'direct', label: 'Direct Flash USB' },
                { id: 'disk', label: 'Build on Disk' },
              ] as Array<{ id: CustomOutputTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={outputTab === tab.id}
                data-testid={`custom-output-tab-${tab.id}`}
                onClick={() => setOutputTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  outputTab === tab.id
                    ? 'bg-[#14B8A6] text-[#042F2E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Output Tab 1: Custom ZIP + Scripts + Workspace Overlay */}
        {outputTab === 'bundle' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-[#1E293B] bg-[#0D1218] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[#F8FAFC]">
                  Custom One-Shot Archive: <span className="font-mono text-[#5EEAD4]">{customFilename}</span>
                </div>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Packages your exact selected kits, root 1-click launchers,{' '}
                  <span className="font-mono">CUSTOM-USB-MANIFEST.json</span>, optional live
                  snapshot, and captures into one archive ready to unzip onto your USB root.
                </p>
              </div>
              <button
                type="button"
                data-testid="download-custom-zip-btn"
                onClick={onDownloadCustomZip}
                disabled={isBuildingCustomZip}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#042F2E] hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isBuildingCustomZip ? 'Building Custom Archive...' : `Download ${customFilename}`}
                </span>
              </button>
            </div>

            {customZipStatus && (
              <div
                data-testid="custom-zip-status"
                className="p-3 bg-[#090D12] border border-[#14B8A6]/40 rounded-lg text-xs font-mono text-[#5EEAD4]"
              >
                {customZipStatus}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E293B] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400">Custom Automated Flasher Scripts:</span>
                <button
                  type="button"
                  onClick={() => onDownloadOneShotScript('ps1')}
                  className="px-3 py-1.5 rounded-lg bg-[#16202C] border border-[#2D3F53] text-slate-200 hover:text-white whitespace-nowrap"
                >
                  Windows PowerShell (.ps1)
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadOneShotScript('sh')}
                  className="px-3 py-1.5 rounded-lg bg-[#16202C] border border-[#2D3F53] text-slate-200 hover:text-white whitespace-nowrap"
                >
                  macOS / Linux / Pi (.sh)
                </button>
              </div>
              <button
                type="button"
                onClick={onDownloadOverlayZip}
                disabled={isBuildingOverlay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16202C] border border-[#2D3F53] text-[#38BDF8] hover:text-white whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isBuildingOverlay ? 'Packaging Overlay...' : 'Export Workspace Overlay (.zip)'}</span>
              </button>
            </div>

            {overlayStatus && (
              <div className="p-3 bg-[#090D12] border border-[#1E293B] rounded-lg text-xs font-mono text-[#5EEAD4]">
                {overlayStatus}
              </div>
            )}
          </div>
        )}

        {/* Output Tab 2: Direct Flash to USB */}
        {outputTab === 'direct' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#E2E8F0]">
                Detected Removable USB / External Drives
              </div>
              <button
                type="button"
                onClick={onRefreshDrives}
                disabled={isScanningDrives}
                className="text-xs text-[#38BDF8] hover:underline whitespace-nowrap"
              >
                {isScanningDrives ? 'Scanning...' : 'Refresh Drives'}
              </button>
            </div>

            {detectedDrives.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {detectedDrives.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onMountPathChange(d.mountPath)}
                    className={`p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                      mountPathInput === d.mountPath
                        ? 'bg-[#0B2A27] border-[#14B8A6] text-white'
                        : 'bg-[#0D1218] border-[#1E293B] text-slate-200 hover:border-[#38BDF8]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Usb className="w-4 h-4 text-[#14B8A6] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{d.label}</div>
                        <div className="font-mono text-[11px] text-slate-400 truncate">
                          {d.mountPath} · {d.fsType.toUpperCase()}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                      <div>{formatDownloadSize(d.freeBytes)} free</div>
                      <div className="text-slate-400">of {formatDownloadSize(d.totalBytes)}</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-3.5 bg-[#0D1218] border border-[#1E293B] rounded-lg text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  {scanNote ||
                    'No plugged-in removable USB drives detected on this host. Switch to Custom ZIP & Scripts if using cloud preview.'}
                </span>
                <button
                  type="button"
                  onClick={() => setOutputTab('bundle')}
                  className="text-[#5EEAD4] font-semibold hover:underline whitespace-nowrap shrink-0 text-left"
                >
                  Use Custom ZIP instead
                </button>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="custom-usb-mount-path" className="text-xs font-semibold text-[#E2E8F0] block">
                Target USB Mount Path (e.g. E:\, /Volumes/VENTOY, or /media/$USER/VENTOY)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="custom-usb-mount-path"
                  type="text"
                  value={mountPathInput}
                  onChange={(e) => onMountPathChange(e.target.value)}
                  placeholder="E:\ or /Volumes/VENTOY"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#0D1218] border border-[#1E293B] rounded-lg text-white focus:outline-none focus:border-[#14B8A6]"
                />
                <button
                  type="button"
                  data-testid="custom-direct-flash-btn"
                  onClick={onDirectProvision}
                  disabled={isProvisioning || !mountPathInput}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#042F2E] hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isProvisioning ? 'Flashing & Verifying...' : 'Flash Custom Build to USB'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Quick paths:</span>
                {['E:\\', 'D:\\', '/Volumes/VENTOY', '/media/pi/VENTOY'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onMountPathChange(p)}
                    className="font-mono text-xs px-2 py-0.5 rounded bg-[#16202C] text-slate-300 hover:text-white"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {provisionProgressText && (
              <div className="p-3 bg-[#0B2A27] border border-[#14B8A6]/40 rounded-lg text-xs text-[#5EEAD4] flex items-center gap-2">
                <RefreshCw className={`w-3.5 h-3.5 ${isProvisioning ? 'animate-spin' : ''}`} />
                <span>{provisionProgressText}</span>
              </div>
            )}

            {provisionError && (
              <div className="p-3 bg-red-950/40 border border-red-500/40 rounded-lg text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-red-300">Flash Error: </span>
                  {provisionError}
                </div>
              </div>
            )}

            {provisionReceipt && (
              <div className="p-4 bg-[#09221B] border border-emerald-500/40 rounded-xl space-y-2 text-xs text-emerald-200">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Custom USB Flash Complete &amp; SHA-256 Verified</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                  <div>
                    <span className="text-emerald-400/70 block text-[11px]">Target</span>
                    <span className="truncate block">{provisionReceipt.targetDir}</span>
                  </div>
                  <div>
                    <span className="text-emerald-400/70 block text-[11px]">Files Written</span>
                    <span>{provisionReceipt.filesWritten}</span>
                  </div>
                  <div>
                    <span className="text-emerald-400/70 block text-[11px]">SHA-256 Verified</span>
                    <span>{provisionReceipt.verifiedChecksums} files</span>
                  </div>
                  <div>
                    <span className="text-emerald-400/70 block text-[11px]">Total Data</span>
                    <span>{formatDownloadSize(provisionReceipt.totalBytes)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Output Tab 3: Build Unpacked Variant Folders on Local Disk */}
        {outputTab === 'disk' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-[#1E293B] bg-[#0D1218] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[#F8FAFC]">
                  Build Unpacked Folders in{' '}
                  <span className="font-mono text-[#5EEAD4]">releases/variants/</span>
                </div>
                <p className="text-xs text-slate-300 max-w-2xl">
                  Writes complete unpacked folders on local disk for manual drag-and-drop onto any
                  USB drive or external SSD.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="materialize-selected-variant-btn"
                  onClick={() => onMaterializeVariantFolders(selectedEdition)}
                  disabled={materializingScope !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#16202C] border border-[#2D3F53] text-slate-200 hover:text-white disabled:opacity-50 whitespace-nowrap"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>
                    {materializingScope === selectedEdition
                      ? `Building ${activeEdition.folderName}...`
                      : `Build ${activeEdition.folderName}/`}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="materialize-all-variants-btn"
                  onClick={() => onMaterializeVariantFolders('all')}
                  disabled={materializingScope !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#042F2E] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                >
                  <FolderTree className="w-3.5 h-3.5" />
                  <span>
                    {materializingScope === 'all' ? 'Building All 3...' : 'Build All 3 Folders'}
                  </span>
                </button>
              </div>
            </div>

            {folderManifest && (
              <div className="text-xs font-mono text-slate-300 tabular-nums">
                Current status: {folderManifest.materializedPath}/ · {folderManifest.fileCount}{' '}
                files · {formatDownloadSize(folderManifest.totalBytes)} ·{' '}
                {folderManifest.materializedOnDisk ? 'Ready on disk' : 'Not built on disk yet'}
              </div>
            )}

            {materializeStatus && (
              <div
                data-testid="materialize-status"
                className="p-3 bg-[#090D12] border border-[#38BDF8]/40 rounded-lg text-xs font-mono text-[#7DD3FC]"
              >
                {materializeStatus}
              </div>
            )}
          </div>
        )}
      </section>

      {/* EXPANDABLE DEEP REFERENCE DRAWERS (USB TREE + VENTOY CHECKLIST & CLI FLAGS) */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl divide-y divide-[var(--cp-border)]">
        {/* Drawer 1: USB Root Layout & Live Manifest */}
        <div className="p-4 md:p-5">
          <button
            type="button"
            aria-expanded={showLayoutDrawer}
            onClick={() => setShowLayoutDrawer((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left text-xs font-semibold text-slate-200 hover:text-white"
          >
            <span>
              Inspect USB Root Layout &amp; Inside{' '}
              <span className="font-mono text-[#5EEAD4]">{activeEdition.folderName}/</span>
            </span>
            {showLayoutDrawer ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showLayoutDrawer && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4">
              <div className="lg:col-span-5 divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#0D1218]">
                {usbTreePreview.map((node) => (
                  <div key={node.path} className="p-3 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#5EEAD4]">
                        /{node.path}
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {node.tag === 'root'
                          ? '1-Click Launch'
                          : node.tag === 'ventoy'
                            ? 'Ventoy Boot'
                            : 'System Folder'}
                      </span>
                    </div>
                    <div className="text-xs text-[#E2E8F0]">{node.role}</div>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-7">
                {loadingManifest && !folderManifest ? (
                  <div className="p-4 border border-[#1E293B] rounded-xl bg-[#0D1218] text-xs font-mono text-slate-400">
                    Inspecting {activeEdition.folderName}/ inventory...
                  </div>
                ) : folderManifest ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {folderManifest.sections.map((sec) => (
                      <div
                        key={sec.section}
                        className="rounded-lg border border-[#1E293B] bg-[#0D1218] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#E2E8F0] truncate">{sec.label}</span>
                          <span className="font-mono text-[#38BDF8] tabular-nums shrink-0">
                            {sec.fileCount}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 space-y-0.5">
                          {sec.sampleFiles.slice(0, 3).map((f) => (
                            <div key={f} className="truncate">
                              {f}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Drawer 2: Full Ventoy Prep Checklist & Direct Launcher CLI Flags */}
        <div className="p-4 md:p-5">
          <button
            type="button"
            aria-expanded={showVentoyDrawer}
            onClick={() => setShowVentoyDrawer((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left text-xs font-semibold text-slate-200 hover:text-white"
          >
            <span>
              Ventoy Stick Preparation Checklist &amp; Direct Launcher Flags{' '}
              <span className="font-mono text-slate-400 font-normal ml-1.5">
                {ventoyCheckedCount}/{ventoySteps.length} completed
              </span>
            </span>
            {showVentoyDrawer ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showVentoyDrawer && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-[#0B1016] border border-[#1E293B] rounded-lg">
                  {(
                    [
                      { id: 'windows', label: 'Windows' },
                      { id: 'linux', label: 'Linux / Kali' },
                      { id: 'macos', label: 'macOS' },
                    ] as Array<{ id: UsbHostOs; label: string }>
                  ).map((os) => (
                    <button
                      key={os.id}
                      type="button"
                      onClick={() => onChangeVentoyHostOs(os.id)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        ventoyHostOs === os.id
                          ? 'bg-[#14B8A6] text-[#042F2E]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {os.label}
                    </button>
                  ))}
                </div>
                <a
                  href="https://www.ventoy.net/en/download.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:underline"
                >
                  <span>Official Ventoy Downloads</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <ol className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#0D1218]">
                {ventoySteps.map((item, idx) => {
                  const checked = Boolean(completedVentoySteps[item.id]);
                  return (
                    <li key={item.id} className="p-3.5 flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleVentoyStep(item.id)}
                        aria-pressed={checked}
                        aria-label={`Mark step ${idx + 1} complete`}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                            : 'bg-[#11161D] border-[#334155] text-slate-400'
                        }`}
                      >
                        {checked ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : (
                          <span className="font-mono text-[11px]">{idx + 1}</span>
                        )}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="text-xs font-semibold text-[#F8FAFC]">{item.title}</div>
                        <p className="text-xs text-slate-300">{item.detail}</p>
                        {item.command && (
                          <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded px-2.5 py-1.5">
                            <code className="font-mono text-[11px] text-[#5EEAD4] break-all">
                              {item.command}
                            </code>
                            <button
                              type="button"
                              onClick={() => onCopy(`custom-ventoy-${item.id}`, item.command!)}
                              className="inline-flex items-center gap-1 text-[11px] text-[#38BDF8] shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === `custom-ventoy-${item.id}` ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] font-mono text-slate-400 pt-1">
                <div>
                  <span className="text-[#5EEAD4]">--drivers</span> · Install adapter drivers
                </div>
                <div>
                  <span className="text-[#5EEAD4]">--tor</span> · Start Tor SOCKS5 proxy
                </div>
                <div>
                  <span className="text-[#5EEAD4]">--ai</span> · Pull offline AI weights
                </div>
                <div>
                  <span className="text-[#5EEAD4]">--verify</span> · Run SHA-256 check
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
