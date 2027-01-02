import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Mic,
  MicOff,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { downloadTextFile } from '../utils/browserDownload';
import {
  COMPANION_PROFILES,
  CompanionId,
  DEFENSIVE_SCRIPT_TEMPLATES,
  DefensiveTemplate,
  EvolutionStageNumber,
} from '../data/seedData';
import {
  convertScriptFormat,
  diagnoseShellCommandMismatch,
  generateOfflineStudioScript,
  ScriptSimulationResult,
  simulateScriptExecution,
  STUDIO_RECIPES,
  StudioRecipe,
  StudioTargetLanguage,
} from '../utils/scriptStudioLogic';
import {
  decideHybridRoute,
  DEFAULT_GOTCHI_OLLAMA_MODELS,
  GOTCHI_AI_ACTORS,
  type GotchiActorId,
  HybridRoutingMode,
  parseOllamaOverridesJson,
  PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY,
  routeCompanionActor,
  sanitizeOllamaModelTag,
  StandbyModelSlotId,
} from '../utils/hybridRouterLogic';
import { getEvolutionStage } from '../utils/workbenchLogic';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';
import {
  HybridRouterPanel,
  RouterStatusState,
  StandbyVaultState,
} from './HybridRouterPanel';
import {
  AI_BRAIN_TIER_STORAGE_KEY,
  type AiBrainTier,
  buildZeroCostGotchiReply,
  HYBRID_ROUTING_MODE_STORAGE_KEY,
  isPlaceholderExplanation,
  normalizeAiBrainTier,
  normalizeHybridRoutingMode,
} from '../utils/aiCostSaverLogic';
import { CommandConversionTablePanel } from './CommandConversionTablePanel';

