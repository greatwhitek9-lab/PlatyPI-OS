import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Terminal,
  Usb,
} from 'lucide-react';
import {
  formatDownloadSize,
} from '../utils/browserDownload';
import {
  PLATYPI_EDITION_ORDER,
  PLATYPI_EDITIONS,
  type PlatyPiEditionId,
  type PlatyPiEditionSpec,
} from '../utils/editionBundlesLogic';
import type { DetectedUsbDrive } from '../utils/flashDriveBuilderLogic';
import type {
  LaunchFromUsbGuide,
  LaunchTargetOs,
  UsbHostOs,
  VentoyCreationStep,
} from '../utils/ventoyUsbWorkflowLogic';

export interface ProvisionReceiptSummary {
  targetDir: string;
  filesWritten: number;
  totalBytes: number;
  verifiedChecksums: number;
  checksumMismatches: string[];
  snapshotWritten: boolean;
  capturesWritten: number;
  builtVersion: string;
}

export interface UsbQuickCreateViewProps {
  selectedEdition: PlatyPiEditionId;
  activeEdition: PlatyPiEditionSpec;
  onSelectEdition: (editionId: PlatyPiEditionId) => void;
  downloadingEdition: PlatyPiEditionId | null;
  editionDownloadStatus: string | null;
  onDownloadEdition: (editionId: PlatyPiEditionId) => void;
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
  winExtractCmd: string;
  unixExtractCmd: string;
  ventoyHostOs: UsbHostOs;
  onChangeVentoyHostOs: (os: UsbHostOs) => void;
  ventoySteps: VentoyCreationStep[];
  completedVentoySteps: Record<string, boolean>;
  onToggleVentoyStep: (id: string) => void;
  launchTarget: LaunchTargetOs;
  onChangeLaunchTarget: (target: LaunchTargetOs) => void;
  launchGuide: LaunchFromUsbGuide;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onOpenCustomBuilder: () => void;
}

const LAUNCH_TARGET_TABS: Array<{ id: LaunchTargetOs; label: string }> = [
  { id: 'windows', label: 'Windows' },
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Kali / Parrot / Linux' },
  { id: 'pi', label: 'Raspberry Pi 4/5' },
  { id: 'android', label: 'Android' },
  { id: 'ventoy', label: 'Ventoy Bare-Metal' },
];

