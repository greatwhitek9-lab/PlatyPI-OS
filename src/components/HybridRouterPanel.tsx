import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Coins,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FlaskConical,
  FolderOpen,
  HardDrive,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  ShieldCheck,
  Store,
  Terminal,
} from 'lucide-react';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import {
  AI_BRAIN_TIER_SPECS,
  type AiBrainTier,
} from '../utils/aiCostSaverLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';
import {
  buildGotchiOllamaPullPlan,
  buildInstallModelsPi5Sh,
  buildInstallModelsWinBat,
  DEFAULT_GOTCHI_OLLAMA_MODELS,
  GOTCHI_AI_ACTORS,
  type GotchiActorId,
  type GpuModelTierId,
  HARDWARE_PROFILES,
  HybridRouteDecision,
  HybridRoutingMode,
  LAUNCH_PI5_SH,
  LAUNCH_WIN_BAT,
  LLAMA_CPP_RELEASES_URL,
  LOCAL_MODEL_TEST_PROFILES,
  LOCAL_MODEL_TEST_PROMPTS,
  type LocalTestModelProfileId,
  OLLAMA_SPECIALIST_CATALOG,
  PORTABLE_WIN_X64_TOOLS,
  resolveGotchiOllamaModel,
  selectStandbyModelForHost,
  STANDBY_MODEL_SLOTS,
  StandbyModelSlotId,
  StandbySlotRuntimeState,
} from '../utils/hybridRouterLogic';
import { downloadFromEndpoint, formatDownloadSize } from '../utils/browserDownload';

export interface RouterStatusState {
  llamaCppUrl: string;
  ollamaUrl?: string;
  hybridRouterUrl: string;
  localLlamaOnline: boolean;
  localOllamaOnline?: boolean;
  ollamaModel?: string | null;
  ollamaModels?: string[];
  usbPythonRouterOnline: boolean;
  cloudConfigured: boolean;
  defaultCloudModel?: string;
  costStats?: {
    cacheEntries: number;
    cacheHits: number;
    localFreeCalls: number;
    offlinePlaybookCalls: number;
    cloudCalls: number;
    estimatedCloudCallsAvoided: number;
  };
  probing: boolean;
  hostOs?: string;
  hostArch?: string;
}

export interface StandbyVaultState {
  recommendedSlot: StandbyModelSlotId;
  activeSlot: StandbyModelSlotId | null;
  bothInstalled: boolean;
  slots: StandbySlotRuntimeState[];
  wakingSlot: StandbyModelSlotId | null;
  vaultNotice: string;
}

interface HybridRouterPanelProps {
  aiBrainTier: AiBrainTier;
  onChangeAiBrainTier: (tier: AiBrainTier) => void;
  routingMode: HybridRoutingMode;
  onChangeRoutingMode: (mode: HybridRoutingMode) => void;
  sensitiveData: boolean;
  onToggleSensitiveData: (next: boolean) => void;
  status: RouterStatusState;
  standbyVault: StandbyVaultState;
  onProbeStatus: () => void;
  onWakeSlot: (slotId: StandbyModelSlotId) => void;
  onSleepActiveModel: () => void;
  liveDecision: HybridRouteDecision;
  lastRouteSummary: string;
  aiWallet: PublicAiWalletSnapshot | null;
  onOpenTokenStore: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  preferredOllamaModels: Partial<Record<GotchiActorId, string>>;
  onChangeGotchiOllamaModel: (gotchiId: GotchiActorId, modelTag: string) => void;
  onResetGotchiOllamaModels: () => void;
}

type SetupDrawerTab = 'install' | 'pi5' | 'win' | 'cli';
type RouterDownloadFile = 'python' | 'litellm' | 'pi5' | 'win' | 'install-win' | 'install-pi5' | 'bins';

const ROUTING_MODES: Array<{ id: HybridRoutingMode; label: string }> = [
  { id: 'local-only', label: 'Stock Local ($0)' },
  { id: 'auto', label: 'Local-First Hybrid' },
  { id: 'cloud-heavy', label: 'Cloud Big Brain' },
];

const DOWNLOAD_FILENAMES: Record<RouterDownloadFile, string> = {
  python: 'platypi_router.py',
  litellm: 'litellm_config.yaml',
  pi5: 'launch_pi5.sh',
  win: 'launch_win.bat',
  'install-win': 'install_models_win.bat',
  'install-pi5': 'install_models_pi5.sh',
  bins: 'README-PORTABLE-BINS.txt',
};

const GOTCHI_SPECIALIST_ORDER: GotchiActorId[] = [
  'cassogotchi',
  'tassiegotchi',
  'dingogotchi',
  'echidnagotchi',
  'gatorgotchi',
  'wombatgotchi',
  'platygotchi',
  'koalagotchi',
];