interface ScriptAssistantLabProps {
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  companionXp: Record<CompanionId, number>;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  incomingPrompt: string;
  onClearIncomingPrompt: () => void;
  onEarnGuardedXp: (
    companionId: CompanionId,
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
  aiWallet: PublicAiWalletSnapshot | null;
  onWalletUpdated: (next: PublicAiWalletSnapshot) => void;
  onOpenTokenStore: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const TARGET_LANGUAGES: Array<{ id: StudioTargetLanguage; label: string; ext: string }> = [
  { id: 'DuckyScript', label: 'DuckyScript', ext: '.txt' },
  { id: 'GS', label: 'GS (.gs)', ext: '.gs' },
  { id: 'PowerShell', label: 'PowerShell (Win)', ext: '.ps1' },
  { id: 'Bash', label: 'Termux / Bash (~ $)', ext: '.sh' },
  { id: 'JSON', label: 'JSON (.json)', ext: '.json' },
];

export const ScriptAssistantLab: React.FC<ScriptAssistantLabProps> = ({
  activeCompanion,
  onSelectCompanion,
  companionXp,
  unlockedStages,
  incomingPrompt,
  onClearIncomingPrompt,
  onEarnGuardedXp,
  aiWallet,
  onWalletUpdated,
  onOpenTokenStore,
}) => {
  const [prompt, setPrompt] = useState('');
  const [targetLanguage, setTargetLanguage] = useState<StudioTargetLanguage>('DuckyScript');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoCastActor, setAutoCastActor] = useState(true);
  const [lastActorLine, setLastActorLine] = useState('');

  const [scriptTitle, setScriptTitle] = useState(STUDIO_RECIPES[0].title);
  const [scriptSource, setScriptSource] = useState<string>('Offline Studio');
  const [scriptExplanation, setScriptExplanation] = useState(STUDIO_RECIPES[0].summary);
  const [redirected, setRedirected] = useState(false);
  const [editorCode, setEditorCode] = useState(STUDIO_RECIPES[0].duckyScript);
  const [windowsNotes, setWindowsNotes] = useState<string[]>(STUDIO_RECIPES[0].windowsTestNotes);
  const [simulation, setSimulation] = useState<ScriptSimulationResult | null>(() =>
    simulateScriptExecution(STUDIO_RECIPES[0].duckyScript, 'DuckyScript')
  );

  const [aiBrainTier, setAiBrainTier] = useState<AiBrainTier>(() => {
    try {
      return normalizeAiBrainTier(window.localStorage.getItem(AI_BRAIN_TIER_STORAGE_KEY));
    } catch {
      return 'stock';
    }
  });
  const [routingMode, setRoutingMode] = useState<HybridRoutingMode>(() => {
    try {
      return normalizeHybridRoutingMode(
        window.localStorage.getItem(HYBRID_ROUTING_MODE_STORAGE_KEY),
        'auto'
      );
    } catch {
      return 'auto';
    }
  });
  const handleChangeRoutingMode = (nextMode: HybridRoutingMode) => {
    setRoutingMode(nextMode);
    try {
      window.localStorage.setItem(HYBRID_ROUTING_MODE_STORAGE_KEY, nextMode);
      window.dispatchEvent(
        new CustomEvent('platypi:routing-mode-changed', { detail: nextMode })
      );
    } catch {
      // Ignore storage restrictions
    }
    if (nextMode === 'cloud-heavy' && aiBrainTier !== 'upgraded') {
      setAiBrainTier('upgraded');
      try {
        window.localStorage.setItem(AI_BRAIN_TIER_STORAGE_KEY, 'upgraded');
        window.dispatchEvent(
          new CustomEvent('platypi:ai-brain-tier-changed', { detail: 'upgraded' })
        );
      } catch {
        // Ignore storage restrictions
      }
    }
  };
  const handleChangeAiBrainTier = (nextTier: AiBrainTier) => {
    setAiBrainTier(nextTier);
    try {
      window.localStorage.setItem(AI_BRAIN_TIER_STORAGE_KEY, nextTier);
      window.dispatchEvent(
        new CustomEvent('platypi:ai-brain-tier-changed', { detail: nextTier })
      );
    } catch {
      // Ignore storage restrictions
    }
    if (nextTier === 'stock' && routingMode === 'cloud-heavy') {
      handleChangeRoutingMode('auto');
    } else if (nextTier === 'upgraded' && routingMode === 'local-only') {
      handleChangeRoutingMode('auto');
    }
  };
  useEffect(() => {
    const onRoutingChanged = (e: Event) => {
      setRoutingMode(normalizeHybridRoutingMode((e as CustomEvent<unknown>).detail, 'auto'));
    };
    const onTierChanged = (e: Event) => {
      setAiBrainTier(normalizeAiBrainTier((e as CustomEvent<unknown>).detail));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === HYBRID_ROUTING_MODE_STORAGE_KEY) {
        setRoutingMode(normalizeHybridRoutingMode(e.newValue, 'auto'));
      } else if (e.key === AI_BRAIN_TIER_STORAGE_KEY) {
        setAiBrainTier(normalizeAiBrainTier(e.newValue));
      }
    };
    window.addEventListener('platypi:routing-mode-changed', onRoutingChanged);
    window.addEventListener('platypi:ai-brain-tier-changed', onTierChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('platypi:routing-mode-changed', onRoutingChanged);
      window.removeEventListener('platypi:ai-brain-tier-changed', onTierChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const [sensitiveData, setSensitiveData] = useState(false);
  const [preferredOllamaModels, setPreferredOllamaModels] = useState<
    Partial<Record<GotchiActorId, string>>
  >(() => {
    try {
      return parseOllamaOverridesJson(
        window.localStorage.getItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY)
      );
    } catch {
      return {};
    }
  });
  const handleChangeGotchiOllamaModel = (gotchiId: GotchiActorId, modelTag: string) => {
    const clean = sanitizeOllamaModelTag(modelTag);
    if (!clean) return;
    setPreferredOllamaModels((prev) => {
      const next = { ...prev };
      if (clean === DEFAULT_GOTCHI_OLLAMA_MODELS[gotchiId]) {
        delete next[gotchiId];
      } else {
        next[gotchiId] = clean;
      }
      try {
        window.localStorage.setItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };
  const handleResetGotchiOllamaModels = () => {
    setPreferredOllamaModels({});
    try {
      window.localStorage.removeItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
  };
  const [lastRouteSummary, setLastRouteSummary] = useState('');
  const [routerStatus, setRouterStatus] = useState<RouterStatusState>({
    llamaCppUrl: 'http://127.0.0.1:8080',
    ollamaUrl: 'http://127.0.0.1:11434',
    hybridRouterUrl: 'http://127.0.0.1:4000',
    localLlamaOnline: false,
    localOllamaOnline: false,
    ollamaModel: null,
    ollamaModels: [],
    usbPythonRouterOnline: false,
    cloudConfigured: true,
    defaultCloudModel: 'gemini-3.5-flash-lite',
    probing: false,
  });
  const [standbyVault, setStandbyVault] = useState<StandbyVaultState>({
    recommendedSlot: 'gpu-14b',
    activeSlot: null,
    bothInstalled: false,
    slots: [
      {
        id: 'edge-4b',
        status: 'not-installed',
        installedFilename: null,
        sizeGb: null,
        ramUsageMb: 0,
        recommendedForHost: false,
      },
      {
        id: 'gpu-14b',
        status: 'not-installed',
        installedFilename: null,
        sizeGb: null,
        ramUsageMb: 0,
        recommendedForHost: true,
      },
    ],
    wakingSlot: null,
    vaultNotice: '',
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const probeRouterStatus = async () => {
    setRouterStatus((prev) => ({ ...prev, probing: true }));
    try {
      const [statusResp, modelsResp] = await Promise.all([
        fetch('/api/router/status'),
        fetch('/api/router/models'),
      ]);
      if (statusResp.ok) {
        const data = await statusResp.json();
        setRouterStatus({
          llamaCppUrl: data.llamaCppUrl || 'http://127.0.0.1:8080',
          ollamaUrl: data.ollamaUrl || 'http://127.0.0.1:11434',
          hybridRouterUrl: data.hybridRouterUrl || 'http://127.0.0.1:4000',
          localLlamaOnline: Boolean(data.localLlamaOnline),
          localOllamaOnline: Boolean(data.localOllamaOnline),
          ollamaModel: typeof data.ollamaModel === 'string' ? data.ollamaModel : null,
          ollamaModels: Array.isArray(data.ollamaModels)
            ? data.ollamaModels.filter((m: unknown): m is string => typeof m === 'string')
            : [],
          usbPythonRouterOnline: Boolean(data.usbPythonRouterOnline),
          cloudConfigured: Boolean(data.cloudConfigured),
          defaultCloudModel:
            typeof data.defaultCloudModel === 'string'
              ? data.defaultCloudModel
              : 'gemini-3.5-flash-lite',
          costStats:
            data.costStats && typeof data.costStats === 'object' ? data.costStats : undefined,
          probing: false,
          hostOs: typeof data.hostOs === 'string' ? data.hostOs : undefined,
          hostArch: typeof data.hostArch === 'string' ? data.hostArch : undefined,
        });
      } else {
        setRouterStatus((prev) => ({ ...prev, probing: false }));
      }
      if (modelsResp.ok) {
        const mData = await modelsResp.json();
        setStandbyVault((prev) => ({
          ...prev,
          recommendedSlot: mData.recommendedSlot === 'edge-4b' ? 'edge-4b' : 'gpu-14b',
          activeSlot: mData.activeSlot === 'edge-4b' || mData.activeSlot === 'gpu-14b' ? mData.activeSlot : null,
          bothInstalled: Boolean(mData.bothInstalled),
          slots: Array.isArray(mData.slots) ? mData.slots : prev.slots,
        }));
      }
      return;
    } catch {
      // Fall back to default state
    }
    setRouterStatus((prev) => ({ ...prev, probing: false }));
  };

  const handleWakeSlot = async (slotId: StandbyModelSlotId) => {
    setStandbyVault((prev) => ({ ...prev, wakingSlot: slotId, vaultNotice: `Waking standby slot ${slotId}...` }));
    try {
      const resp = await fetch('/api/router/models/wake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId }),
      });
      const data = await resp.json();
      setStandbyVault((prev) => ({
        ...prev,
        wakingSlot: null,
        vaultNotice: data.message || data.error || `Standby slot ${slotId} updated.`,
        slots: Array.isArray(data?.standbyVault?.slots) ? data.standbyVault.slots : prev.slots,
      }));
      void probeRouterStatus();
    } catch {
      setStandbyVault((prev) => ({
        ...prev,
        wakingSlot: null,
        vaultNotice: `Could not wake ${slotId}. Start python platypi_router.py on your USB drive first.`,
      }));
    }
  };

  const handleSleepActiveModel = async () => {
    try {
      const resp = await fetch('/api/router/models/sleep', { method: 'POST' });
      const data = await resp.json();
      setStandbyVault((prev) => ({
        ...prev,
        vaultNotice: data.message || data.error || 'Returned local model to 0 MB RAM standby.',
        slots: Array.isArray(data?.standbyVault?.slots) ? data.standbyVault.slots : prev.slots,
      }));
      void probeRouterStatus();
    } catch {
      setStandbyVault((prev) => ({
        ...prev,
        vaultNotice: 'Could not reach local USB router (:4000) to sleep active model.',
      }));
    }
  };

  useEffect(() => {
    void probeRouterStatus();
  }, []);

  const actorActorId: GotchiActorId =
    activeCompanion === 'netgotchi' ? 'cassogotchi' : (activeCompanion as GotchiActorId);
  const actorCast = routeCompanionActor(prompt, actorActorId, autoCastActor);
  const castCompanionId: CompanionId = actorCast.actorId;
  const activeActorProfile = GOTCHI_AI_ACTORS[actorCast.actorId];

  const liveRouteDecision = decideHybridRoute({
    prompt,
    routingMode,
    explicitSensitive: sensitiveData,
    localLlamaOnline: routerStatus.localLlamaOnline,
    cloudConfigured: routerStatus.cloudConfigured,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  });

  const activeProfile =
    COMPANION_PROFILES.find((p) => p.id === castCompanionId) ?? COMPANION_PROFILES[0];
  const activeEvolution = getEvolutionStage(
    activeProfile,
    companionXp[castCompanionId] ?? 0,
    unlockedStages[castCompanionId] ?? 1
  );

  const handleGenerateOffline = (text: string, lang: StudioTargetLanguage = targetLanguage) => {
    setErrorMessage('');
    const result = generateOfflineStudioScript(text, lang);
    setScriptTitle(result.title);
    setScriptSource('Offline Studio');
    setScriptExplanation(result.explanation);
    setRedirected(result.redirected);
    setEditorCode(result.code);
    setWindowsNotes(result.windowsTestNotes);
    setSimulation(simulateScriptExecution(result.code, lang));
    setStatusNotice(`Generated ${lang} script offline and ran automatic safety dry-run.`);

    if (!result.redirected) {
      onEarnGuardedXp(
        activeCompanion,
        `studio:recipe:${result.recipeId}:${lang}`,
        10,
        'one-time',
        `Generated defensive ${lang} recipe with ${activeProfile.name} (+10 XP one-time).`
      );
    }
  };

  const runGeminiAssistant = async (
    text: string,
    lang: StudioTargetLanguage = targetLanguage
  ) => {
    const cleaned = text.trim();
    if (!cleaned) {
      setErrorMessage('Please enter or speak a plain-English defensive goal or diagnostic task.');
      return;
    }

    const castRes = routeCompanionActor(cleaned, actorActorId, autoCastActor);
    if (castRes.autoSwitched) {
      onSelectCompanion(castRes.actorId);
    }
    const actorInfo = GOTCHI_AI_ACTORS[castRes.actorId];

    const pastedDiag = diagnoseShellCommandMismatch(cleaned);
    const hasShellErrorPaste = /command not found|did you mean:|~ \$|~\/downloads/i.test(cleaned);
    if (
      pastedDiag.termuxDetected ||
      pastedDiag.clippedFirstChar ||
      pastedDiag.clippedWiresharkPrefix ||
      (hasShellErrorPaste && (pastedDiag.requiresWindowsPowerShell || pastedDiag.isWiresharkFilter))
    ) {
      const fixedCode =
        lang === 'PowerShell' && !pastedDiag.termuxDetected && pastedDiag.requiresWindowsPowerShell
          ? pastedDiag.repairedCommand
          : pastedDiag.bashAlternative;
      const resolvedLang: StudioTargetLanguage =
        lang === 'PowerShell' && !pastedDiag.termuxDetected && pastedDiag.requiresWindowsPowerShell
          ? 'PowerShell'
          : 'Bash';
      if (resolvedLang !== targetLanguage) {
        setTargetLanguage(resolvedLang);
      }
      setScriptTitle(
        pastedDiag.isWiresharkFilter
          ? 'Wireshark Filter vs Termux (~ $) Fix'
          : 'Termux / Shell Mismatch Fix'
      );
      setScriptSource('Local Shell Diagnostics (0 Coins)');
      setRedirected(false);
      setScriptExplanation(pastedDiag.summary);
      setEditorCode(fixedCode);
      setWindowsNotes([
        'Paste Wireshark display filters (like wlan.rsn.akms.type == 8 ...) ONLY into Wireshark’s Filter bar, or use tshark -r capture.pcap -Y ... in Termux/Linux.',
        'Replace Windows netsh / Write-Host commands with termux-wifi-connectioninfo (Android Termux), nmcli (Kali/Parrot), or ip -br addr.',
      ]);
      setSimulation(simulateScriptExecution(fixedCode, resolvedLang));
      setLastActorLine(`${actorInfo.name}: Fixed your Termux / Wireshark shell mismatch locally at 0 coin cost!`);
      setStatusNotice(`Diagnosed pasted terminal error and generated clean ${resolvedLang} (~ $) commands.`);
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setStatusNotice('');
    setLastActorLine(actorInfo.thinkingLine);
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleaned,
          companion: castRes.actorId,
          targetLanguage: lang,
          routingMode,
          aiBrainTier,
          sensitiveData,
          ollamaModelOverrides: preferredOllamaModels,
        }),
      });

      const { data } = await safeReadJsonResponse<Record<string, any>>(response);
      if (data?.wallet) {
        onWalletUpdated(data.wallet as PublicAiWalletSnapshot);
      }
      if (!response.ok || !data) {
        if (data?.routeInfo?.engineLabel) {
          setLastRouteSummary(`Blocked/Offline: ${data.routeInfo.engineLabel}`);
        }
        if (data?.code === 'MONTHLY_COIN_LIMIT_REACHED') {
          const est = data?.pauseEstimate as
            | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
            | undefined;
          setLastActorLine(
            est
              ? `${actorInfo.name}: Task paused safely (zero overdraft) — add ~${est.recommendedTopUpUpc} UPC (${est.recommendedTopUpUsdFormatted}) to finish.`
              : `${actorInfo.name}: Task paused safely (zero overdraft) — add Urban Poacher Tokens or run local llama.cpp for free.`
          );
          setErrorMessage(
            est?.message || data.error || 'Task paused safely: insufficient Urban Poacher Tokens.'
          );
          onOpenTokenStore('store', est ?? null);
          return;
        }
        if (data?.code === 'GEMINI_PREPAYMENT_DEPLETED') {
          setLastActorLine(
            `${actorInfo.name}: Cloud AI prepayment credits depleted — top up in AI Studio (ai.studio/projects) or switch to Local llama.cpp (:8080).`
          );
          setErrorMessage(
            data.error ||
              'Cloud AI prepayment credits are depleted. Manage billing in AI Studio (https://ai.studio/projects) or use Local llama.cpp / Offline recipes.'
          );
          return;
        }
        if (
          data?.code === 'GEMINI_BILLING_ACCOUNT_ISSUE' ||
          data?.code === 'GEMINI_KEY_INVALID'
        ) {
          setLastActorLine(
            `${actorInfo.name}: Check your Gemini API key or billing in Settings > Secrets — "Generate Offline USB Script" works immediately below.`
          );
          setErrorMessage(
            data.error ||
              'Check your Gemini API key or billing in Settings > Secrets. Offline recipes remain ready.'
          );
          return;
        }
        setLastActorLine(`${actorInfo.name} paused — check Hybrid Router status or use Offline Studio.`);
        setErrorMessage(
          data?.error ||
            `Hybrid AI router returned HTTP ${response.status}. Try "Generate Offline USB Script" below.`
        );
        return;
      }

      const offlineSupplement = buildZeroCostGotchiReply({
        prompt: cleaned,
        companionId: castRes.actorId,
        targetLanguage: lang,
      });
      const nextCode = typeof data.code === 'string' ? data.code : '';
      const engineLabel = data?.routeInfo?.engineLabel || 'Frontier Cloud API (Gemini)';
      const redactedCount = Number(data?.routeInfo?.redactionCount) || 0;
      const rawExpl = [data.explanation, data.answer, data.response, data.summary, data.guidance]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find((v) => v.length > 0 && !isPlaceholderExplanation(v));
      const resolvedExplanation =
        rawExpl && rawExpl.length >= 16 ? rawExpl : offlineSupplement.explanation;
      const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
      setScriptTitle(
        rawTitle && !isPlaceholderExplanation(rawTitle) ? rawTitle : offlineSupplement.title
      );
      setScriptSource(`${actorInfo.name} · ${engineLabel}`);
      setLastRouteSummary(
        redactedCount > 0 ? `Last: ${engineLabel} (${redactedCount} redacted)` : `Last: ${engineLabel}`
      );
      setRedirected(Boolean(data.redirected));
      setScriptExplanation(resolvedExplanation);
      setLastActorLine(
        resolvedExplanation
          ? `${actorInfo.name}: "${resolvedExplanation.slice(0, 140)}${resolvedExplanation.length > 140 ? '...' : ''}"`
          : `${actorInfo.name} finished generating your ${lang} response.`
      );
      setEditorCode(nextCode);
      setWindowsNotes(
        Array.isArray(data.safetyChecklist) && data.safetyChecklist.length > 0
          ? data.safetyChecklist
          : offlineSupplement.safetyChecklist
      );
      setSimulation(simulateScriptExecution(nextCode, lang));
      setStatusNotice(`${actorInfo.name} routed via ${engineLabel} (${lang}) and verified in the Dry-Run Sandbox.`);

      if (!data.redirected) {
        onEarnGuardedXp(
          castRes.actorId,
          `assistant:gemini:${castRes.actorId}`,
          18,
          'cooldown',
          `${actorInfo.name} completed Hybrid AI ${lang} generation via ${engineLabel} (+18 XP).`,
          30_000
        );
      }
    } catch {
      setErrorMessage(
        'Could not reach the server-side Gemini endpoint. Use "Generate Offline USB Script" for immediate local output.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (incomingPrompt.trim()) {
      setPrompt(incomingPrompt);
      void runGeminiAssistant(incomingPrompt, targetLanguage);
      onClearIncomingPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingPrompt]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  const handleToggleVoiceInput = () => {
    setErrorMessage('');
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setStatusNotice(
        'Browser speech dictation is not supported in this preview environment. Type your plain-English goal directly.'
      );
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript ?? '';
        if (spoken.trim()) {
          setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken.trim()}` : spoken.trim()));
          setStatusNotice(`Captured voice prompt: "${spoken.trim()}"`);
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        setStatusNotice('Microphone access declined or unavailable. Type your plain-English goal instead.');
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
      setStatusNotice('Listening... speak your plain-English defensive script goal.');
    } catch {
      setIsListening(false);
      setStatusNotice('Could not start microphone dictation in this browser.');
    }
  };

  const handleConvertEditor = (nextLang: StudioTargetLanguage) => {
    setErrorMessage('');
    const result = convertScriptFormat(editorCode, nextLang);
    if (!result.ok) {
      setErrorMessage(result.blockedReason ?? 'Could not convert script.');
      return;
    }
    setTargetLanguage(nextLang);
    setEditorCode(result.convertedCode);
    setScriptSource('Custom Editor');
    setStatusNotice(result.summary);
    setSimulation(simulateScriptExecution(result.convertedCode, nextLang));
  };

  const handleRunDryRunSandbox = () => {
    setErrorMessage('');
    const result = simulateScriptExecution(editorCode, targetLanguage);
    setSimulation(result);
    setStatusNotice(
      result.safeToTestLocally
        ? `Dry-Run passed (${result.effectivenessScore}% effectiveness · ~${result.estimatedDurationMs} ms). Copy or download to run manually on Windows.`
        : 'Dry-Run flagged safety or syntax issues. Review findings below before testing locally.'
    );
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(editorCode);
      setCopied(true);
      setStatusNotice('Copied script to clipboard — paste into Windows PowerShell or your script runner to test.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setStatusNotice('Clipboard access blocked by browser. Select text inside the script box and press Ctrl+C.');
    }
  };

  const handleDownloadScript = () => {
    const ext = TARGET_LANGUAGES.find((t) => t.id === targetLanguage)?.ext ?? '.txt';
    const filename =
      targetLanguage === 'JSON'
        ? 'platypi_payload.json'
        : `platypi_${targetLanguage.toLowerCase()}_script${ext}`;
    const mimeType =
      targetLanguage === 'JSON' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
    downloadTextFile(editorCode, filename, mimeType);
    setStatusNotice(`Downloaded ${filename} for local Windows testing.`);
  };

  const handleSelectRecipe = (recipe: StudioRecipe) => {
    setErrorMessage('');
    setPrompt(recipe.title);
    const code =
      targetLanguage === 'DuckyScript'
        ? recipe.duckyScript
        : targetLanguage === 'GS'
        ? recipe.gsScript
        : targetLanguage === 'Bash'
        ? recipe.bashScript
        : targetLanguage === 'JSON'
        ? recipe.jsonPayload
        : recipe.powerShell;
    setScriptTitle(recipe.title);
    setScriptSource('Offline Studio');
    setRedirected(false);
    setScriptExplanation(recipe.summary);
    setEditorCode(code);
    setWindowsNotes(recipe.windowsTestNotes);
    setSimulation(simulateScriptExecution(code, targetLanguage));
    setStatusNotice(`Loaded "${recipe.title}" in ${targetLanguage} format.`);
  };

  const handleSelectLegacyTemplate = (tpl: DefensiveTemplate) => {
    setErrorMessage('');
    setPrompt(tpl.title);
    setTargetLanguage('PowerShell');
    setScriptTitle(tpl.title);
    setScriptSource('Offline Studio');
    setRedirected(false);
    setScriptExplanation(tpl.summary);
    setEditorCode(tpl.code);
    setWindowsNotes(tpl.explanationSteps);
    setSimulation(simulateScriptExecution(tpl.code, 'PowerShell'));
  };

  const handleLoadFromConversionTable = (
    code: string,
    targetLang: StudioTargetLanguage,
    summary: string
  ) => {
    setErrorMessage('');
    setTargetLanguage(targetLang);
    setScriptTitle(`Converted ${targetLang} Command`);
    setScriptSource('Universal Conversion Table');
    setRedirected(false);
    setScriptExplanation(summary);
    setEditorCode(code);
    setSimulation(simulateScriptExecution(code, targetLang));
    setStatusNotice(`${summary} Ready to copy or dry-run in the Sandbox below.`);
    const el = document.getElementById('sandbox-script-editor');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <section aria-label="Script Studio, Converter and Safe Dry-Run Sandbox" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div>
          <p className="text-xs font-mono text-[#E65C2E]">
            Plain-English Script Studio · DuckyScript, GS (.gs), PowerShell & JSON Payloads
          </p>
          <h1 className="text-2xl font-display font-bold text-[#F8FAFC] mt-1">
            Script Studio, Universal Converter & Dry-Run Sandbox
          </h1>
          <p className="text-sm text-[#9FB0C3] mt-1 max-w-2xl">
            Paste any command or snippet into the 10-language Conversion Table, or describe a goal in plain English to generate, safety-lint, and dry-run defensive scripts.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#11161D] border border-[#24303D] rounded-lg max-w-full overflow-hidden">
          <button
            type="button"
            aria-label="Scroll previous Gotchi"
            onClick={() => {
              const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
              const prevIdx = (idx - 1 + COMPANION_PROFILES.length) % COMPANION_PROFILES.length;
              onSelectCompanion(COMPANION_PROFILES[prevIdx].id);
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#24303D] text-[#9FB0C3] hover:text-white"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1 overflow-x-auto snap-x scroll-smooth">
            {COMPANION_PROFILES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCompanion(c.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 snap-start ${
                  activeCompanion === c.id
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Scroll next Gotchi"
            onClick={() => {
              const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
              const nextIdx = (idx + 1) % COMPANION_PROFILES.length;
              onSelectCompanion(COMPANION_PROFILES[nextIdx].id);
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#24303D] text-[#9FB0C3] hover:text-white"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Top Full-Width Card: Copy/Paste Universal 10-Language Command Conversion Table */}
      <CommandConversionTablePanel
        routingMode={routingMode}
        sensitiveData={sensitiveData}
        activeCompanion={activeCompanion}
        ollamaModelOverrides={preferredOllamaModels}
        onWalletUpdated={onWalletUpdated}
        onOpenTokenStore={onOpenTokenStore}
        onLoadInSandbox={handleLoadFromConversionTable}
        onEarnGuardedXp={onEarnGuardedXp}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Hybrid AI Router + Plain-English Prompt + Editable Sandbox */}
        <div className="lg:col-span-8 space-y-6">
          <HybridRouterPanel
            aiBrainTier={aiBrainTier}
            onChangeAiBrainTier={handleChangeAiBrainTier}
            routingMode={routingMode}
            onChangeRoutingMode={handleChangeRoutingMode}
            sensitiveData={sensitiveData}
            onToggleSensitiveData={setSensitiveData}
            status={routerStatus}
            standbyVault={standbyVault}
            onProbeStatus={() => void probeRouterStatus()}
            onWakeSlot={(slotId) => void handleWakeSlot(slotId)}
            onSleepActiveModel={() => void handleSleepActiveModel()}
            liveDecision={liveRouteDecision}
            lastRouteSummary={lastRouteSummary}
            aiWallet={aiWallet}
            onOpenTokenStore={onOpenTokenStore}
            preferredOllamaModels={preferredOllamaModels}
            onChangeGotchiOllamaModel={handleChangeGotchiOllamaModel}
            onResetGotchiOllamaModels={handleResetGotchiOllamaModels}
          />

          {/* Live Gotchi AI Actor Stage — Platygotchi, Koalagotchi & Gatorgotchi as the Face of the AI */}
          <div
            data-testid="gotchi-ai-actor-card"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
          >
            <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-[#0B0F14] border border-[#2E3C4E] shrink-0">
              <img
                src={activeEvolution.activeImage}
                alt={`${activeProfile.name} AI Actor portrait`}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${
                  loading ? 'animate-gotchi-skill' : `animate-gotchi-idle-${castCompanionId}`
                }`}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-display font-semibold text-[#F8FAFC]">
                    {activeProfile.name}
                  </span>
                  <span className="text-[11px] font-mono text-[#5EEAD4]">
                    · {activeActorProfile.actorTitle} · S{activeEvolution.current.stage}
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCastActor}
                    onChange={(e) => setAutoCastActor(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-[#334155] bg-[#0B0F14] accent-[#E65C2E]"
                  />
                  <span>Auto-Cast Actor</span>
                </label>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {loading
                  ? activeActorProfile.thinkingLine
                  : lastActorLine || actorCast.reason}
              </p>
              <p className="text-[11px] font-mono text-[#8A9DB2]">
                Specialty: {activeActorProfile.standbyCue} · Preferred Local Slot:{' '}
                <span className="text-[#FDBA74]">{activeActorProfile.preferredStandbySlot}</span>
              </p>
            </div>
          </div>

          {/* Plain-English Generator */}
          <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label
                htmlFor="defensive-prompt-input"
                className="text-sm font-semibold text-[#F8FAFC]"
              >
                Describe your goal in plain English ({activeProfile.name})
              </label>

              <div
                role="group"
                aria-label="Select target payload format"
                className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start sm:self-auto"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setTargetLanguage(lang.id)}
                    aria-pressed={targetLanguage === lang.id}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      targetLanguage === lang.id
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="defensive-prompt-input"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`e.g. "Write a ${targetLanguage} script to inspect my Windows Firewall profiles and Wi-Fi security mode"`}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#E65C2E] focus:ring-2 focus:ring-[#E65C2E]/20"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => void runGeminiAssistant(prompt, targetLanguage)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-60 text-white transition-colors whitespace-nowrap"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Terminal className="w-4 h-4" aria-hidden="true" />
                )}
                {loading
                  ? 'Routing...'
                  : liveRouteDecision.destination === 'local-llama'
                  ? `Generate ${targetLanguage} (Local llama.cpp)`
                  : `Generate ${targetLanguage} (Hybrid AI)`}
              </button>

              <button
                type="button"
                onClick={() => handleGenerateOffline(prompt, targetLanguage)}
                className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                Generate Offline USB Script
              </button>

              <button
                type="button"
                onClick={handleToggleVoiceInput}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  isListening
                    ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5]'
                    : 'border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1]'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                    Stop Voice
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    Speak Plain English
                  </>
                )}
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/40 text-xs text-[#FDE68A]"
              >
                {errorMessage}
              </div>
            )}

            {statusNotice && !errorMessage && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[#14B8A6]/10 border border-[#14B8A6]/35 text-xs text-[#CCFBF1]"
              >
                {statusNotice}
              </div>
            )}
          </div>

          {/* Copy, Paste, Convert & Dry-Run Execution Sandbox */}
          <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#222D3A] pb-4">
              <div>
                <p className="text-xs font-mono text-[#14B8A6]">
                  {scriptSource} · Active Syntax: {targetLanguage}
                </p>
                <h2 className="text-lg font-display font-semibold text-[#F8FAFC] mt-1">
                  {scriptTitle}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadScript}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  Download
                </button>
              </div>
            </div>

            {redirected && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/40 text-xs text-[#FDE68A]">
                <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Defensive safeguard active: offensive or destructive commands are disabled. Showing a safe read-only alternative instead.
                </span>
              </div>
            )}

            <p className="text-xs text-[#CBD5E1] leading-relaxed">{scriptExplanation}</p>

            {/* Editable Copy/Paste Script Box */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="sandbox-script-editor"
                  className="text-xs font-semibold text-[#F8FAFC]"
                >
                  Copy, Paste & Edit Script Box (Dry-Run & Windows Test Prep)
                </label>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#8A9DB2] inline-flex items-center gap-1">
                    <ArrowRightLeft className="w-3 h-3" aria-hidden="true" />
                    Convert to:
                  </span>
                  {TARGET_LANGUAGES.map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => handleConvertEditor(lang.id)}
                      className="px-2 py-1 rounded border border-[#2C3A4B] bg-[#0B0F14] hover:border-[#14B8A6] text-[#CBD5E1] hover:text-white transition-colors"
                    >
                      {lang.id}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                id="sandbox-script-editor"
                rows={8}
                value={editorCode}
                onChange={(e) => {
                  setEditorCode(e.target.value);
                  setScriptSource('Custom Editor');
                }}
                spellCheck={false}
                className="w-full p-4 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#E2E8F0] font-mono text-xs leading-relaxed focus:outline-none focus:border-[#14B8A6]"
              />

              {(() => {
                const diag = diagnoseShellCommandMismatch(editorCode);
                if (
                  !diag.clippedFirstChar &&
                  !diag.clippedWiresharkPrefix &&
                  !diag.requiresWindowsPowerShell &&
                  !diag.isWiresharkFilter &&
                  !diag.termuxDetected
                ) {
                  return null;
                }
                const heading = diag.isWiresharkFilter
                  ? diag.requiresWindowsPowerShell
                    ? 'Wireshark Filter + Termux Shell Mismatch:'
                    : 'Wireshark GUI Display Filter Only (Not ~ $ Shell):'
                  : diag.clippedFirstChar
                  ? 'Clipped Cmdlet + Shell Check:'
                  : diag.termuxDetected
                  ? 'Android Termux (~ $) Mismatch:'
                  : 'Windows PowerShell Only:';
                return (
                  <div
                    data-testid="shell-compatibility-banner"
                    className="rounded-lg bg-[#1C120D] border border-[#E65C2E]/40 px-3.5 py-2.5 text-xs text-[#FDBA74] flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <span className="leading-relaxed">
                      <strong>{heading}</strong> {diag.summary}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {diag.clippedFirstChar && (
                        <button
                          type="button"
                          onClick={() => handleConvertEditor('PowerShell')}
                          className="px-2.5 py-1 rounded bg-[#E65C2E] text-white font-semibold text-[11px]"
                        >
                          Repair Get-Net... (PowerShell)
                        </button>
                      )}
                      {diag.isWiresharkFilter && diag.tsharkAlternative && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetLanguage('Bash');
                            setEditorCode(diag.tsharkAlternative);
                            setScriptExplanation(
                              'Wrapped Wireshark display filter inside tshark for Android Termux / Kali / Linux (~ $).'
                            );
                            setSimulation(simulateScriptExecution(diag.tsharkAlternative, 'Bash'));
                            setStatusNotice('Wrapped filter in tshark -r capture.pcap -Y for ~ $ terminal.');
                          }}
                          className="px-2.5 py-1 rounded bg-[#F59E0B] text-[#0B0F14] font-semibold text-[11px]"
                        >
                          Wrap in tshark (~ $)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleConvertEditor('Bash')}
                        className="px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold text-[11px]"
                      >
                        Convert to Termux / Bash (~ $)
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRunDryRunSandbox}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Run Dry-Run Simulation & Safety Check
              </button>

              <p className="text-[11px] text-[#8A9DB2]">
                Browser sandbox validates syntax & safety without altering your host OS; paste verified output into Windows PowerShell to run locally.
              </p>
            </div>

            {/* Dry-Run Simulation Output & Effectiveness Report */}
            {simulation && (
              <div
                className="pt-4 border-t border-[#222D3A] space-y-4"
                data-testid="dry-run-results"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                  <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                    <div className="text-[11px] font-sans text-[#8A9DB2]">Safety Verdict</div>
                    <div
                      className={`mt-1 font-semibold inline-flex items-center gap-1 ${
                        simulation.safeToTestLocally ? 'text-[#22C55E]' : 'text-[#F87171]'
                      }`}
                    >
                      {simulation.safeToTestLocally ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Safe Read-Only
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                          Blocked
                        </>
                      )}
                    </div>
                  </div>
                  <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                    <div className="text-[11px] font-sans text-[#8A9DB2]">Effectiveness</div>
                    <div className="mt-1 font-semibold text-[#F8FAFC]">
                      {simulation.effectivenessScore}%
                    </div>
                  </div>
                  <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                    <div className="text-[11px] font-sans text-[#8A9DB2]">Est. Runtime</div>
                    <div className="mt-1 font-semibold text-[#14B8A6]">
                      {simulation.estimatedDurationMs} ms
                    </div>
                  </div>
                  <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3">
                    <div className="text-[11px] font-sans text-[#8A9DB2]">Executable Steps</div>
                    <div className="mt-1 font-semibold text-[#F8FAFC]">
                      {simulation.executableSteps}
                    </div>
                  </div>
                </div>

                {simulation.safetyFindings.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/40 space-y-1 text-xs text-[#FCA5A5]">
                    <p className="font-semibold">Safety Findings (Blocked):</p>
                    <ul className="list-disc pl-4 space-y-1">
                      {simulation.safetyFindings.map((finding) => (
                        <li key={finding}>{finding}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {simulation.syntaxWarnings.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/35 space-y-1 text-xs text-[#FDE68A]">
                    <p className="font-semibold">Syntax & Timing Suggestions:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      {simulation.syntaxWarnings.map((warn) => (
                        <li key={warn}>{warn}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#CBD5E1]">
                    Simulated Execution Trace ({simulation.language})
                  </h3>
                  <pre className="p-3.5 rounded-lg bg-[#090C10] border border-[#222D3A] text-[#5EEAD4] font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {simulation.simulatedConsoleOutput.join('\n')}
                  </pre>
                </div>

                {windowsNotes.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#F8FAFC]">
                      How to Test Safely on Your Windows Machine
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#CBD5E1]">
                      {windowsNotes.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick-Load Recipes for DuckyScript / GS / PowerShell */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Starter Payload Recipes
              </h2>
              <p className="text-xs text-[#8A9DB2] mt-0.5">
                Click any verified defensive recipe to load it directly in {targetLanguage}.
              </p>
            </div>

            <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
              {STUDIO_RECIPES.map((recipe) => (
                <div key={recipe.id} className="py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSelectRecipe(recipe)}
                    className="text-left w-full group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14B8A6]"
                  >
                    <div className="text-xs font-mono text-[#14B8A6]">
                      DuckyScript · GS · PowerShell · Bash (~ $) · JSON
                    </div>
                    <div className="text-sm font-semibold text-[#F8FAFC] group-hover:text-[#E65C2E] transition-colors mt-0.5">
                      {recipe.title}
                    </div>
                    <p className="text-xs text-[#9FB0C3] mt-1 line-clamp-2">{recipe.summary}</p>
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Offline USB Diagnostic Templates
              </h2>
              <p className="text-xs text-[#8A9DB2] mt-0.5">
                Zero-network read-only commands for portable USB field sessions.
              </p>
            </div>

            <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
              {DEFENSIVE_SCRIPT_TEMPLATES.map((tpl) => (
                <div key={tpl.id} className="py-3">
                  <button
                    type="button"
                    onClick={() => handleSelectLegacyTemplate(tpl)}
                    className="text-left w-full group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14B8A6]"
                  >
                    <div className="text-xs font-mono text-[#E65C2E]">
                      {tpl.category} · {tpl.shell}
                    </div>
                    <div className="text-sm font-semibold text-[#F8FAFC] group-hover:text-[#14B8A6] transition-colors mt-0.5">
                      {tpl.title}
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