export function UsbQuickCreateView({
  selectedEdition,
  activeEdition,
  onSelectEdition,
  downloadingEdition,
  editionDownloadStatus,
  onDownloadEdition,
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
  winExtractCmd,
  unixExtractCmd,
  ventoyHostOs,
  onChangeVentoyHostOs,
  ventoySteps,
  completedVentoySteps,
  onToggleVentoyStep,
  launchTarget,
  onChangeLaunchTarget,
  launchGuide,
  copiedId,
  onCopy,
  onOpenCustomBuilder,
}: UsbQuickCreateViewProps) {
  const [extractOs, setExtractOs] = useState<'windows' | 'unix'>('windows');
  const [showVentoyDrawer, setShowVentoyDrawer] = useState(false);

  const ventoyCheckedCount = ventoySteps.filter((s) => completedVentoySteps[s.id]).length;
  const activeExtractCmd = extractOs === 'windows' ? winExtractCmd : unixExtractCmd;

  return (
    <div className="space-y-6" data-testid="usb-quick-create-view">
      {/* STEP 1: PICK READY-MADE PRESET */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base md:text-lg font-bold text-[#F8FAFC]">
              1. Pick a Ready-Made USB Preset
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose the size that fits your stick. Every preset includes 1-click USB root launchers,
              Ventoy config, adapter drivers, and offline runtime.
            </p>
          </div>
          <span className="font-mono text-xs text-[#5EEAD4] shrink-0">
            Folder: {activeEdition.folderName}/
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5" data-testid="quick-preset-cards">
          {PLATYPI_EDITION_ORDER.map((id) => {
            const spec = PLATYPI_EDITIONS[id];
            const isSelected = selectedEdition === id;
            const isRecommended = id === 'os';

            return (
              <button
                key={id}
                type="button"
                data-testid={`quick-preset-${id}`}
                aria-pressed={isSelected}
                onClick={() => onSelectEdition(id)}
                className={`text-left rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isSelected
                    ? 'border-[#14B8A6] bg-[#0B1F1E]'
                    : 'border-[#1E293B] bg-[#0D1218] hover:border-[#38BDF8]/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-400">
                      {spec.minStorageGb} GB+ Stick
                      {isRecommended ? ' · Recommended' : ''}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#5EEAD4] shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Selected
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="text-base font-bold text-[#F8FAFC]">{spec.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {spec.bootOsList.length} OS targets ·{' '}
                      <span className="font-mono text-slate-300 tabular-nums">
                        {spec.aiPackId === 'edge-4b'
                          ? 'Edge 4B AI (~5 GB)'
                          : spec.aiPackId === 'hybrid-14b'
                            ? '4B + 14B AI (~14 GB)'
                            : '4B + 27B AI (~21.5 GB)'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{spec.summary}</p>
                </div>

                <div className="pt-2.5 border-t border-[#1E293B] text-[11px] font-mono text-slate-400 flex items-center justify-between gap-2">
                  <span className="truncate">{spec.zipFilename}</span>
                  <span className="text-[#5EEAD4] shrink-0">{spec.folderName}/</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 2: CREATE YOUR USB STICK (DOWNLOAD ZIP OR DIRECT FLASH) */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base md:text-lg font-bold text-[#F8FAFC]">
              2. Put {activeEdition.name} on Your USB Stick
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Download the single ready-to-extract archive (works from any browser) or flash
              directly to a plugged-in USB drive when running PlatyPi locally.
            </p>
          </div>
          <span className="text-xs text-slate-400 shrink-0">
            exFAT / Ventoy ready · SHA-256 verified
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Primary Path: One-Shot Download & Extract */}
          <div className="lg:col-span-7 rounded-xl border border-[#1E293B] bg-[#0D1218] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#F8FAFC]">
                  Option A · Download &amp; Unzip to USB Root
                </div>
                <span className="text-xs font-mono text-[#5EEAD4]">Fastest · Any PC</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Unzip directly onto your USB stick root (<span className="font-mono text-slate-100">E:\</span> or{' '}
                <span className="font-mono text-slate-100">/Volumes/VENTOY</span>). Places{' '}
                <span className="font-mono text-slate-200">BOOT-PLATYPI.*</span>,{' '}
                <span className="font-mono text-slate-200">ventoy/ventoy.json</span>, and{' '}
                <span className="font-mono text-slate-200">{activeEdition.folderName}/</span> automatically.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="quick-download-zip-btn"
                  onClick={() => onDownloadEdition(selectedEdition)}
                  disabled={downloadingEdition !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#042F2E] hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingEdition === selectedEdition
                      ? `Packaging ${activeEdition.name}...`
                      : `Download ${activeEdition.zipFilename}`}
                  </span>
                </button>
              </div>

              {editionDownloadStatus && (
                <div
                  data-testid="quick-download-status"
                  className="p-2.5 bg-[#090D12] border border-[#14B8A6]/40 rounded-lg text-xs font-mono text-[#5EEAD4]"
                >
                  {editionDownloadStatus}
                </div>
              )}
            </div>

            {/* Optional 1-Line Auto-Extract Command */}
            <div className="pt-3 border-t border-[#1E293B] space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-[#090D12] border border-[#1E293B] rounded-md max-w-full">
                  <button
                    type="button"
                    onClick={() => setExtractOs('windows')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                      extractOs === 'windows'
                        ? 'bg-[#16202C] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Laptop className="w-3 h-3" />
                    <span>Windows PowerShell</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtractOs('unix')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                      extractOs === 'unix'
                        ? 'bg-[#16202C] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Terminal className="w-3 h-3" />
                    <span>macOS / Linux / Pi</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onCopy(`quick-extract-${extractOs}`, activeExtractCmd)}
                  className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:text-white whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === `quick-extract-${extractOs}` ? 'Copied' : 'Copy 1-Line Extract'}</span>
                </button>
              </div>
              <code className="block font-mono text-[11px] text-slate-300 bg-[#090D12] border border-[#1E293B] rounded-lg p-2.5 break-all select-all overflow-x-auto">
                {activeExtractCmd}
              </code>
            </div>
          </div>

          {/* Secondary Path: Direct Flash to Plugged-In USB Drive */}
          <div className="lg:col-span-5 rounded-xl border border-[#1E293B] bg-[#0D1218] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#F8FAFC]">
                  Option B · Direct Flash to USB
                </div>
                <button
                  type="button"
                  onClick={onRefreshDrives}
                  disabled={isScanningDrives}
                  className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:text-white whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${isScanningDrives ? 'animate-spin' : ''}`} />
                  <span>{isScanningDrives ? 'Scanning' : 'Scan'}</span>
                </button>
              </div>

              {detectedDrives.length > 0 ? (
                <div className="space-y-1.5">
                  {detectedDrives.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onMountPathChange(d.mountPath)}
                      className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                        mountPathInput === d.mountPath
                          ? 'bg-[#0B2A27] border-[#14B8A6] text-white'
                          : 'bg-[#11161D] border-[#1E293B] text-slate-200 hover:border-[#38BDF8]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Usb className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                        <span className="truncate font-semibold">{d.label}</span>
                        <span className="font-mono text-[11px] text-slate-400 truncate">
                          {d.mountPath}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
                        {formatDownloadSize(d.freeBytes)} free
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  {scanNote ||
                    'No local USB drive detected in this host session. Enter a local mount path below or use Option A ZIP.'}
                </p>
              )}

              <div className="space-y-1.5">
                <label htmlFor="quick-usb-mount-path" className="text-xs text-slate-300 block">
                  USB Mount Path
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="quick-usb-mount-path"
                    type="text"
                    value={mountPathInput}
                    onChange={(e) => onMountPathChange(e.target.value)}
                    placeholder="E:\ or /Volumes/VENTOY"
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#11161D] border border-[#1E293B] rounded-lg text-white focus:outline-none focus:border-[#14B8A6]"
                  />
                  <button
                    type="button"
                    data-testid="quick-direct-flash-btn"
                    onClick={onDirectProvision}
                    disabled={isProvisioning || !mountPathInput}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#16202C] border border-[#14B8A6]/60 text-[#5EEAD4] hover:bg-[#0B2A27] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {isProvisioning ? 'Flashing...' : 'Flash USB'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  {['E:\\', 'D:\\', '/Volumes/VENTOY', '/media/pi/VENTOY'].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onMountPathChange(p)}
                      className="font-mono px-2 py-0.5 rounded bg-[#16202C] text-slate-300 hover:text-white"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {provisionProgressText && (
                <div className="p-2.5 bg-[#0B2A27] border border-[#14B8A6]/40 rounded-lg text-xs text-[#5EEAD4]">
                  {provisionProgressText}
                </div>
              )}
              {provisionError && (
                <div className="p-2.5 bg-red-950/40 border border-red-500/40 rounded-lg text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <span>{provisionError}</span>
                </div>
              )}
              {provisionReceipt && (
                <div className="p-2.5 bg-[#09221B] border border-emerald-500/40 rounded-lg text-xs text-emerald-200 font-mono tabular-nums">
                  Flashed {provisionReceipt.filesWritten} files ({formatDownloadSize(provisionReceipt.totalBytes)}) ·{' '}
                  {provisionReceipt.verifiedChecksums} SHA-256 verified.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible First-Time Ventoy Formatting Helper (Out of the way unless needed) */}
        <div className="border-t border-[var(--cp-border)] pt-4">
          <button
            type="button"
            data-testid="toggle-ventoy-prep-drawer"
            aria-expanded={showVentoyDrawer}
            onClick={() => setShowVentoyDrawer((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left text-xs font-semibold text-slate-200 hover:text-white"
          >
            <span>
              First time? Format a blank USB stick with Ventoy (GPT + exFAT){' '}
              <span className="font-mono text-slate-400 font-normal ml-1.5">
                {ventoyCheckedCount}/{ventoySteps.length} steps
              </span>
            </span>
            {showVentoyDrawer ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showVentoyDrawer && (
            <div data-testid="ventoy-prep-drawer-body" className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="group"
                  aria-label="Host computer OS for Ventoy setup"
                  className="inline-flex items-center gap-1 p-1 bg-[#0B1016] border border-[#1E293B] rounded-lg"
                >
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
                      data-testid={`quick-ventoy-os-${os.id}`}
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
                  className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:underline whitespace-nowrap"
                >
                  <span>Download Ventoy (ventoy.net)</span>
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
                        aria-label={`Mark Ventoy step ${idx + 1} complete`}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#14B8A6] border-[#14B8A6] text-[#042F2E]'
                            : 'bg-[#11161D] border-[#334155] text-slate-400 hover:border-[#38BDF8]'
                        }`}
                      >
                        {checked ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : (
                          <span className="font-mono text-[11px] tabular-nums">{idx + 1}</span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div
                          className={`text-xs font-semibold ${
                            checked ? 'text-slate-400 line-through' : 'text-[#F8FAFC]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                        {item.command && (
                          <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
                            <code className="font-mono text-[11px] text-[#5EEAD4] break-all select-all">
                              {item.command}
                            </code>
                            <button
                              type="button"
                              onClick={() => onCopy(item.id, item.command!)}
                              className="inline-flex items-center gap-1 text-[11px] text-[#38BDF8] hover:text-white shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* STEP 3: PLUG IN & LAUNCH STRAIGHT FROM USB */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-bold text-[#F8FAFC]">
              3. Plug In &amp; Launch From USB
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Select the computer or phone you are plugging into for the exact 1-click entry file.
            </p>
          </div>
          <span className="font-mono text-xs text-[#5EEAD4] shrink-0">
            Entry: {launchGuide.entryFile}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Target device OS for USB launch"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1016] border border-[#1E293B] rounded-lg"
        >
          {LAUNCH_TARGET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={launchTarget === tab.id}
              data-testid={`quick-launch-os-${tab.id}`}
              onClick={() => onChangeLaunchTarget(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                launchTarget === tab.id
                  ? 'bg-[#14B8A6] text-[#042F2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1218] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3 bg-[#090D12] border border-[#1E293B] rounded-lg px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Play className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
              <code className="font-mono text-xs text-[#5EEAD4] break-all select-all">
                {launchGuide.quickCommand}
              </code>
            </div>
            <button
              type="button"
              onClick={() => onCopy(`quick-launch-${launchGuide.id}`, launchGuide.quickCommand)}
              className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:text-white whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedId === `quick-launch-${launchGuide.id}` ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-200">
            {launchGuide.steps.slice(0, 3).map((stepText, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="font-mono font-semibold text-[#5EEAD4] tabular-nums shrink-0">
                  {idx + 1}.
                </span>
                <span>{stepText}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CLEAN BRIDGE TO CUSTOM USB BUILDER */}
      <section className="bg-[#0D1218] border border-[var(--cp-border)] rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <span>Need a fully customized USB drive?</span>
          </div>
          <p className="text-xs text-slate-400">
            Configure exact stick capacity, volume label, offline AI weights, individual kits
            (Android APK, Pi SD Kit, Drivers, Captures, Snapshot), save reusable profiles, or
            build unpacked folders on disk.
          </p>
        </div>
        <button
          type="button"
          data-testid="open-custom-builder-bridge-btn"
          onClick={onOpenCustomBuilder}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#16202C] border border-[#38BDF8]/50 text-[#7DD3FC] hover:text-white hover:border-[#38BDF8] transition-colors whitespace-nowrap shrink-0"
        >
          <span>Open Custom USB Builder</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
}