export const HybridRouterPanel: React.FC<HybridRouterPanelProps> = ({
  aiBrainTier,
  onChangeAiBrainTier,
  routingMode,
  onChangeRoutingMode,
  sensitiveData,
  onToggleSensitiveData,
  status,
  standbyVault,
  onProbeStatus,
  onWakeSlot,
  onSleepActiveModel,
  liveDecision,
  lastRouteSummary,
  aiWallet,
  onOpenTokenStore,
  preferredOllamaModels,
  onChangeGotchiOllamaModel,
  onResetGotchiOllamaModels,
}) => {
  const [showUsbSetup, setShowUsbSetup] = useState(false);
  const [activeTab, setActiveTab] = useState<SetupDrawerTab>('install');
  const [downloadNote, setDownloadNote] = useState('');
  const [gpuTier, setGpuTier] = useState<GpuModelTierId>('27b');

  // Live Local Model Test Bench state (Gemma 4 E4B / Qwen 3.5 27B / Qwen 3 14B)
  const [testProfileId, setTestProfileId] = useState<LocalTestModelProfileId>('gemma4-e4b');
  const [testPrompt, setTestPrompt] = useState<string>(LOCAL_MODEL_TEST_PROMPTS[0].prompt);
  const [testCompanion, setTestCompanion] = useState<GotchiActorId>(
    LOCAL_MODEL_TEST_PROMPTS[0].companion
  );
  const [autoWakeBeforeTest, setAutoWakeBeforeTest] = useState(true);
  const [testRunning, setTestRunning] = useState(false);
  const [copiedCmdId, setCopiedCmdId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    localOffline?: boolean;
    endpoint?: string;
    loadedModelId?: string;
    latencyMs?: number;
    completionTokens?: number;
    tokensPerSec?: number | null;
    output?: string;
    message?: string;
    wokeSlotNote?: string;
    winLaunchCmd?: string;
    linuxLaunchCmd?: string;
  } | null>(null);

  const selectedTestProfile =
    LOCAL_MODEL_TEST_PROFILES.find((p) => p.id === testProfileId) ?? LOCAL_MODEL_TEST_PROFILES[0];

  const handleCopyCommand = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmdId(id);
      window.setTimeout(() => setCopiedCmdId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleRunLiveModelTest = async () => {
    const cleaned = testPrompt.trim();
    if (!cleaned || testRunning) return;
    setTestRunning(true);
    setTestResult(null);
    try {
      const resp = await fetch('/api/router/test-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: testProfileId,
          prompt: cleaned,
          companion: testCompanion,
          autoWake: autoWakeBeforeTest,
          ollamaModelOverrides: preferredOllamaModels,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (!data) {
        setTestResult({
          ok: false,
          message: `Test bench endpoint returned HTTP ${resp.status}.`,
        });
        return;
      }
      if (!resp.ok) {
        setTestResult({
          ok: false,
          message: String(data.error || `Request rejected (HTTP ${resp.status}).`),
        });
        return;
      }
      setTestResult({
        ok: Boolean(data.ok),
        localOffline: Boolean(data.localOffline),
        endpoint: typeof data.endpoint === 'string' ? data.endpoint : undefined,
        loadedModelId: typeof data.loadedModelId === 'string' ? data.loadedModelId : undefined,
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
        completionTokens:
          typeof data.completionTokens === 'number' ? data.completionTokens : undefined,
        tokensPerSec:
          typeof data.tokensPerSec === 'number' || data.tokensPerSec === null
            ? data.tokensPerSec
            : undefined,
        output: typeof data.output === 'string' ? data.output : undefined,
        message: typeof data.message === 'string' ? data.message : undefined,
        wokeSlotNote: typeof data.wokeSlotNote === 'string' ? data.wokeSlotNote : undefined,
        winLaunchCmd: typeof data.winLaunchCmd === 'string' ? data.winLaunchCmd : undefined,
        linuxLaunchCmd: typeof data.linuxLaunchCmd === 'string' ? data.linuxLaunchCmd : undefined,
      });
      if (data.ok) {
        onProbeStatus();
      }
    } catch {
      setTestResult({
        ok: false,
        message: 'Could not reach PlatyPi backend test endpoint. Check server status and retry.',
      });
    } finally {
      setTestRunning(false);
    }
  };

  const handleDownloadFile = async (file: RouterDownloadFile) => {
    const filename = DOWNLOAD_FILENAMES[file];
    setDownloadNote(`Downloading ${filename}...`);
    const tierParam =
      file === 'install-win' || file === 'install-pi5' ? `&gpuTier=${gpuTier}` : '';
    const res = await downloadFromEndpoint(`/api/router/download?file=${file}${tierParam}`, filename);
    if (res.ok) {
      const sizeLabel = formatDownloadSize(res.bytes);
      setDownloadNote(
        `Downloading ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Configured for Gemma 4 E4B + Qwen ${
          gpuTier === '27b' ? '3.5 27B' : '3 14B'
        }.`
      );
    } else {
      setDownloadNote(res.error);
    }
  };

  const installWinPreview = buildInstallModelsWinBat(gpuTier);
  const installPi5Preview = buildInstallModelsPi5Sh(gpuTier);

  const pi5Profile = HARDWARE_PROFILES.find((p) => p.id === 'pi5-8gb') ?? HARDWARE_PROFILES[0];
  const winProfile = HARDWARE_PROFILES.find((p) => p.id === 'windows-gpu') ?? HARDWARE_PROFILES[1];
  const hostSelection = selectStandbyModelForHost(status.hostOs, status.hostArch);

  const routeAccent =
    liveDecision.destination === 'local-llama'
      ? 'border-[#14B8A6]/45 bg-[#0B1C1B]/60 text-[#5EEAD4]'
      : liveDecision.destination === 'frontier-cloud'
      ? 'border-[#E65C2E]/45 bg-[#1C120D]/60 text-[#FDBA74]'
      : 'border-[#F59E0B]/45 bg-[#1B160B]/60 text-[#FDE68A]';

  const hostLabel = status.hostOs
    ? `${status.hostOs}${status.hostArch ? `/${status.hostArch}` : ''}`
    : '';

  return (
    <div
      data-testid="hybrid-router-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="text-sm font-display font-semibold text-[#F8FAFC]">
              Hybrid &ldquo;Big AI&rdquo; Router · Dual Standby Vault (:8080) ↔ Frontier Cloud
            </h2>
          </div>
          <p className="text-[11px] font-mono text-[#8A9DB2]">
            llama.cpp :8080{' '}
            <span className={status.localLlamaOnline ? 'text-[#4ADE80]' : 'text-[#94A3B8]'}>
              [{status.localLlamaOnline ? 'AWAKE · $0' : 'STANDBY'}]
            </span>{' '}
            · Ollama :11434{' '}
            <span className={status.localOllamaOnline ? 'text-[#4ADE80]' : 'text-[#94A3B8]'}>
              [
              {status.localOllamaOnline
                ? `${
                    status.ollamaModels && status.ollamaModels.length > 0
                      ? `${status.ollamaModels.length} models`
                      : status.ollamaModel || 'READY'
                  } · $0`
                : 'STANDBY'}
              ]
            </span>{' '}
            · Cache Saves{' '}
            <span className="text-[#5EEAD4]">
              [{status.costStats?.estimatedCloudCallsAvoided ?? 0} $0 calls]
            </span>{' '}
            · Cloud{' '}
            <span className={status.cloudConfigured ? 'text-[#5EEAD4]' : 'text-[#F59E0B]'}>
              [{status.cloudConfigured ? status.defaultCloudModel || 'gemini-3.5-flash-lite' : 'NO KEY'}]
            </span>
            {hostLabel && (
              <>
                {' '}
                · Host <span className="text-[#CBD5E1]">[{hostLabel}]</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={status.probing}
            onClick={onProbeStatus}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#14B8A6] ${status.probing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {status.probing ? 'Probing...' : 'Probe Local'}
          </button>

          <button
            type="button"
            data-testid="toggle-usb-router-drawer"
            aria-expanded={showUsbSetup}
            onClick={() => setShowUsbSetup((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0B0F14] hover:bg-[#161E28] border border-[#2C3A4B] text-[#CBD5E1] whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
            {showUsbSetup ? 'Hide Vault & Launchers' : 'Dual Installer & Launchers'}
          </button>
        </div>
      </div>

      {/* Dual-Model Standby Vault: Both Installed on USB, Laying in Wait at 0 MB RAM */}
      <div
        data-testid="standby-model-vault"
        className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-3.5 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <HardDrive className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span>Dual-Model Standby Vault (Pre-Installed on USB · 0 MB RAM While Dormant)</span>
          </div>
          <span className="text-[11px] font-mono text-[#8A9DB2]">
            Auto-Wake Target: <span className="text-[#5EEAD4]">{hostSelection.recommendedSlot}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {STANDBY_MODEL_SLOTS.map((spec) => {
            const runtime = standbyVault.slots.find((s) => s.id === spec.id);
            const slotStatus = runtime?.status ?? 'not-installed';
            const isRecommended = (runtime?.recommendedForHost ?? (hostSelection.recommendedSlot === spec.id));
            const isWaking = standbyVault.wakingSlot === spec.id;

            const statusLabel =
              slotStatus === 'active'
                ? 'AWAKE ON :8080'
                : slotStatus === 'laying-in-wait'
                ? 'LAYING IN WAIT · 0 MB RAM'
                : 'READY TO INSTALL';

            const statusColor =
              slotStatus === 'active'
                ? 'text-[#4ADE80]'
                : slotStatus === 'laying-in-wait'
                ? 'text-[#5EEAD4]'
                : 'text-[#F59E0B]';

            return (
              <div
                key={spec.id}
                data-testid={`standby-slot-${spec.id}`}
                className={`rounded-md border p-3 space-y-2 ${
                  slotStatus === 'active'
                    ? 'border-[#14B8A6]/60 bg-[#0B1C1B]/50'
                    : isRecommended
                    ? 'border-[#334155] bg-[#11161D]'
                    : 'border-[#1E293B] bg-[#0D1218]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                      <span>{spec.shortLabel}</span>
                      {isRecommended && (
                        <span className="text-[10px] font-mono text-[#5EEAD4]">· Host Match</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#CBD5E1] mt-0.5">
                      {spec.modelName} <span className="text-[#8A9DB2]">/ {spec.altModelName}</span>
                    </div>
                  </div>
                  <span className={`text-[10px] font-mono font-semibold shrink-0 ${statusColor}`}>
                    {statusLabel}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-[#8A9DB2] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {runtime?.installedFilename
                      ? `${runtime.installedFilename} (${runtime.sizeGb ?? '?'} GB)`
                      : `Disk ${spec.diskGb} · 0 MB RAM dormant`}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <a
                      href={spec.hfRepoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-medium bg-[#0B0F14] hover:bg-[#161E28] border border-[#2C3A4B] text-[#CBD5E1]"
                    >
                      GGUF Repo
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    {slotStatus === 'active' ? (
                      <button
                        type="button"
                        onClick={onSleepActiveModel}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
                      >
                        <Moon className="w-3 h-3" aria-hidden="true" />
                        Sleep
                      </button>
                    ) : slotStatus === 'laying-in-wait' ? (
                      <button
                        type="button"
                        disabled={Boolean(standbyVault.wakingSlot)}
                        onClick={() => onWakeSlot(spec.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                        {isWaking ? 'Waking...' : 'Wake Slot'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setShowUsbSetup(true);
                          setActiveTab('install');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#2C3A4B] text-[#5EEAD4]"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" />
                        Install Both
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-[#8A9DB2] leading-relaxed">
          {standbyVault.vaultNotice || hostSelection.reason}
        </p>
      </div>

      {/* Per-Gotchi Ollama Specialist Routing (:11434) */}
      {(() => {
        const installedOllamaModels = status.ollamaModels ?? [];
        const pullPlan = buildGotchiOllamaPullPlan(preferredOllamaModels);
        const hasOverrides = Object.keys(preferredOllamaModels).some(
          (k) =>
            preferredOllamaModels[k as GotchiActorId] &&
            preferredOllamaModels[k as GotchiActorId] !==
              DEFAULT_GOTCHI_OLLAMA_MODELS[k as GotchiActorId]
        );
        return (
          <div
            data-testid="ollama-specialist-matrix"
            className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-3.5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <Terminal className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  <span>Per-Gotchi Ollama Specialist Routing (:11434)</span>
                </div>
                <p className="text-[11px] text-[#8A9DB2] leading-relaxed">
                  Automatically routes each Gotchi to its cybersecurity specialist when pulled in
                  Ollama (forgiving plain-text +{' '}
                  <code className="font-mono text-[#CBD5E1]">&lt;think&gt;</code> parser enabled).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="copy-all-ollama-pulls-btn"
                  onClick={() => void handleCopyCommand('all-ollama-pulls', pullPlan.combinedScript)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/45 text-[#5EEAD4] whitespace-nowrap shrink-0"
                >
                  {copiedCmdId === 'all-ollama-pulls' ? (
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedCmdId === 'all-ollama-pulls' ? 'Copied All' : 'Copy All Pull Commands'}
                </button>

                <button
                  type="button"
                  data-testid="reset-ollama-defaults-btn"
                  disabled={!hasOverrides}
                  onClick={onResetGotchiOllamaModels}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#11161D] hover:bg-[#161E28] border border-[#334155] text-[#CBD5E1] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset Defaults
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
              {GOTCHI_SPECIALIST_ORDER.map((gotchiId) => {
                const actor = GOTCHI_AI_ACTORS[gotchiId];
                const resolution = resolveGotchiOllamaModel(
                  gotchiId,
                  installedOllamaModels,
                  preferredOllamaModels
                );
                const selectedSpec =
                  OLLAMA_SPECIALIST_CATALOG.find((item) => item.tag === resolution.desiredModel) ??
                  null;
                const copyId = `pull-${gotchiId}`;

                const statusText = resolution.matchedSpecialist
                  ? `Matched: ${resolution.selectedModel}`
                  : resolution.usedFallback && resolution.selectedModel
                  ? `Fallback: ${resolution.selectedModel}`
                  : 'Pull Pending';
                const statusColor = resolution.matchedSpecialist
                  ? 'text-[#4ADE80]'
                  : resolution.usedFallback
                  ? 'text-[#F59E0B]'
                  : 'text-[#94A3B8]';

                return (
                  <div
                    key={gotchiId}
                    data-testid={`ollama-specialist-row-${gotchiId}`}
                    className="rounded-md border border-[#1E293B] bg-[#0D1218] p-2.5 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {actor.name}
                        </div>
                        <div className="text-[11px] text-[#8A9DB2] truncate">{actor.actorTitle}</div>
                      </div>
                      <span
                        data-testid={`ollama-status-${gotchiId}`}
                        title={statusText}
                        className={`text-[10px] font-mono font-semibold max-w-[55%] truncate text-right ${statusColor}`}
                      >
                        {statusText}
                      </span>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <select
                        aria-label={`Ollama specialist model for ${actor.name}`}
                        data-testid={`ollama-select-${gotchiId}`}
                        value={resolution.desiredModel}
                        onChange={(e) => onChangeGotchiOllamaModel(gotchiId, e.target.value)}
                        className="w-full max-w-full min-w-0 rounded-md bg-[#090D12] border border-[#24303D] focus:border-[#14B8A6] focus:outline-none px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                      >
                        {OLLAMA_SPECIALIST_CATALOG.map((option) => (
                          <option key={option.tag} value={option.tag}>
                            {option.label} ({option.approxSize})
                          </option>
                        ))}
                        {!selectedSpec && (
                          <option value={resolution.desiredModel}>
                            {resolution.desiredModel}
                          </option>
                        )}
                      </select>

                      {selectedSpec && (
                        <p className="text-[10px] text-[#8A9DB2] leading-snug truncate">
                          {selectedSpec.specialty}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded bg-[#070B10] border border-[#1E293B] px-2 py-1 min-w-0">
                      <code
                        data-testid={`ollama-pull-cmd-${gotchiId}`}
                        title={resolution.pullCommand}
                        className="font-mono text-[11px] text-[#CBD5E1] truncate min-w-0 flex-1"
                      >
                        {resolution.pullCommand}
                      </code>
                      <button
                        type="button"
                        aria-label={`Copy pull command for ${actor.name}`}
                        onClick={() => void handleCopyCommand(copyId, resolution.pullCommand)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#2C3A4B] text-[#CBD5E1] whitespace-nowrap shrink-0"
                      >
                        {copiedCmdId === copyId ? (
                          <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        {copiedCmdId === copyId ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Live Local LLM Test Bench (Gemma 4 E4B & Qwen 3.5 27B / Qwen 3 14B) */}
      <div
        data-testid="local-llm-test-bench"
        className="rounded-lg bg-[#0B0F14] border border-[#24303D] p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
              <FlaskConical className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              <span>Live Local Model Test Bench (Gemma 4 E4B &amp; Qwen 3.5 27B / 14B)</span>
            </div>
            <p className="text-[11px] text-[#8A9DB2]">
              Test your local GGUF model directly inside PlatyPi on{' '}
              <code className="font-mono text-[#CBD5E1]">{status.llamaCppUrl}</code> — measures real
              latency, tokens/sec, and defensive response quality at 0 cloud coins.
            </p>
          </div>
          <a
            href={LLAMA_CPP_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:underline shrink-0"
          >
            llama.cpp Vulkan Releases
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>

        {/* Selectable Model Target Cards */}
        <div
          role="radiogroup"
          aria-label="Select local model preset to test"
          className="grid grid-cols-1 md:grid-cols-3 gap-2"
        >
          {LOCAL_MODEL_TEST_PROFILES.map((profile) => {
            const active = profile.id === testProfileId;
            return (
              <button
                key={profile.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`test-profile-${profile.id}`}
                onClick={() => {
                  setTestProfileId(profile.id);
                  if (profile.id === 'qwen3-14b') setGpuTier('14b');
                  if (profile.id === 'qwen35-27b') setGpuTier('27b');
                }}
                className={`text-left rounded-md border p-2.5 transition-colors space-y-1 ${
                  active
                    ? 'border-[#14B8A6] bg-[#0B1C1B]/60'
                    : 'border-[#1E293B] bg-[#11161D] hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-[#F8FAFC]">{profile.label}</span>
                  <span className="text-[10px] font-mono text-[#5EEAD4]">{profile.diskGb}</span>
                </div>
                <div className="text-[10px] font-mono text-[#FDBA74]">{profile.badge}</div>
                <div className="text-[11px] text-[#8A9DB2] leading-snug">{profile.ramRequirement}</div>
              </button>
            );
          })}
        </div>

        {/* Direct GGUF Download + Launch Command Strip for Selected Preset */}
        <div className="rounded-md bg-[#090D12] border border-[#1E293B] p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-[11px]">
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[#CBD5E1] truncate">
              Selected GGUF:{' '}
              <span className="text-[#5EEAD4]">{selectedTestProfile.filename}</span>
            </div>
            <div className="text-[#8A9DB2]">{selectedTestProfile.targetHosts}</div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <a
              href={selectedTestProfile.hfDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/45 text-[#5EEAD4] font-semibold"
            >
              <Download className="w-3 h-3" aria-hidden="true" />
              Direct .gguf
            </a>
            <a
              href={selectedTestProfile.hfRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#11161D] hover:bg-[#161E28] border border-[#334155] text-[#CBD5E1]"
            >
              Hugging Face Card
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Quick Defensive Test Prompt Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-[#8A9DB2]">Benchmarks:</span>
          {LOCAL_MODEL_TEST_PROMPTS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setTestPrompt(preset.prompt);
                setTestCompanion(preset.companion);
              }}
              className="px-2 py-1 rounded bg-[#11161D] hover:bg-[#161E28] border border-[#24303D] text-[11px] text-[#CBD5E1] hover:text-white transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Prompt Input & Run Controls */}
        <div className="space-y-2">
          <label htmlFor="local-llm-test-prompt" className="sr-only">
            Local model defensive test prompt
          </label>
          <textarea
            id="local-llm-test-prompt"
            data-testid="local-llm-test-prompt"
            rows={2}
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            placeholder="Enter any defensive Wireshark, Bash, PowerShell, BLE GATT, or OSINT test prompt..."
            className="w-full rounded-md bg-[#090D12] border border-[#24303D] focus:border-[#14B8A6] focus:outline-none px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#64748B]"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11px] text-[#9FB0C3] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoWakeBeforeTest}
                onChange={(e) => setAutoWakeBeforeTest(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
              />
              <span>Auto-wake matching USB slot via platypi_router.py (:4000) if sleeping</span>
            </label>

            <button
              type="button"
              data-testid="run-local-model-test-btn"
              disabled={testRunning || !testPrompt.trim()}
              onClick={() => void handleRunLiveModelTest()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {testRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {testRunning ? 'Running Live Test...' : 'Run Live Model Test (:8080)'}
            </button>
          </div>
        </div>

        {/* Live Benchmark Result / Offline Launch Instructions */}
        {testResult && (
          <div
            data-testid="local-llm-test-result"
            className={`rounded-md border p-3 space-y-2.5 text-xs ${
              testResult.ok
                ? 'border-[#14B8A6]/50 bg-[#071615]'
                : 'border-[#E65C2E]/45 bg-[#19110D]'
            }`}
          >
            {testResult.ok ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#4ADE80] font-semibold">
                    LIVE LOCAL PASS · {testResult.loadedModelId}
                  </span>
                  <span className="text-[#5EEAD4]">
                    {testResult.latencyMs} ms
                    {testResult.tokensPerSec ? ` · ${testResult.tokensPerSec} tok/s` : ''}
                    {testResult.completionTokens ? ` · ${testResult.completionTokens} tokens` : ''}
                  </span>
                </div>
                <pre className="p-3 rounded bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] whitespace-pre-wrap break-words max-h-64 overflow-y-auto leading-relaxed">
                  {testResult.output}
                </pre>
              </>
            ) : (
              <>
                <div className="text-[#FDBA74] leading-relaxed">{testResult.message}</div>
                {testResult.localOffline && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 pt-1">
                    <div className="rounded bg-[#05080C] border border-[#24303D] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#FDBA74]">
                        <span>Windows Vulkan GPU Launch Command</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyCommand(
                              'win-cmd',
                              testResult.winLaunchCmd || selectedTestProfile.winLaunchCmd
                            )
                          }
                          className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white"
                        >
                          {copiedCmdId === 'win-cmd' ? (
                            <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          {copiedCmdId === 'win-cmd' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <code className="block font-mono text-[11px] text-[#E2E8F0] break-all">
                        {testResult.winLaunchCmd || selectedTestProfile.winLaunchCmd}
                      </code>
                    </div>

                    <div className="rounded bg-[#05080C] border border-[#24303D] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#5EEAD4]">
                        <span>Linux / Kali / Pi 5 Launch Command</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyCommand(
                              'linux-cmd',
                              testResult.linuxLaunchCmd || selectedTestProfile.linuxLaunchCmd
                            )
                          }
                          className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white"
                        >
                          {copiedCmdId === 'linux-cmd' ? (
                            <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          {copiedCmdId === 'linux-cmd' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <code className="block font-mono text-[11px] text-[#E2E8F0] break-all">
                        {testResult.linuxLaunchCmd || selectedTestProfile.linuxLaunchCmd}
                      </code>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Stock PlatyPiOS AI ($0 Included) vs Upgraded Big Brain (Pay-to-Play) Selector */}
      <div
        data-testid="studio-ai-tier-selector"
        role="radiogroup"
        aria-label="Choose Stock PlatyPiOS AI or Upgraded Big Brain Agents"
        className="grid grid-cols-1 md:grid-cols-2 gap-3"
      >
        {(['stock', 'upgraded'] as const).map((tierId) => {
          const spec = AI_BRAIN_TIER_SPECS[tierId];
          const selected = aiBrainTier === tierId;
          return (
            <button
              key={tierId}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`studio-ai-tier-${tierId}`}
              onClick={() => onChangeAiBrainTier(tierId)}
              className={`text-left rounded-lg border p-3.5 transition-colors space-y-1.5 ${
                selected
                  ? tierId === 'stock'
                    ? 'border-[#14B8A6] bg-[#0B1C1B]/65'
                    : 'border-[#E65C2E] bg-[#1C120D]/70'
                  : 'border-[#222D3A] bg-[#0B0F14] hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">{spec.name}</span>
                <span
                  className={`text-[10px] font-mono font-semibold ${
                    tierId === 'stock' ? 'text-[#4ADE80]' : 'text-[#FDBA74]'
                  }`}
                >
                  {spec.badge}
                </span>
              </div>
              <p className="text-[11px] text-[#9FB0C3] leading-relaxed">{spec.summary}</p>
            </button>
          );
        })}
      </div>

      {/* Big AI Monthly Free Coin Quota + Urban Poacher Tech Token Pool */}
      <div
        data-testid="hybrid-coin-quota-strip"
        className="rounded-lg bg-[#0B0F14] border border-[#222D3A] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
      >
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-[#F8FAFC] font-medium">
            <Coins className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
            <span>
              Monthly Free Big AI Coins:{' '}
              <strong className="font-mono text-[#5EEAD4] tabular-nums">
                {aiWallet ? `${aiWallet.freeCoinsRemaining} / ${aiWallet.monthlyFreeLimit}` : '500 / 500'}
              </strong>
            </span>
            <span className="text-[#64748B]">·</span>
            <span>
              Urban Poacher Tokens:{' '}
              <strong className="font-mono text-[#FDBA74] tabular-nums">
                {aiWallet ? aiWallet.purchasedTokens.toLocaleString() : '0'}
              </strong>
            </span>
          </div>
          <p className="text-[11px] text-[#8A9DB2]">
            Stock PlatyPiOS AI (llama.cpp :8080, Ollama :11434, Cache &amp; 7-Gotchi Playbooks):{' '}
            <span className="text-[#4ADE80] font-semibold">$0 Forever</span> · Upgraded Big Brain:{' '}
            {aiWallet?.standardCloudCost ?? 15} coins std / {aiWallet?.heavyCloudCost ?? 35} coins{' '}
            <code className="font-mono">--big</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenTokenStore('store')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
        >
          <Store className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
          Urban Poacher Token Store
        </button>
      </div>

      {/* Routing Policy + Sensitive Target Data Lock */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          data-testid="studio-hybrid-router-selector"
          role="group"
          aria-label="Select hybrid AI routing mode"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start"
        >
          {ROUTING_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`studio-routing-mode-${m.id}`}
              aria-pressed={routingMode === m.id}
              onClick={() => onChangeRoutingMode(m.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                routingMode === m.id
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={sensitiveData}
            onChange={(e) => onToggleSensitiveData(e.target.checked)}
            className="w-4 h-4 rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
          />
          <Lock className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
          <span>Sensitive Target Data (Force Local :8080)</span>
        </label>
      </div>

      {/* Live Route Prediction Readout */}
      <div
        data-testid="hybrid-route-preview"
        className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-2 ${routeAccent}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {liveDecision.destination === 'frontier-cloud' ? (
              <Cloud className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Cpu className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <span className="font-semibold">Next Route: {liveDecision.engineLabel}</span>
              <p className="text-[11px] opacity-90 mt-0.5 leading-relaxed">{liveDecision.reason}</p>
            </div>
          </div>
          {lastRouteSummary && (
            <span className="text-[11px] font-mono opacity-85 shrink-0">{lastRouteSummary}</span>
          )}
        </div>

        {liveDecision.bigFlagUsed && liveDecision.redactionCount > 0 ? (
          <div
            data-testid="big-sanitized-preview"
            className="rounded-md bg-[#090D12]/80 border border-[#E65C2E]/35 px-3 py-2 text-[11px] font-mono text-[#E2E8F0] space-y-1"
          >
            <div className="flex items-center gap-1.5 text-[#FDBA74] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Sanitized Cloud Payload ({liveDecision.redactionCount} private marker
                {liveDecision.redactionCount > 1 ? 's' : ''} redacted):
              </span>
            </div>
            <p className="break-words text-[#CBD5E1]">{liveDecision.sanitizedPrompt}</p>
          </div>
        ) : (
          <p className="text-[11px] opacity-75">
            Tip: Prepend <code className="font-mono font-semibold">--big</code> to escalate a
            complex defensive query to Frontier Cloud with RFC1918 IPs, MACs, internal hosts, and
            tokens auto-redacted.
          </p>
        )}
      </div>

      {/* Collapsible Dual Installer, Pi 5 / Windows GPU Launchers & CLI Drawer */}
      {showUsbSetup && (
        <div
          data-testid="usb-router-setup-drawer"
          className="bg-[#090D12] border border-[#24303D] rounded-lg p-4 space-y-4 text-xs"
        >
          <div
            role="tablist"
            aria-label="Dual model installer, hardware launchers, and USB router options"
            className="flex flex-wrap items-center gap-1.5 border-b border-[#1E293B] pb-3"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'install'}
              onClick={() => setActiveTab('install')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'install'
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'bg-[#11161D] text-[#9FB0C3] hover:text-white border border-[#24303D]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              Dual-Model Installer
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pi5'}
              onClick={() => setActiveTab('pi5')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'pi5'
                  ? 'bg-[#14B8A6] text-[#041412]'
                  : 'bg-[#11161D] text-[#9FB0C3] hover:text-white border border-[#24303D]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
              8GB Pi 5 (launch_pi5.sh)
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'win'}
              onClick={() => setActiveTab('win')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'win'
                  ? 'bg-[#E65C2E] text-white'
                  : 'bg-[#11161D] text-[#9FB0C3] hover:text-white border border-[#24303D]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              Windows GPU (launch_win.bat)
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cli'}
              onClick={() => setActiveTab('cli')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'cli'
                  ? 'bg-[#1E2A38] text-[#5EEAD4] border border-[#14B8A6]/50'
                  : 'bg-[#11161D] text-[#9FB0C3] hover:text-white border border-[#24303D]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              USB Router CLI &amp; /bin/win-x64
            </button>
          </div>

          {activeTab === 'install' && (
            <div data-testid="hardware-tab-install" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-[#CBD5E1] leading-relaxed">
                  Run one installer script once on your USB flash drive to download{' '}
                  <strong className="text-[#F8FAFC]">BOTH</strong> quantized GGUF models into{' '}
                  <code className="font-mono text-[#5EEAD4]">platypi_system/models/</code> (
                  {gpuTier === '27b' ? '~21.5 GB' : '~14.0 GB'} total USB space). Both sit dormant
                  at 0 MB RAM until woken automatically:{' '}
                  <strong className="text-[#5EEAD4]">Gemma 4 E4B</strong> on Pi 5 / Kali or{' '}
                  <strong className="text-[#FDBA74]">
                    {gpuTier === '27b' ? 'Qwen 3.5 27B' : 'Qwen 3 14B'}
                  </strong>{' '}
                  on a Vulkan GPU PC.
                </p>

                <div
                  role="group"
                  aria-label="Choose Workstation GPU Model Tier"
                  className="flex items-center gap-1 p-1 rounded-md bg-[#0B0F14] border border-[#24303D] shrink-0 self-start"
                >
                  <button
                    type="button"
                    aria-pressed={gpuTier === '27b'}
                    onClick={() => setGpuTier('27b')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                      gpuTier === '27b'
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    Qwen 3.5 27B (24GB+)
                  </button>
                  <button
                    type="button"
                    aria-pressed={gpuTier === '14b'}
                    onClick={() => setGpuTier('14b')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                      gpuTier === '14b'
                        ? 'bg-[#14B8A6] text-[#041412]'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    Qwen 3 14B (12-16GB)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="download-install-win-btn"
                  onClick={() => void handleDownloadFile('install-win')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download install_models_win.bat (Gemma 4 + Qwen {gpuTier === '27b' ? '3.5 27B' : '3 14B'})
                </button>

                <button
                  type="button"
                  data-testid="download-install-pi5-btn"
                  onClick={() => void handleDownloadFile('install-pi5')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/45 text-[#5EEAD4]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download install_models_pi5.sh (Gemma 4 + Qwen {gpuTier === '27b' ? '3.5 27B' : '3 14B'})
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-[#FDBA74]">
                    Windows Resumable Dual Installer (install_models_win.bat)
                  </div>
                  <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-44 overflow-y-auto leading-relaxed">
                    {installWinPreview}
                  </pre>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-[#5EEAD4]">
                    Raspberry Pi 5 / Kali / Linux Dual Installer (install_models_pi5.sh)
                  </div>
                  <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-44 overflow-y-auto leading-relaxed">
                    {installPi5Preview}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pi5' && (
            <div data-testid="hardware-tab-pi5" className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                    Recommended Model
                  </div>
                  <div className="text-[#F8FAFC] font-medium mt-1">
                    {pi5Profile.recommendedModels}
                  </div>
                </div>
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                    8GB RAM Budget
                  </div>
                  <div className="text-[#CBD5E1] mt-1">{pi5Profile.ramBudget}</div>
                </div>
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                    Optimal Flags
                  </div>
                  <div className="font-mono text-[11px] text-[#E2E8F0] mt-1">
                    {pi5Profile.keyFlags}
                  </div>
                </div>
              </div>

              <p className="text-[#9FB0C3] leading-relaxed">{pi5Profile.notes}</p>

              <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-56 overflow-y-auto leading-relaxed">
                {LAUNCH_PI5_SH}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="download-pi5-btn"
                  onClick={() => void handleDownloadFile('pi5')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/45 text-[#5EEAD4]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download launch_pi5.sh
                </button>
                <span className="text-[11px] font-mono text-[#8A9DB2]">
                  Run: chmod +x launch_pi5.sh &amp;&amp; ./launch_pi5.sh
                </span>
              </div>
            </div>
          )}

          {activeTab === 'win' && (
            <div data-testid="hardware-tab-win" className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#FDBA74]">
                    Recommended Model
                  </div>
                  <div className="text-[#F8FAFC] font-medium mt-1">
                    {winProfile.recommendedModels}
                  </div>
                </div>
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#FDBA74]">
                    Vulkan GPU Offload
                  </div>
                  <div className="text-[#CBD5E1] mt-1">{winProfile.ramBudget}</div>
                </div>
                <div className="bg-[#0D131B] border border-[#1E293B] rounded-md p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#FDBA74]">
                    Optimal Flags
                  </div>
                  <div className="font-mono text-[11px] text-[#E2E8F0] mt-1">
                    {winProfile.keyFlags}
                  </div>
                </div>
              </div>

              <p className="text-[#9FB0C3] leading-relaxed">{winProfile.notes}</p>

              <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-56 overflow-y-auto leading-relaxed">
                {LAUNCH_WIN_BAT}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="download-win-btn"
                  onClick={() => void handleDownloadFile('win')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#E65C2E]/45 text-[#FDBA74]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download launch_win.bat
                </button>
                <span className="text-[11px] font-mono text-[#8A9DB2]">
                  Drop Vulkan llama-server.exe in platypi_system\bin\win-x64\
                </span>
              </div>
            </div>
          )}

          {activeTab === 'cli' && (
            <div data-testid="hardware-tab-cli" className="space-y-3">
              <p className="text-[#CBD5E1] leading-relaxed">
                <code className="font-mono text-[#5EEAD4]">platypi_router.py</code> auto-wakes
                the matching pre-installed standby model for Windows vs. Raspberry Pi 5, switches
                between Platygotchi, Koalagotchi, and Gatorgotchi AI actor personas (
                <code className="font-mono">:cast platy|koala|gator</code>), and redacts private
                IPs/MACs before forwarding <code className="font-mono text-[#FDBA74]">--big</code>{' '}
                queries to Frontier Cloud.
              </p>

              <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto leading-relaxed">
{`# Interactive Gotchi AI terminal copilot (auto-wakes right standby model)
python platypi_router.py --cli

# Inspect detected OS, both standby slots & discovered defensive binaries
python platypi_router.py --env

# Background HTTP router & standby vault manager on 127.0.0.1:4000
python platypi_router.py`}
              </pre>

              <div className="overflow-x-auto rounded-md border border-[#1E293B]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0D131B] text-[10px] font-mono uppercase tracking-wider text-[#8A9DB2] border-b border-[#1E293B]">
                      <th className="py-2 px-3">Portable /bin/win-x64 Binary</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3">Defensive Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2330] text-[11px]">
                    {PORTABLE_WIN_X64_TOOLS.map((tool) => (
                      <tr key={tool.binary} className="bg-[#070B10]">
                        <td className="py-2 px-3 font-mono text-[#5EEAD4] whitespace-nowrap">
                          {tool.binary}
                        </td>
                        <td className="py-2 px-3 text-[#FDBA74] whitespace-nowrap">
                          {tool.category}
                        </td>
                        <td className="py-2 px-3 text-[#CBD5E1]">{tool.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadFile('python')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#14B8A6]/45 text-[#5EEAD4]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download platypi_router.py
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadFile('litellm')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
                >
                  <Download className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                  Download litellm_config.yaml
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadFile('bins')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
                >
                  <Download className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                  Download README-PORTABLE-BINS.txt
                </button>
              </div>
            </div>
          )}

          {downloadNote && (
            <p role="status" className="text-[11px] font-mono text-[#5EEAD4]">
              {downloadNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
