import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cookie,
  Copy,
  Cpu,
  Flame,
  Gamepad2,
  LayoutGrid,
  Loader2,
  Lock,
  Moon,
  Palette,
  Shield,
  Sliders,
  Sparkles,
  Store,
  Terminal,
  Zap,
} from 'lucide-react';
import { playSoundCue } from '../utils/soundEffectsEngine';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import {
  AI_BRAIN_TIER_SPECS,
  AI_BRAIN_TIER_STORAGE_KEY,
  type AiBrainTier,
  buildZeroCostGotchiReply,
  HYBRID_ROUTING_MODE_STORAGE_KEY,
  isPlaceholderExplanation,
  normalizeAiBrainTier,
  normalizeHybridRoutingMode,
} from '../utils/aiCostSaverLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';
import {
  convertScriptFormat,
  diagnoseShellCommandMismatch,
} from '../utils/scriptStudioLogic';
import {
  type HybridRoutingMode,
  parseOllamaOverridesJson,
  PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY,
} from '../utils/hybridRouterLogic';
import {
  CaptureRecord,
  COMPANION_PROFILES,
  CompanionId,
  CompanionProfile,
  DefenseChecklistItem,
  DefenseEvent,
  EvolutionStageNumber,
  GEAR_CATALOG,
  GearSlot,
} from '../data/seedData';
import {
  buildGotchiImageFilter,
  CYBERPUNK_LAYOUTS,
  CYBERPUNK_THEMES,
  CyberpunkLayoutId,
  CyberpunkThemeId,
  GOTCHI_HAIR_STYLES,
  GOTCHI_HEADWEAR_OPTIONS,
  GOTCHI_SKIN_FINISHES,
  GOTCHI_SKIN_TONES,
  GotchiAppearance,
} from '../utils/cyberpunkThemes';
import { GotchiAvatarOverlay } from './GotchiAvatarOverlay';
import { computeOverlayMotionStyle } from '../utils/gotchiHeadAnchors';
import { LivingGotchiCanvas } from './LivingGotchiCanvas';
import { Pi5DashboardHeader } from './Pi5DashboardHeader';
import { CockpitNextStepsDeck } from './CockpitNextStepsDeck';
import { CompanionStatusLogsPanel } from './CompanionStatusLogsPanel';
import { CompanionToolsetPanel } from './CompanionToolsetPanel';
import { getCompanionToolsetProfile } from '../utils/portableDashboardEngine';
import type { LivingActionState } from '../utils/livingGotchiMotion';
import {
  computePi5AvatarBudget,
  deriveDynamicGotchiAvatarState,
} from '../utils/dynamicGotchiAvatarLogic';
import {
  normalizePi5RuntimeProfile,
  PI5_RUNTIME_PROFILE_STORAGE_KEY,
  type Pi5RuntimeProfileId,
  type Pi5RuntimeTelemetrySnapshot,
} from '../utils/pi5StandaloneFramework';
import {
  calculateLevelFromXp,
  computeCompanionStats,
  countEquippedTier2Gear,
  getEvolutionStage,
} from '../utils/workbenchLogic';
import {
  CareActionType,
  checkCareEligibility,
  CompanionVitals,
  deriveCompanionMood,
  SkillRunRecord,
} from '../utils/tamagotchiEngine';
import {
  DomainXpMap,
  evaluateDeepEvolutionReadiness,
  OperationTallyReceipt,
} from '../utils/fieldOperationsEngine';
import {
  FieldOperationRunner,
  OperationWorkspaceSideEffect,
} from './FieldOperationRunner';
import { GOTCHI_AI_ACTORS, type GotchiActorId } from '../utils/hybridRouterLogic';
import { CyberBondAcademyPanel } from './CyberBondAcademyPanel';
import {
  type BondRitualId,
  buildCompanionIntelligenceContext,
  type CompanionChatTurn,
  computeOverallCyberIq,
  type CyberBondWorkspaceState,
  type CyberHatLens,
  type CyberIntelligenceDrill,
  evaluateBondTier,
  HAT_LENS_META,
  type MemoryCategory,
} from '../utils/cyberBondEngine';
import type {
  MonthlyCtfChallenge,
  MonthlyCtfWorkspaceState,
} from '../utils/monthlyCtfEngine';
import {
  buildCompanionSquadContext,
  type GotchiSquadWorkspaceState,
  type SquadAssemblyPlan,
  type SquadMissionReceipt,
  type SquadSizeCap,
} from '../utils/gotchiSquadEngine';
import { loadHardwareInventory } from '../utils/hardwareInventoryEngine';
import {
  loadGithubToolMastery,
  recommendGithubToolsForJob,
} from '../utils/githubToolsEngine';

interface CockpitAiReply {
  actorName: string;
  title: string;
  explanation: string;
  code: string;
  safetyChecklist?: string[];
  engineLabel: string;
  shellLabel: string;
  prompt: string;
  consultedSpecialists?: Array<{ name: string; reason: string; tools: string[] }>;
}

interface Gotchi3DStageProps {
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  companionXp: Record<CompanionId, number>;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  vitals: Record<CompanionId, CompanionVitals>;
  equippedGear: Record<CompanionId, Record<GearSlot, string>>;
  appearances: Record<CompanionId, GotchiAppearance>;
  onUpdateAppearance: (companionId: CompanionId, patch: Partial<GotchiAppearance>) => void;
  onResetAppearance: (companionId: CompanionId) => void;
  cyberThemeId: CyberpunkThemeId;
  layoutId: CyberpunkLayoutId;
  onSelectCyberTheme: (themeId: CyberpunkThemeId, syncLayout?: boolean) => void;
  onSelectLayout: (layoutId: CyberpunkLayoutId) => void;
  skillRuns: SkillRunRecord[];
  successfulSkillCounts: Record<CompanionId, number>;
  highGradeOpsCounts: Record<CompanionId, number>;
  operationStreaks: Record<CompanionId, number>;
  domainXp: Record<CompanionId, DomainXpMap>;
  skillMastery: Record<string, number>;
  operationReceipts: OperationTallyReceipt[];
  lastSkillIds: Record<CompanionId, string | null>;
  cooldowns: Record<string, number>;
  captures: CaptureRecord[];
  checklist: DefenseChecklistItem[];
  events: DefenseEvent[];
  onCareAction: (
    companionId: CompanionId,
    action: CareActionType
  ) => { allowed: boolean; message: string };
  onCommitOperationTally: (payload: {
    companionId: CompanionId;
    receipt: OperationTallyReceipt;
    nextVitals: CompanionVitals;
    nextStreak: number;
    nextSkillMasteryPoints: number;
    skillRunRecord: SkillRunRecord;
    sideEffect: OperationWorkspaceSideEffect;
  }) => void;
  onEquipGear: (companionId: CompanionId, slot: GearSlot, gearId: string) => void;
  onTriggerEvolution: (companionId: CompanionId) => boolean;
  onDispatchPrompt: (prompt: string) => void;
  onEarnGuardedXp: (
    companionId: CompanionId,
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
  onOpenSpecialtyLab: (tab: CompanionProfile['defaultTab'] | 'assistant') => void;
  recentLog: string;
  aiWallet: PublicAiWalletSnapshot | null;
  onWalletUpdated: (next: PublicAiWalletSnapshot) => void;
  onOpenTokenStore: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  cyberBondState: CyberBondWorkspaceState;
  onUpdateCallsign: (callsign: string) => void;
  onSelectHatLens: (companionId: CompanionId, lens: CyberHatLens) => void;
  onRunBondRitual: (
    companionId: CompanionId,
    ritualId: BondRitualId
  ) => { ok: boolean; message: string };
  onAddMemory: (
    companionId: CompanionId,
    text: string,
    category: MemoryCategory
  ) => { ok: boolean; error?: string };
  onRemoveMemory: (companionId: CompanionId, memoryId: string) => void;
  onSubmitCyberDrill: (
    companionId: CompanionId,
    drill: CyberIntelligenceDrill,
    selectedOptionId: string
  ) => {
    correct: boolean;
    xpEarned: number;
    iqEarned: number;
    bondEarned: number;
    firstTimeMastery: boolean;
    codexUnlocked: string | null;
  };
  onRecordConversationTurn: (companionId: CompanionId, turn: CompanionChatTurn) => void;
  onClearConversationHistory: (companionId: CompanionId) => void;
  monthlyCtfState: MonthlyCtfWorkspaceState;
  onSubmitCtfFlag: (
    companionId: CompanionId,
    challenge: MonthlyCtfChallenge,
    submittedFlag: string
  ) => {
    ok: boolean;
    alreadySolved?: boolean;
    stageAdvanced?: boolean;
    currentStageIndex: number;
    totalStages: number;
    challengeCompleted?: boolean;
    feedback: string;
    xpAwarded: number;
    epAwarded: number;
    bondAwarded: number;
    iqAwarded: number;
    seasonBonusUnlocked?: boolean;
  };
  onRevealCtfHint: (companionId: CompanionId, challengeId: string, level: 1 | 2) => void;
  gotchiSquadState: GotchiSquadWorkspaceState;
  onChangePreferredSquadCap: (cap: SquadSizeCap) => void;
  onDeploySquadOperation: (
    plan: SquadAssemblyPlan,
    missionTitle: string
  ) => {
    receipt: SquadMissionReceipt;
    summary: string;
  };
  onConsultSquadInChat: (leadId: CompanionId, consultedIds: CompanionId[], topic: string) => void;
  onOpenPi5Studio?: () => void;
  reducedMotion?: boolean;
  onOpenToolsHub?: (tab?: 'tools' | 'accessibility') => void;
  onNavigateTab?: (tabId: string, cliCommand?: string) => void;
}

type LoadoutBayTab = GearSlot | 'skin' | 'style';

const BAY_TAB_LABELS: Record<LoadoutBayTab, string> = {
  head: 'Optics & Headgear',
  rig: 'Core Rig',
  module: 'Utility Module',
  skin: 'Skin & Tone',
  style: 'Hair & Hats',
};

type MotionState = LivingActionState;

const PET_REACTION_LINES: Record<CompanionId, string[]> = {
  platygotchi: [
    'Platygotchi chirps happily and wiggles its armored tail!',
    'Platygotchi leans into your hand — dorsal telemetry fins humming.',
  ],
  koalagotchi: [
    'Koalagotchi nods along to a clean Bluetooth beat and grins!',
    'Koalagotchi tilts its fluffy ears toward you with a happy purr.',
  ],
  gatorgotchi: [
    'Gatorgotchi gives a proud tail thump and flashes a confident grin.',
    'Gatorgotchi adjusts its amber shades — privacy shield holding steady!',
  ],
  dingogotchi: [
    'Dingogotchi perks both ears up and wags its tail with sharp focus!',
    'Dingogotchi calibrates its optic lens and gives a friendly yip.',
  ],
  echidnagotchi: [
    'Echidnagotchi softens its quills and beams with a bright cyan glow!',
    'Echidnagotchi gives a delighted snuffle — audit core energized.',
  ],
  wombatgotchi: [
    'Wombatgotchi chuckles softly while its AR visor flashes green!',
    'Wombatgotchi gives a sturdy shoulder bump — hardware bench ready.',
  ],
  tassiegotchi: [
    'Tassiegotchi adjusts its amber tactical monocle and flashes a sharp grin!',
    'Tassiegotchi taps its collector satchel — ready to hunt and triage clean scopes.',
  ],
  cassogotchi: [
    'CassoGotchi flashes its electric-blue neural casque and lets out a deep territorial rumble!',
    'CassoGotchi sweeps BGP routing tables and OpenWrt rogue AP logs — infrastructure locked down.',
  ],
  netgotchi: [
    'Netgotchi recalibrates its subnet reticle and gives a confident nod!',
    'Netgotchi checks BGP routing tables — infrastructure security locked and loaded.',
  ],
};

export const Gotchi3DStage: React.FC<Gotchi3DStageProps> = ({
  activeCompanion,
  onSelectCompanion,
  companionXp,
  unlockedStages,
  vitals,
  equippedGear,
  appearances,
  onUpdateAppearance,
  onResetAppearance,
  cyberThemeId,
  layoutId,
  onSelectCyberTheme,
  onSelectLayout,
  skillRuns,
  successfulSkillCounts,
  highGradeOpsCounts,
  operationStreaks,
  domainXp,
  skillMastery,
  operationReceipts,
  lastSkillIds,
  cooldowns,
  captures,
  checklist,
  events,
  onCareAction,
  onCommitOperationTally,
  onEquipGear,
  onTriggerEvolution,
  onDispatchPrompt,
  onEarnGuardedXp,
  onOpenSpecialtyLab,
  recentLog,
  aiWallet,
  onWalletUpdated,
  onOpenTokenStore,
  cyberBondState,
  onUpdateCallsign,
  onSelectHatLens,
  onRunBondRitual,
  onAddMemory,
  onRemoveMemory,
  onSubmitCyberDrill,
  onRecordConversationTurn,
  onClearConversationHistory,
  monthlyCtfState,
  onSubmitCtfFlag,
  onRevealCtfHint,
  gotchiSquadState,
  onChangePreferredSquadCap,
  onDeploySquadOperation,
  onConsultSquadInChat,
  onOpenPi5Studio,
  reducedMotion = false,
  onOpenToolsHub,
  onNavigateTab,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [pointerTarget, setPointerTarget] = useState({ x: 0, y: 0 });
  const [petCount, setPetCount] = useState(0);
  const [pi5ProfileId, setPi5ProfileId] = useState<Pi5RuntimeProfileId>(() => {
    try {
      const urlProfile = new URLSearchParams(window.location.search).get('profile');
      if (urlProfile === 'balanced' || urlProfile === 'performance' || urlProfile === 'eco') {
        return urlProfile;
      }
      return normalizePi5RuntimeProfile(
        window.localStorage.getItem(PI5_RUNTIME_PROFILE_STORAGE_KEY)
      );
    } catch {
      return 'balanced';
    }
  });
  const [pi5Telemetry, setPi5Telemetry] = useState<Pi5RuntimeTelemetrySnapshot | null>(null);
  const handlePi5TelemetryUpdate = React.useCallback(
    (snapshot: Pi5RuntimeTelemetrySnapshot | null) => {
      setPi5Telemetry(snapshot);
    },
    []
  );
  const stageRailRef = useRef<HTMLDivElement | null>(null);
  const agentRailRef = useRef<HTMLDivElement | null>(null);
  const overlayMotionRef = useRef<HTMLDivElement | null>(null);
  const handleHeadPoseTransform = React.useCallback(
    (dxNorm: number, dyNorm: number, tiltRad: number) => {
      if (overlayMotionRef.current) {
        overlayMotionRef.current.style.transform = computeOverlayMotionStyle(
          dxNorm,
          dyNorm,
          tiltRad
        );
      }
    },
    []
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(PI5_RUNTIME_PROFILE_STORAGE_KEY, pi5ProfileId);
    } catch {
      // Ignore storage access restrictions
    }
  }, [pi5ProfileId]);
  useEffect(() => {
    window.requestAnimationFrame(() => {
      const centerInRail = (rail: HTMLDivElement | null, selector: string) => {
        if (!rail) return;
        const item = rail.querySelector<HTMLElement>(selector);
        if (!item) return;
        const targetLeft = item.offsetLeft - rail.clientWidth / 2 + item.offsetWidth / 2;
        rail.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
      };
      centerInRail(stageRailRef.current, `[data-testid="stage-scroll-gotchi-${activeCompanion}"]`);
      centerInRail(agentRailRef.current, `[data-testid="agent-scroll-gotchi-${activeCompanion}"]`);
    });
  }, [activeCompanion, reducedMotion]);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [cockpitShellTarget, setCockpitShellTarget] = useState<'Auto' | 'PowerShell' | 'Bash'>(() => {
    try {
      const saved = window.localStorage.getItem('platypi_shell_target');
      if (saved === 'PowerShell' || saved === 'Bash' || saved === 'Auto') return saved;
    } catch {
      // Ignore storage access restrictions
    }
    return 'Auto';
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('platypi_shell_target', cockpitShellTarget);
    } catch {
      // Ignore storage access restrictions
    }
  }, [cockpitShellTarget]);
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
  const [sensitiveData, setSensitiveData] = useState(false);

  const handleSelectRoutingMode = (nextMode: HybridRoutingMode) => {
    setRoutingMode(nextMode);
    try {
      window.localStorage.setItem(HYBRID_ROUTING_MODE_STORAGE_KEY, nextMode);
      window.dispatchEvent(
        new CustomEvent('platypi:routing-mode-changed', { detail: nextMode })
      );
    } catch {
      // Ignore storage access restrictions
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

  const handleSelectAiBrainTier = (nextTier: AiBrainTier) => {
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
      handleSelectRoutingMode('auto');
    } else if (nextTier === 'upgraded' && routingMode === 'local-only') {
      handleSelectRoutingMode('auto');
    }
  };

  useEffect(() => {
    const onRoutingChanged = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      setRoutingMode(normalizeHybridRoutingMode(detail, 'auto'));
    };
    const onTierChanged = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      setAiBrainTier(normalizeAiBrainTier(detail));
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
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState<CockpitAiReply | null>(null);
  const [replyCopied, setReplyCopied] = useState(false);
  const [aiError, setAiError] = useState('');
  const [imageErrorMap, setImageErrorMap] = useState<Record<string, boolean>>({});
  const [activeBayTab, setActiveBayTab] = useState<LoadoutBayTab>('head');
  const [motionState, setMotionState] = useState<MotionState>('idle');
  const [reactionText, setReactionText] = useState('');
  const [idleSpeechIndex, setIdleSpeechIndex] = useState(0);
  const [evolutionBanner, setEvolutionBanner] = useState('');
  const [showEvolutionTrial, setShowEvolutionTrial] = useState(false);
  const [evolutionBurstNonce, setEvolutionBurstNonce] = useState(0);
  const [requestedAcademyTab, setRequestedAcademyTab] = useState<{
    tab: 'bond' | 'squad' | 'ctf' | 'drills' | 'codex';
    nonce: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const operationsRef = useRef<HTMLDivElement | null>(null);
  const careDeckRef = useRef<HTMLDivElement | null>(null);
  const gearBayRef = useRef<HTMLDivElement | null>(null);
  const aiConsoleRef = useRef<HTMLDivElement | null>(null);
  const academyRef = useRef<HTMLDivElement | null>(null);

  // Tick every 1s while any cooldown is active so timers count down smoothly
  useEffect(() => {
    const hasActiveCooldown = Object.values(cooldowns).some((exp) => exp > Date.now());
    if (!hasActiveCooldown) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [cooldowns]);

  const profile =
    COMPANION_PROFILES.find((p) => p.id === activeCompanion) ?? COMPANION_PROFILES[0];
  const xp = companionXp[activeCompanion];
  const currentUnlockedStage = unlockedStages[activeCompanion];
  const activeVitals = vitals[activeCompanion];
  const activeDomainXp = domainXp[activeCompanion];
  const mood = deriveCompanionMood(activeVitals);
  const levelInfo = calculateLevelFromXp(xp);
  const evolution = getEvolutionStage(profile, xp, currentUnlockedStage);
  const stats = computeCompanionStats(
    activeCompanion,
    xp,
    equippedGear[activeCompanion],
    currentUnlockedStage,
    activeDomainXp
  );
  const tier2GearCount = countEquippedTier2Gear(activeCompanion, equippedGear[activeCompanion]);
  const companionEvolutionPoints = monthlyCtfState.evolutionPoints[activeCompanion] ?? 0;
  const readiness = evaluateDeepEvolutionReadiness({
    profile,
    currentStage: currentUnlockedStage,
    xp,
    bond: activeVitals.bond,
    successfulSkillRuns: successfulSkillCounts[activeCompanion],
    highGradeOpsCount: highGradeOpsCounts[activeCompanion],
    domainXp: activeDomainXp,
    equippedTier2GearCount: tier2GearCount,
    evolutionPoints: companionEvolutionPoints,
  });
  const slotItems =
    activeBayTab === 'head' || activeBayTab === 'rig' || activeBayTab === 'module'
      ? GEAR_CATALOG.filter(
          (item) => item.companionId === activeCompanion && item.slot === activeBayTab
        )
      : [];
  const activeAppearance = appearances[activeCompanion];
  const equippedHeadItem = GEAR_CATALOG.find(
    (g) => g.id === equippedGear[activeCompanion].head
  );
  const equippedRigItem = GEAR_CATALOG.find(
    (g) => g.id === equippedGear[activeCompanion].rig
  );
  const equippedModuleItem = GEAR_CATALOG.find(
    (g) => g.id === equippedGear[activeCompanion].module
  );
  const equippedHeadTier: 1 | 2 | 3 = equippedHeadItem?.tier ?? 1;
  const equippedTiers = {
    head: equippedHeadTier,
    rig: (equippedRigItem?.tier ?? 1) as 1 | 2 | 3,
    module: (equippedModuleItem?.tier ?? 1) as 1 | 2 | 3,
  };
  const activeToneSpec =
    GOTCHI_SKIN_TONES.find((t) => t.id === activeAppearance.skinTone) ?? GOTCHI_SKIN_TONES[0];
  const activeHairSpec =
    GOTCHI_HAIR_STYLES.find((h) => h.id === activeAppearance.hairStyle) ?? GOTCHI_HAIR_STYLES[0];
  const activeHeadSpec =
    GOTCHI_HEADWEAR_OPTIONS.find((w) => w.id === activeAppearance.headwear) ??
    GOTCHI_HEADWEAR_OPTIONS[0];

  const feedCheck = checkCareEligibility({
    companionId: activeCompanion,
    vitals: activeVitals,
    action: 'feed',
    cooldowns,
    nowMs,
  });
  const playCheck = checkCareEligibility({
    companionId: activeCompanion,
    vitals: activeVitals,
    action: 'play',
    cooldowns,
    nowMs,
  });
  const restCheck = checkCareEligibility({
    companionId: activeCompanion,
    vitals: activeVitals,
    action: 'rest',
    cooldowns,
    nowMs,
  });

  const prevStageRef = useRef<Record<CompanionId, number>>({
    platygotchi: unlockedStages.platygotchi,
    koalagotchi: unlockedStages.koalagotchi,
    gatorgotchi: unlockedStages.gatorgotchi,
    dingogotchi: unlockedStages.dingogotchi,
    echidnagotchi: unlockedStages.echidnagotchi,
    wombatgotchi: unlockedStages.wombatgotchi,
    tassiegotchi: unlockedStages.tassiegotchi,
    cassogotchi: unlockedStages.cassogotchi,
    netgotchi: unlockedStages.netgotchi,
  });

  // Cycle spontaneous Tamagotchi speech lines
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIdleSpeechIndex((idx) => (idx + 1) % profile.idleLines.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [profile.idleLines.length, activeCompanion]);

  // Detect evolution surge when stage increases and trigger particle burst + crossfade morph
  useEffect(() => {
    const previous = prevStageRef.current[activeCompanion];
    if (evolution.current.stage > previous) {
      prevStageRef.current[activeCompanion] = evolution.current.stage;
      setMotionState('evolve');
      setEvolutionBurstNonce((n) => n + 1);
      playSoundCue('evolution-unlock');
      setEvolutionBanner(
        `${profile.name} evolved into Stage ${evolution.current.stage}: ${evolution.current.title}!`
      );
      const t = window.setTimeout(() => setMotionState('idle'), 2700);
      return () => window.clearTimeout(t);
    }
    prevStageRef.current[activeCompanion] = evolution.current.stage;
  }, [activeCompanion, evolution.current.stage, evolution.current.title, profile.name]);

  const triggerMotion = (state: MotionState, durationMs: number, message: string) => {
    setMotionState(state);
    setReactionText(message);
    window.setTimeout(() => {
      setMotionState((cur) => (cur === state ? 'idle' : cur));
    }, durationMs);
  };

  const handleCareClick = (action: CareActionType) => {
    const feedback = onCareAction(activeCompanion, action);
    setNowMs(Date.now());
    if (!feedback.allowed) {
      setReactionText(feedback.message);
      return;
    }
    const label =
      action === 'feed'
        ? `Fed ${profile.favoriteSnack} (${feedback.message})`
        : action === 'play'
        ? `Sparred with ${profile.name} (${feedback.message})`
        : `${profile.name} rested (${feedback.message})`;
    triggerMotion(action, action === 'rest' ? 1400 : 750, label);
  };

  const handleJumpToGateTarget = (target: 'operations' | 'care' | 'gear' | 'lab') => {
    if (target === 'lab') {
      onOpenSpecialtyLab(profile.defaultTab);
      return;
    }
    if (target === 'gear') {
      setActiveBayTab('head');
      gearBayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setReactionText('Equip Tier 2+ modules in the Modular Gear Bay to unlock higher stages.');
      return;
    }
    if (target === 'care') {
      careDeckRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setReactionText('Use Feed, Spar, or Rest cycles and Grade A/S field ops to build Bond.');
      return;
    }
    operationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setReactionText('Launch a live Field Operation and claim the tally to advance this gate.');
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -relY * 3.5, y: relX * 4.5 });
    setPointerTarget({
      x: Math.max(-1, Math.min(1, relX * 2)),
      y: Math.max(-1, Math.min(1, relY * 2)),
    });
  };

  const handlePetGotchi = () => {
    const lines = PET_REACTION_LINES[activeCompanion];
    const line = lines[petCount % lines.length];
    setPetCount((c) => c + 1);
    playSoundCue('care-pat');
    triggerMotion('pet', 850, line);
  };

  const actorKey: GotchiActorId = activeCompanion === 'netgotchi' ? 'cassogotchi' : (activeCompanion as GotchiActorId);
  const actorProfile = GOTCHI_AI_ACTORS[actorKey] ?? GOTCHI_AI_ACTORS.platygotchi;
  const activeHatLens = cyberBondState.activeHatLens[activeCompanion] ?? 'purple-mentor';
  const activeLensMeta = HAT_LENS_META[activeHatLens];
  const activeMemories = cyberBondState.bondMemories[activeCompanion] ?? [];
  const activeCompletedDrills = cyberBondState.completedDrillIds[activeCompanion] ?? [];
  const activeCodex = cyberBondState.learnedCodex[activeCompanion] ?? [];
  const activeCyberIq = cyberBondState.cyberIq[activeCompanion] ?? { red: 30, blue: 30, ethical: 30 };
  const activeBondTier = evaluateBondTier({
    bondScore: activeVitals.bond,
    memoryCount: activeMemories.length,
    completedDrillCount: activeCompletedDrills.length,
  });
  const activeOverallIq = computeOverallCyberIq(
    activeCyberIq,
    activeBondTier.tier,
    activeCodex.length
  );
  const activeConversation = cyberBondState.conversationHistory[activeCompanion] ?? [];

  const handleAskCompanionDirect = async (promptText: string) => {
    const cleaned = promptText.trim();
    if (!cleaned || aiBusy) return;
    setAiBusy(true);
    setAiError('');
    setMotionState('skill');
    setReactionText(actorProfile.thinkingLine);

    // Instant client-side diagnosis if the user pasted Termux errors, Wireshark filters, clipped cmdlets, or Bash "command not found"
    const pastedDiag = diagnoseShellCommandMismatch(cleaned);
    const hasShellErrorPaste = /command not found|did you mean:|~ \$|~\/downloads/i.test(cleaned);
    const effectiveShellTarget: 'Auto' | 'PowerShell' | 'Bash' =
      cockpitShellTarget === 'Auto' && (pastedDiag.termuxDetected || hasShellErrorPaste)
        ? 'Bash'
        : cockpitShellTarget;

    if (effectiveShellTarget !== cockpitShellTarget) {
      setCockpitShellTarget(effectiveShellTarget);
    }

    if (
      pastedDiag.clippedFirstChar ||
      pastedDiag.clippedWiresharkPrefix ||
      pastedDiag.termuxDetected ||
      (hasShellErrorPaste && (pastedDiag.requiresWindowsPowerShell || pastedDiag.isWiresharkFilter))
    ) {
      const usePowerShellFix =
        effectiveShellTarget === 'PowerShell' &&
        pastedDiag.requiresWindowsPowerShell &&
        !pastedDiag.termuxDetected;

      setAiReply({
        actorName: profile.name,
        title: pastedDiag.isWiresharkFilter
          ? 'Wireshark Filter vs Termux (~ $) Fix'
          : 'Termux / Shell Mismatch Fix',
        explanation: pastedDiag.summary,
        code: usePowerShellFix
          ? pastedDiag.repairedCommand
          : pastedDiag.bashAlternative,
        engineLabel: 'Local Shell Diagnostics (0 Coins)',
        shellLabel: usePowerShellFix ? 'PowerShell' : 'Bash (~ $)',
        prompt: cleaned,
      });
      setReactionText(
        `${profile.name}: Fixed ${pastedDiag.isWiresharkFilter ? 'Wireshark filter + Termux shell' : 'shell'} mismatch!`
      );
      setAiBusy(false);
      setMotionState('idle');
      return;
    }

    try {
      const squadContext = buildCompanionSquadContext({
        leadCompanionId: activeCompanion,
        promptText: cleaned,
        squadState: gotchiSquadState,
      });
      const bondContext = {
        ...buildCompanionIntelligenceContext({
          companionId: activeCompanion,
          bondState: cyberBondState,
          vitals: activeVitals,
        }),
        squadContext,
      };
      onRecordConversationTurn(activeCompanion, {
        id: `op-${Date.now()}`,
        role: 'operator',
        hatLens: activeHatLens,
        text: cleaned,
        timestamp: new Date().toISOString(),
      });
      let storedOllamaOverrides = {};
      try {
        storedOllamaOverrides = parseOllamaOverridesJson(
          window.localStorage.getItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY)
        );
      } catch {
        // Ignore storage restrictions
      }
      const resp = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleaned,
          companion: activeCompanion,
          targetLanguage: cockpitShellTarget,
          routingMode,
          aiBrainTier,
          sensitiveData,
          bondContext,
          ollamaModelOverrides: storedOllamaOverrides,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (data?.wallet) {
        onWalletUpdated(data.wallet as PublicAiWalletSnapshot);
      }
      if (!resp.ok || !data) {
        const fallbackMsg =
          data?.error ||
          `Hybrid AI router returned HTTP ${resp.status}. Retry shortly or open Script Studio offline recipes.`;
        setAiError(fallbackMsg);
        if (data?.code === 'MONTHLY_COIN_LIMIT_REACHED') {
          const est = data?.pauseEstimate as
            | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
            | undefined;
          setReactionText(
            est
              ? `${profile.name}: Task paused safely (zero overdraft) — add ~${est.recommendedTopUpUpc} UPC (${est.recommendedTopUpUsdFormatted}) to finish.`
              : `${profile.name}: Task paused safely (zero overdraft) — add Urban Poacher tokens or run local :8080.`
          );
          onOpenTokenStore('store', est ?? null);
        } else if (data?.code === 'GEMINI_PREPAYMENT_DEPLETED') {
          setReactionText(
            `${profile.name}: Cloud AI credits depleted — top up in AI Studio (ai.studio/projects) or run local :8080.`
          );
        } else if (
          data?.code === 'GEMINI_BILLING_ACCOUNT_ISSUE' ||
          data?.code === 'GEMINI_KEY_INVALID'
        ) {
          setReactionText(
            `${profile.name}: Check Gemini API key or billing in Settings > Secrets — Offline Script Studio & local :8080 remain ready.`
          );
        } else {
          setReactionText(`${profile.name}: AI model standing by — check Script Studio or USB Vault.`);
        }
        return;
      }

      const offlineSupplement = buildZeroCostGotchiReply({
        prompt: cleaned,
        companionId: activeCompanion,
        targetLanguage: cockpitShellTarget,
      });
      const engineLabel = data?.routeInfo?.engineLabel || 'Hybrid AI Router';
      const rawExplanation = [
        data.explanation,
        data.answer,
        data.response,
        data.summary,
        data.guidance,
        data.message,
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find((v) => v.length > 0 && !isPlaceholderExplanation(v));
      const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
      const replyTitle =
        rawTitle && !isPlaceholderExplanation(rawTitle) ? rawTitle : offlineSupplement.title;
      const replyExplanation =
        rawExplanation && rawExplanation.length >= 16
          ? rawExplanation
          : offlineSupplement.explanation;
      const replyCode = typeof data.code === 'string' ? data.code : '';
      const replyShell = data.shell || offlineSupplement.shell || cockpitShellTarget;
      const replyChecklist =
        Array.isArray(data.safetyChecklist) && data.safetyChecklist.length > 0
          ? data.safetyChecklist.map(String)
          : offlineSupplement.safetyChecklist;
      const consultedList = squadContext.recruitedForPrompt.map((r) => ({
        name: r.name,
        reason: r.reason,
        tools: r.tools,
      }));
      setAiReply({
        actorName: profile.name,
        title: replyTitle,
        explanation: replyExplanation,
        code: replyCode,
        safetyChecklist: replyChecklist,
        engineLabel,
        shellLabel: replyShell,
        prompt: cleaned,
        consultedSpecialists: consultedList.length > 0 ? consultedList : undefined,
      });
      if (squadContext.recruitedForPrompt.length > 0) {
        onConsultSquadInChat(
          activeCompanion,
          squadContext.recruitedForPrompt.map((r) => r.companionId),
          cleaned
        );
      }
      onRecordConversationTurn(activeCompanion, {
        id: `pet-${Date.now()}`,
        role: 'companion',
        hatLens: activeHatLens,
        title: replyTitle,
        text: replyExplanation || replyTitle,
        code: replyCode || undefined,
        shellLabel: replyShell,
        engineLabel,
        timestamp: new Date().toISOString(),
      });
      setReactionText(
        replyExplanation
          ? `${profile.name}: ${replyExplanation.slice(0, 96)}`
          : `${profile.name} answered via ${engineLabel}.`
      );
      if (!data.redirected) {
        onEarnGuardedXp(
          activeCompanion,
          `cockpit:ai:${activeCompanion}`,
          15,
          'cooldown',
          `${profile.name} acted on your AI prompt via ${engineLabel} (+15 XP).`,
          30_000
        );
      }
    } catch {
      setAiError(
        'Network error reaching Hybrid AI router (server may be reconnecting). Retry in a moment or open Script Studio offline recipes.'
      );
      setReactionText(`${profile.name}: Offline mode — open Script Studio for instant recipes.`);
    } finally {
      setAiBusy(false);
      setMotionState('idle');
    }
  };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickPrompt.trim();
    if (!cleaned) return;
    void handleAskCompanionDirect(cleaned);
    setQuickPrompt('');
  };

  const evolutionTrialCharging = showEvolutionTrial && readiness.canEvolve && Boolean(readiness.nextStage);
  const stageGlowStyle =
    motionState === 'evolve'
      ? 'shadow-[0_0_72px_-8px_rgba(230,92,46,0.7)] border-[#FDE68A]'
      : evolutionTrialCharging
      ? 'shadow-[0_0_52px_-10px_rgba(20,184,166,0.58)] border-[var(--cp-secondary)]'
      : evolution.current.stage >= 5
      ? 'shadow-[0_0_55px_-12px_rgba(230,92,46,0.45)] border-[var(--cp-accent)]'
      : evolution.current.stage >= 3
      ? 'shadow-[0_0_40px_-14px_rgba(20,184,166,0.35)] border-[var(--cp-secondary)]'
      : 'border-[var(--cp-border)]';

  const liveDialogueLine =
    reactionText ||
    (cyberBondState.operatorCallsign &&
    cyberBondState.operatorCallsign !== 'Operator' &&
    idleSpeechIndex % 2 === 0
      ? `Hey ${cyberBondState.operatorCallsign}! ${profile.idleLines[idleSpeechIndex % profile.idleLines.length]}`
      : profile.idleLines[idleSpeechIndex % profile.idleLines.length]);

  const pi5AvatarBudget = computePi5AvatarBudget(
    pi5ProfileId,
    pi5Telemetry?.cpuTempC ?? null,
    reducedMotion
  );
  const activeAvatarState = deriveDynamicGotchiAvatarState({
    companionId: activeCompanion,
    mood,
    action: motionState,
    energy: activeVitals.energy,
    happiness: activeVitals.happiness,
    bond: activeVitals.bond,
    stage: evolution.current.stage,
    xp,
    currentStageMinXp: evolution.current.minXp,
    nextStageMinXp: evolution.next?.minXp ?? null,
    cpuTempC: pi5Telemetry?.cpuTempC ?? null,
    profileId: pi5ProfileId,
  });

  const handlePulseScanReaction = () => {
    setMotionState('skill');
    playSoundCue('radar-sweep-contact');
    setReactionText(
      `${profile.name} runs a rapid Pi 5 telemetry & spectrum sweep — ${activeAvatarState.xpProgressPercent}% toward next evolution.`
    );
    window.setTimeout(() => {
      setMotionState((curr) => (curr === 'skill' ? 'idle' : curr));
    }, 2400);
  };

  const activeToolsetProfile = getCompanionToolsetProfile(activeCompanion, profile.defaultTab);
  const matchingCapturesCount = captures.filter((cap) =>
    activeToolsetProfile.supportedProtocols.includes(cap.protocol)
  ).length;
  const openAlertsCount = events.filter((ev) => !ev.resolved).length;

  return (
    <section aria-label="Aussie Cyberpunk Companion Cockpit" className="cockpit-section space-y-6">
      {/* Raspberry Pi 5 Standalone Dashboard Header, Telemetry Strip & 7-Gotchi Dynamic Avatar Roster */}
      <Pi5DashboardHeader
        activeCompanion={activeCompanion}
        onSelectCompanion={(id) => {
          onSelectCompanion(id);
          setReactionText('');
          setEvolutionBanner('');
        }}
        companionXp={companionXp}
        unlockedStages={unlockedStages}
        vitals={vitals}
        appearances={appearances}
        activeMotionState={motionState}
        capturesCount={captures.length}
        pi5ProfileId={pi5ProfileId}
        onSelectPi5Profile={setPi5ProfileId}
        onTelemetryUpdate={handlePi5TelemetryUpdate}
        onOpenPi5Studio={onOpenPi5Studio}
        reducedMotion={reducedMotion}
        onOpenToolsHub={onOpenToolsHub}
      />

      {evolutionBanner && (
        <div
          role="status"
          data-testid="evolution-banner"
          className="animate-evo-banner-enter flex items-center justify-between gap-4 px-5 py-3.5 rounded-xl bg-[#E65C2E]/15 border border-[#E65C2E]/50 text-sm text-[#FDE68A]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Sparkles className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
            {evolutionBanner}
          </span>
          <button
            type="button"
            onClick={() => setEvolutionBanner('')}
            className="text-xs font-medium text-[#FDBA74] hover:text-white whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 2-Column Cockpit Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Animated 3D Tamagotchi / Kaiju Pedestal, Care Deck & Companion Status Logs */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
          {/* Side-Scrolling Displayed Gotchi Strip for Evolving & Care */}
          <div
            data-testid="stage-gotchi-side-scroller"
            className="flex items-center gap-1.5 px-2.5 py-2 bg-[#0E131A] border-b border-[#1E2936]"
          >
            <button
              type="button"
              data-testid="stage-prev-gotchi-btn"
              aria-label="Previous displayed Gotchi"
              onClick={() => {
                const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
                const prevIdx = (idx - 1 + COMPANION_PROFILES.length) % COMPANION_PROFILES.length;
                onSelectCompanion(COMPANION_PROFILES[prevIdx].id);
                setReactionText('');
                setEvolutionBanner('');
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#24303D] bg-[#11161D] text-[#CBD5E1] hover:border-[#14B8A6] hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div
              ref={stageRailRef}
              className="flex flex-1 items-center gap-1.5 overflow-x-auto snap-x snap-mandatory scroll-smooth py-0.5"
            >
              {COMPANION_PROFILES.map((item) => {
                const isSelected = item.id === activeCompanion;
                const stg = unlockedStages[item.id] ?? 1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`stage-scroll-gotchi-${item.id}`}
                    onClick={() => {
                      onSelectCompanion(item.id);
                      setReactionText('');
                      setEvolutionBanner('');
                    }}
                    className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-[#E65C2E] bg-[#241612] text-white font-semibold'
                        : 'border-[#24303D] bg-[#11161D] text-[#9FB0C3] hover:text-white hover:border-[#35465A]'
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="font-mono text-[10px] text-[#5EEAD4]">S{stg}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-testid="stage-next-gotchi-btn"
              aria-label="Next displayed Gotchi"
              onClick={() => {
                const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
                const nextIdx = (idx + 1) % COMPANION_PROFILES.length;
                onSelectCompanion(COMPANION_PROFILES[nextIdx].id);
                setReactionText('');
                setEvolutionBanner('');
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#24303D] bg-[#11161D] text-[#CBD5E1] hover:border-[#14B8A6] hover:text-white transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {/* Live Character Bay — 100% clear, unobstructed portrait brought to life */}
          <div
            className={`studio-stage-3d relative bg-[#0B0F14] aspect-square overflow-hidden flex items-center justify-center border-b transition-all duration-300 ${stageGlowStyle}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => {
              setTilt({ x: 0, y: 0 });
              setPointerTarget({ x: 0, y: 0 });
            }}
            onTouchStart={(e) => {
              e.currentTarget.dataset.swipeX = String(e.touches[0]?.clientX ?? '');
            }}
            onTouchEnd={(e) => {
              const rawStart = e.currentTarget.dataset.swipeX;
              delete e.currentTarget.dataset.swipeX;
              const startX = rawStart ? Number(rawStart) : NaN;
              const endX = e.changedTouches[0]?.clientX;
              if (!Number.isFinite(startX) || typeof endX !== 'number') return;
              const delta = endX - startX;
              if (Math.abs(delta) >= 40) {
                const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
                const dir = delta < 0 ? 1 : -1;
                const nextIdx = (idx + dir + COMPANION_PROFILES.length) % COMPANION_PROFILES.length;
                onSelectCompanion(COMPANION_PROFILES[nextIdx].id);
                setReactionText('');
                setEvolutionBanner('');
              }
            }}
            data-testid="companion-3d-stage"
          >
            <div
              className="studio-figure-card w-full h-full relative"
              style={{
                transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
            >
              {!imageErrorMap[evolution.activeImage] ? (
                <LivingGotchiCanvas
                  companionId={activeCompanion}
                  companionName={profile.name}
                  stageTitle={evolution.current.title}
                  stage={evolution.current.stage}
                  imageSrc={evolution.activeImage}
                  imageFilter={buildGotchiImageFilter(activeAppearance)}
                  appearance={activeAppearance}
                  equippedTiers={equippedTiers}
                  action={motionState}
                  mood={mood}
                  pointerTarget={pointerTarget}
                  frameCapFps={pi5AvatarBudget.targetFps}
                  onPet={handlePetGotchi}
                  onHeadPoseTransform={handleHeadPoseTransform}
                  evolutionTrialActive={evolutionTrialCharging}
                  evolutionBurstNonce={evolutionBurstNonce}
                  onImageError={() =>
                    setImageErrorMap((prev) => ({ ...prev, [evolution.activeImage]: true }))
                  }
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#1A232E] to-[#0B0F14] text-slate-200">
                  <Shield className="w-10 h-10 text-[var(--cp-secondary)] mb-3" />
                  <p className="font-display font-semibold text-lg">{profile.name}</p>
                  <p className="text-xs text-slate-400 mt-1">{evolution.current.title}</p>
                </div>
              )}

              {(evolutionTrialCharging || motionState === 'evolve') && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 rounded-none border-2 animate-evo-stage-ring ${
                    motionState === 'evolve'
                      ? 'border-[#FDE68A]/70'
                      : 'border-[var(--cp-secondary)]/60'
                  }`}
                />
              )}

              <GotchiAvatarOverlay
                companionId={activeCompanion}
                stage={evolution.current.stage}
                imageSrc={evolution.activeImage}
                appearance={activeAppearance}
                equippedHeadTier={equippedHeadTier}
                equippedTiers={equippedTiers}
                motionRef={overlayMotionRef}
              />
            </div>
          </div>

          {/* Below-Stage Character Readout & Live Dialogue (zero overlay on portrait) */}
          <div
            className="px-5 pt-4 pb-3.5 border-b border-[#1E2936] space-y-2.5 bg-[#0E131A]"
            data-testid="companion-below-stage-readout"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-mono text-[var(--cp-secondary)] tabular-nums">
                  Stage {evolution.current.stage} of 6 · Level {levelInfo.level}
                </p>
                <p className="text-base font-display font-semibold tracking-tight text-[#F8FAFC] truncate">
                  {evolution.current.title}
                </p>
                <p className="text-[11px] font-mono text-[#8A9DB2] leading-snug truncate">
                  {activeToneSpec.label} · {activeHairSpec.label}
                  {activeAppearance.headwear !== 'none' ? ` · ${activeHeadSpec.label}` : ''}
                </p>
              </div>
              <div className="text-right font-mono text-xs text-[#E2E8F0] tabular-nums shrink-0">
                <div>{xp} XP</div>
                <div className="text-[#FDBA74]">Rating {stats.powerRating}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1C2632] pt-2.5">
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: activeAvatarState.ringColor }}
                data-testid="active-avatar-expression"
              >
                Expression: {activeAvatarState.expressionLabel} · {pi5AvatarBudget.targetFps} FPS
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="avatar-quick-pat-btn"
                  onClick={handlePetGotchi}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-[#17202B] hover:bg-[#223041] border border-[#2A3748] text-[#E2E8F0] transition-colors"
                >
                  Pat
                </button>
                <button
                  type="button"
                  data-testid="avatar-quick-scan-btn"
                  onClick={handlePulseScanReaction}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-[#17202B] hover:bg-[#223041] border border-[#2A3748] text-[#5EEAD4] transition-colors"
                >
                  Pulse Scan
                </button>
              </div>
            </div>

            <p
              className="text-xs text-[#CBD5E1] leading-relaxed border-t border-[#1C2632] pt-2"
              data-testid="companion-speech-line"
            >
              “{liveDialogueLine}”
            </p>
          </div>

          {/* Tamagotchi Vitals & Care Controls */}
          <div className="p-5 space-y-5">
            {/* Vitals meters */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Energy', value: activeVitals.energy, color: 'bg-[#14B8A6]' },
                { label: 'Happiness', value: activeVitals.happiness, color: 'bg-[#E65C2E]' },
                { label: 'Bond', value: activeVitals.bond, color: 'bg-[#F59E0B]' },
              ].map((vital) => (
                <div key={vital.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#9FB0C3] font-medium">{vital.label}</span>
                    <span className="font-mono text-[#F8FAFC] tabular-nums">{vital.value}%</span>
                  </div>
                  <div className="h-1.5 bg-[#1B2430] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${vital.color} transition-all duration-200`}
                      style={{ width: `${vital.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Tamagotchi care actions (cooldown & vital gated) */}
            <div ref={careDeckRef} className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!feedCheck.allowed}
                title={feedCheck.reason}
                onClick={() => handleCareClick('feed')}
                className="inline-flex flex-col items-center justify-center gap-1 px-2.5 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1F2B39] disabled:opacity-45 disabled:cursor-not-allowed border border-[#293748] text-[#EDF2F7] transition-colors whitespace-nowrap"
              >
                <Cookie className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                <span>
                  {feedCheck.remainingMs > 0
                    ? `Feed (${Math.ceil(feedCheck.remainingMs / 1000)}s)`
                    : !feedCheck.allowed
                    ? 'Full'
                    : 'Feed Snack'}
                </span>
              </button>
              <button
                type="button"
                disabled={!playCheck.allowed}
                title={playCheck.reason}
                onClick={() => handleCareClick('play')}
                className="inline-flex flex-col items-center justify-center gap-1 px-2.5 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1F2B39] disabled:opacity-45 disabled:cursor-not-allowed border border-[#293748] text-[#EDF2F7] transition-colors whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <span>
                  {playCheck.remainingMs > 0
                    ? `Spar (${Math.ceil(playCheck.remainingMs / 1000)}s)`
                    : !playCheck.allowed
                    ? 'Low Energy'
                    : 'Play & Spar'}
                </span>
              </button>
              <button
                type="button"
                disabled={!restCheck.allowed}
                title={restCheck.reason}
                onClick={() => handleCareClick('rest')}
                className="inline-flex flex-col items-center justify-center gap-1 px-2.5 py-2.5 text-xs font-semibold rounded-lg bg-[#17202B] hover:bg-[#1F2B39] disabled:opacity-45 disabled:cursor-not-allowed border border-[#293748] text-[#EDF2F7] transition-colors whitespace-nowrap"
              >
                <Moon className="w-4 h-4 text-[#93C5FD]" aria-hidden="true" />
                <span>
                  {restCheck.remainingMs > 0
                    ? `Rest (${Math.ceil(restCheck.remainingMs / 1000)}s)`
                    : !restCheck.allowed
                    ? 'Well Rested'
                    : 'Rest'}
                </span>
              </button>
            </div>

            {/* Evolution Track & Earned Multi-Gate Checklist */}
            <div className="space-y-3 pt-3 border-t border-[#222D3A]">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-[#F8FAFC]">
                  {evolution.next
                    ? `Next: Stage ${evolution.next.stage} — ${evolution.next.title}`
                    : 'Peak Aussie Kaiju Form Unlocked'}
                </span>
                <span className="font-mono text-[#9FB0C3]">
                  {evolution.next ? `${xp} / ${evolution.next.minXp} XP` : `${xp} XP`}
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5" data-testid="evolution-stage-track">
                {profile.evolutionStages.map((st) => {
                  const reached = currentUnlockedStage >= st.stage;
                  return (
                    <div key={st.stage} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full ${
                          reached
                            ? st.stage >= 5
                              ? 'bg-[#E65C2E]'
                              : 'bg-[#14B8A6]'
                            : 'bg-[#1C2530]'
                        }`}
                      />
                      <span className="block text-[10px] font-mono text-[#8A9DB2] truncate">
                        {st.stage === 6 ? '6. Ω' : st.stage === 5 ? '5. Kaiju' : `S${st.stage}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Actionable Multi-Gate Evolution Requirements */}
              {readiness.nextStage && (
                <div
                  className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3 space-y-2.5"
                  data-testid="evolution-requirements"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#CBD5E1]">
                      Stage {readiness.nextStage.stage} Evolution Gates
                    </span>
                    <span
                      className={`font-mono ${
                        readiness.canEvolve ? 'text-[#22C55E]' : 'text-[#8A9DB2]'
                      }`}
                    >
                      {readiness.checks.filter((c) => c.met).length} / {readiness.checks.length} Met ({readiness.completedPercent}%)
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[11px]">
                    {readiness.checks.map((check) => (
                      <li key={check.id}>
                        {check.met ? (
                          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
                            <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                              <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" aria-hidden="true" />
                              {check.label}
                            </span>
                            <span className="font-mono tabular-nums text-[#22C55E]">
                              {check.current} / {check.required}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpToGateTarget(check.actionTarget)}
                            title={check.actionHint}
                            className="w-full text-left px-1.5 py-1.5 rounded hover:bg-[#161E28] transition-colors space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC] font-medium">
                                <Lock className="w-3 h-3 text-[#F59E0B] shrink-0" aria-hidden="true" />
                                {check.label}
                              </span>
                              <span className="font-mono tabular-nums text-[#9FB0C3]">
                                {check.current} / {check.required}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#8A9DB2] pl-4.5">
                              {check.actionHint} →
                            </p>
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-[#1D2733]">
                    <button
                      type="button"
                      data-testid="evolution-ctf-ep-row"
                      onClick={() => {
                        setRequestedAcademyTab({ tab: 'ctf', nonce: Date.now() });
                        academyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="w-full text-left px-1.5 py-1.5 rounded hover:bg-[#161E28] transition-colors space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#FDE68A]">
                          <Sparkles className="w-3 h-3 text-[#F59E0B] shrink-0" aria-hidden="true" />
                          {readiness.ctfSurgeReady
                            ? 'CTF Evolution Surge Ready!'
                            : 'Monthly CTF Evolution Points (Alt Path)'}
                        </span>
                        <span className="font-mono tabular-nums text-[#5EEAD4]">
                          {readiness.evolutionPoints} / {readiness.requiredEvolutionPoints} EP
                        </span>
                      </div>
                      <p className="text-[10px] text-[#8A9DB2] pl-4.5">
                        {readiness.ctfSurgeReady
                          ? 'XP, Bond & CTF Evolution Points met — trigger Evolution Trial now!'
                          : 'Solve Monthly CTFs to earn XP + EP and fast-track evolution →'}
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Evolution Trial Confirmation Summary */}
              {showEvolutionTrial && readiness.canEvolve && readiness.nextStage && (
                <div
                  data-testid="evolution-trial-panel"
                  className="animate-evo-panel-enter rounded-lg bg-[#161E28] border border-[var(--cp-accent)]/60 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="font-semibold text-[#FDE68A]">
                    Stage {readiness.nextStage.stage} Evolution Trial Ready — {readiness.nextStage.title}
                  </div>
                  <p className="text-[#CBD5E1] leading-relaxed">
                    All {readiness.checks.length} field mastery gates verified. Evolving unlocks{' '}
                    <span className="text-[#5EEAD4] font-medium">{readiness.nextStage.perkSummary}</span>{' '}
                    and permanently increases base stats across all domains.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const evolved = onTriggerEvolution(activeCompanion);
                        if (evolved) {
                          setShowEvolutionTrial(false);
                        }
                      }}
                      style={{
                        backgroundColor: 'var(--cp-accent)',
                        color: 'var(--cp-accent-fg)',
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg hover:brightness-110"
                    >
                      <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      Confirm Stage {readiness.nextStage.stage} Evolution
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEvolutionTrial(false)}
                      className="px-3 py-2 text-xs text-[#9FB0C3] hover:text-white"
                    >
                      Not Yet
                    </button>
                  </div>
                </div>
              )}

              <p className="text-xs text-[#9FB0C3]">{evolution.current.perkSummary}</p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {evolution.next ? (
                  <button
                    type="button"
                    disabled={!readiness.canEvolve}
                    onClick={() => setShowEvolutionTrial(true)}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      readiness.canEvolve
                        ? 'hover:brightness-110'
                        : 'bg-[#161E28] border border-[#293748] text-[#64748B] cursor-not-allowed'
                    }`}
                    style={
                      readiness.canEvolve
                        ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                        : undefined
                    }
                  >
                    {readiness.canEvolve ? (
                      <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {readiness.canEvolve
                      ? `Begin Stage ${evolution.next.stage} Evolution Trial`
                      : `Stage ${evolution.next.stage} Locked`}
                  </button>
                ) : (
                  <span className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-[#5EEAD4] whitespace-nowrap">
                    <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                    Apex Aussie Kaiju Unlocked
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onOpenSpecialtyLab(profile.defaultTab)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-[#2D3B4C] bg-[#161E28] hover:bg-[#1E2936] text-[#EDF2F7] transition-colors whitespace-nowrap"
                >
                  Specialty Lab
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          </div>

          <CompanionStatusLogsPanel
            companionId={activeCompanion}
            companionName={profile.name}
            recentLog={recentLog}
            telemetry={pi5Telemetry}
            skillRuns={skillRuns}
            operationReceipts={operationReceipts}
            captures={captures}
            events={events}
          />
        </div>

        {/* Right: Companion Quick-Access Toolset, Cyber Pet Bond & Intelligence Studio, Live AI Actor Console, Field Ops & Gear Bay */}
        <div className="lg:col-span-7 space-y-6">
          <CompanionToolsetPanel
            profile={profile}
            matchingCapturesCount={matchingCapturesCount}
            openAlertsCount={openAlertsCount}
            onLaunchTool={(tabId, cliCommand) => {
              if (onNavigateTab) {
                onNavigateTab(tabId, cliCommand);
              } else {
                onOpenSpecialtyLab(tabId as CompanionProfile['defaultTab']);
              }
            }}
          />

          <div ref={academyRef}>
          <CyberBondAcademyPanel
            profile={profile}
            activeCompanion={activeCompanion}
            vitals={activeVitals}
            bondState={cyberBondState}
            cooldowns={cooldowns}
            nowMs={nowMs}
            onUpdateCallsign={(callsign) => {
              onUpdateCallsign(callsign);
              setReactionText(`${profile.name}: Callsign locked — great to sync with you, ${callsign}!`);
            }}
            onSelectHatLens={(companionId, lens) => {
              onSelectHatLens(companionId, lens);
              setReactionText(
                `${profile.name} switched neural focus to ${HAT_LENS_META[lens].shortLabel}.`
              );
            }}
            onRunBondRitual={(companionId, ritualId) => {
              const res = onRunBondRitual(companionId, ritualId);
              setNowMs(Date.now());
              if (res.ok) {
                triggerMotion(ritualId === 'favorite-treat' ? 'feed' : 'play', 850, res.message);
              } else {
                setReactionText(res.message);
              }
              return res;
            }}
            onAddMemory={(companionId, text, category) => {
              const res = onAddMemory(companionId, text, category);
              if (res.ok) {
                triggerMotion(
                  'play',
                  750,
                  `${profile.name} stored your memory note (+2 Bond)!`
                );
              }
              return res;
            }}
            onRemoveMemory={onRemoveMemory}
            onSubmitDrill={(companionId, drill, selectedOptionId) => {
              const res = onSubmitCyberDrill(companionId, drill, selectedOptionId);
              triggerMotion(
                res.correct ? 'play' : 'skill',
                900,
                res.correct
                  ? `${profile.name} mastered ${drill.mitreOrOwaspRef}: +${res.iqEarned} IQ, +${res.bondEarned} Bond!`
                  : `${profile.name} logged your Purple Team review (+${res.iqEarned} IQ).`
              );
              return res;
            }}
            onAskCompanionTopic={(prompt) => {
              aiConsoleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              void handleAskCompanionDirect(prompt);
            }}
            ctfState={monthlyCtfState}
            onSubmitCtfFlag={(companionId, challenge, submittedFlag) => {
              const res = onSubmitCtfFlag(companionId, challenge, submittedFlag);
              if (res.ok && !res.alreadySolved) {
                triggerMotion(
                  'play',
                  950,
                  `${profile.name} captured ${challenge.category} flag: +${res.xpAwarded} XP & +${res.epAwarded} EP!`
                );
              }
              return res;
            }}
            onRevealCtfHint={onRevealCtfHint}
            requestedSubTab={requestedAcademyTab}
            squadState={gotchiSquadState}
            onChangePreferredSquadCap={onChangePreferredSquadCap}
            onDeploySquadOperation={(plan, title) => {
              const res = onDeploySquadOperation(plan, title);
              triggerMotion(
                'play',
                950,
                `${profile.name} completed ${plan.squadMembers.length}-Gotchi op: +${res.receipt.xpPerMember} XP & +${res.receipt.epPerMember} EP each!`
              );
              return res;
            }}
            onAskSquadInChat={(prompt) => {
              aiConsoleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              void handleAskCompanionDirect(prompt);
            }}
          />
          </div>

          {/* Live Gotchi AI Actor Console — Bonded Red/Blue/Ethical Cybersecurity Partner */}
          <div
            ref={aiConsoleRef}
            data-testid="cockpit-gotchi-ai-console"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Speak Directly to {profile.name} · {activeLensMeta.shortLabel}
                </h2>
                <p className="text-xs text-[#9FB0C3] mt-0.5">
                  Bonded Tier {activeBondTier.tier} ({activeBondTier.title}) · Cyber IQ{' '}
                  <span className="font-mono tabular-nums text-[#FDBA74]">{activeOverallIq}</span> ·
                  Synced with {activeMemories.length} personal memories &amp; {activeCodex.length} Codex modules.
                </p>
              </div>
              <span
                data-testid="cockpit-active-route-badge"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#5EEAD4] whitespace-nowrap"
              >
                <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                {routingMode === 'local-only'
                  ? 'Stock Local · $0 Offline'
                  : routingMode === 'cloud-heavy'
                  ? 'Cloud Big Brain · Frontier'
                  : aiBrainTier === 'upgraded'
                  ? 'Hybrid Router · Big Brain'
                  : 'Hybrid Router · Auto'}
              </span>
            </div>

            {/* Side-Scrolling Specialized Gotchi Agent Selector for Q&A */}
            <div
              data-testid="agent-console-side-scroller"
              className="flex items-center gap-1.5 rounded-lg border border-[#222D3A] bg-[#0B0F14] p-1.5"
            >
              <button
                type="button"
                data-testid="agent-scroll-prev-btn"
                aria-label="Previous specialized Gotchi agent"
                onClick={() => {
                  const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
                  const prevIdx = (idx - 1 + COMPANION_PROFILES.length) % COMPANION_PROFILES.length;
                  onSelectCompanion(COMPANION_PROFILES[prevIdx].id);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#24303D] bg-[#11161D] text-[#CBD5E1] hover:border-[#14B8A6] hover:text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <div
                ref={agentRailRef}
                className="flex flex-1 items-center gap-1.5 overflow-x-auto snap-x snap-mandatory scroll-smooth"
              >
                {COMPANION_PROFILES.map((item) => {
                  const isActive = item.id === activeCompanion;
                  const stageNum = unlockedStages[item.id] ?? 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`agent-scroll-gotchi-${item.id}`}
                      onClick={() => onSelectCompanion(item.id)}
                      className={`shrink-0 snap-start rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                        isActive
                          ? 'border-[#14B8A6] bg-[#0B2A27] text-white'
                          : 'border-[#24303D] bg-[#11161D] text-[#9FB0C3] hover:text-white hover:border-[#35465A]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                        <span>{item.name}</span>
                        <span className="font-mono text-[10px] text-[#FDBA74]">S{stageNum}</span>
                      </div>
                      <div className="max-w-[155px] truncate text-[10px] text-[#8A9DB2]">
                        {item.role}
                      </div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                data-testid="agent-scroll-next-btn"
                aria-label="Next specialized Gotchi agent"
                onClick={() => {
                  const idx = COMPANION_PROFILES.findIndex((p) => p.id === activeCompanion);
                  const nextIdx = (idx + 1) % COMPANION_PROFILES.length;
                  onSelectCompanion(COMPANION_PROFILES[nextIdx].id);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#24303D] bg-[#11161D] text-[#CBD5E1] hover:border-[#14B8A6] hover:text-white transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Stock PlatyPiOS ($0) vs Upgraded Big Brain (Pay-to-Play) Mode Selector */}
            <div
              data-testid="cockpit-ai-tier-selector"
              role="radiogroup"
              aria-label="Choose Stock PlatyPiOS AI or Upgraded Big Brain Agents"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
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
                    data-testid={`cockpit-ai-tier-${tierId}`}
                    onClick={() => handleSelectAiBrainTier(tierId)}
                    className={`text-left rounded-lg border p-3 transition-colors space-y-1 ${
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
                        {spec.priceLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9FB0C3] leading-snug">{spec.engines}</p>
                  </button>
                );
              })}
            </div>

            {/* Hybrid Router Policy Selector (Directly Selectable in Cockpit & Synced with Script Studio) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#9FB0C3] whitespace-nowrap">
                  Hybrid Router:
                </span>
                <div
                  data-testid="cockpit-hybrid-router-selector"
                  role="group"
                  aria-label="Select hybrid AI routing mode"
                  className="flex flex-wrap items-center gap-1 p-0.5 bg-[#090D12] border border-[#1E293B] rounded-lg"
                >
                  {(
                    [
                      { id: 'local-only', label: 'Stock Local ($0)' },
                      { id: 'auto', label: 'Local-First Hybrid' },
                      { id: 'cloud-heavy', label: 'Cloud Big Brain' },
                    ] as const
                  ).map((modeOption) => {
                    const active = routingMode === modeOption.id;
                    return (
                      <button
                        key={modeOption.id}
                        type="button"
                        data-testid={`cockpit-routing-mode-${modeOption.id}`}
                        aria-pressed={active}
                        onClick={() => handleSelectRoutingMode(modeOption.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? modeOption.id === 'cloud-heavy'
                              ? 'bg-[#E65C2E] text-white'
                              : 'bg-[#14B8A6] text-[#041412]'
                            : 'text-[#9FB0C3] hover:text-white'
                        }`}
                      >
                        {modeOption.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1] cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  data-testid="cockpit-sensitive-data-toggle"
                  checked={sensitiveData}
                  onChange={(e) => setSensitiveData(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-[#334155] bg-[#0B0F14] accent-[#14B8A6]"
                />
                <Lock className="w-3 h-3 text-[#14B8A6]" aria-hidden="true" />
                <span>Sensitive Target (Force Local)</span>
              </label>
            </div>

            <div
              data-testid="cockpit-coin-balance-bar"
              className="rounded-lg bg-[#0B0F14] border border-[#222D3A] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 text-[#CBD5E1]">
                <Coins className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
                <span>
                  {aiBrainTier === 'stock' ? 'Stock AI Cost:' : 'Free Monthly Big AI:'}{' '}
                  <strong className="font-mono text-[#5EEAD4] tabular-nums">
                    {aiBrainTier === 'stock'
                      ? '$0 (Local / Playbooks)'
                      : aiWallet
                      ? `${aiWallet.freeCoinsRemaining}/${aiWallet.monthlyFreeLimit} coins`
                      : '500/500 coins'}
                  </strong>
                </span>
                <span className="text-[#475569]">·</span>
                <span>
                  Urban Poacher Tokens:{' '}
                  <strong className="font-mono text-[#FDBA74] tabular-nums">
                    {aiWallet ? aiWallet.purchasedTokens.toLocaleString() : '0'}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenTokenStore('store')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                <Store className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
                {aiBrainTier === 'upgraded' ? 'Top Up Big Brain Tokens' : 'Upgrade / Buy Tokens'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#8A9DB2] inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                Target Terminal:
              </span>
              <div
                role="group"
                aria-label="Target terminal shell"
                className="flex items-center gap-1 p-0.5 bg-[#0B0F14] border border-[#222D3A] rounded-lg"
              >
                {(
                  [
                    { id: 'Auto', label: 'Auto' },
                    { id: 'PowerShell', label: 'PowerShell (Win)' },
                    { id: 'Bash', label: 'Termux / Bash (~ $)' },
                  ] as const
                ).map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    aria-pressed={cockpitShellTarget === sh.id}
                    onClick={() => setCockpitShellTarget(sh.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                      cockpitShellTarget === sh.id
                        ? 'bg-[#1D2836] text-[#5EEAD4]'
                        : 'text-[#8A9DB2] hover:text-white'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handlePromptSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="companion-quick-prompt" className="sr-only">
                Plain-English defensive instruction for {profile.name}
              </label>
              <input
                id="companion-quick-prompt"
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder={`Ask ${profile.name} e.g. "${profile.samplePrompts[0]}"`}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#E65C2E] focus:ring-2 focus:ring-[#E65C2E]/20"
              />
              <button
                type="submit"
                disabled={aiBusy}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg hover:brightness-110 disabled:opacity-60 transition-all whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }}
              >
                {aiBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {aiBusy ? `${profile.name} Acting...` : `Ask ${profile.name}`}
              </button>
            </form>

            {aiError && (
              <div
                data-testid="cockpit-ai-error-banner"
                className="rounded-lg bg-[#1C120D] border border-[#E65C2E]/40 px-3.5 py-2.5 text-xs text-[#FDBA74] space-y-2"
              >
                <p>{aiError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSpecialtyLab('assistant')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold hover:brightness-110 transition-colors"
                  >
                    Open Script Studio Offline Recipes
                  </button>
                  <a
                    href="https://ai.studio/projects"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#11161D] border border-[#E65C2E]/45 text-[#FDBA74] font-semibold hover:border-[#FDBA74] transition-colors"
                  >
                    AI Studio Billing
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}

            {aiReply && (() => {
              const replyDiag = diagnoseShellCommandMismatch(aiReply.code);
              const isWiresharkOnly =
                replyDiag.isWiresharkFilter || /wireshark/i.test(aiReply.shellLabel);
              const showAmberWarning = replyDiag.requiresWindowsPowerShell || isWiresharkOnly;
              return (
                <div
                  data-testid="cockpit-gotchi-ai-reply"
                  className="rounded-lg bg-[#0B0F14] border border-[#14B8A6]/40 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#5EEAD4]">
                      {aiReply.actorName}: {aiReply.title}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                          showAmberWarning
                            ? 'bg-[#1C120D] border-[#E65C2E]/40 text-[#FDBA74]'
                            : 'bg-[#0B1C1B] border-[#14B8A6]/40 text-[#5EEAD4]'
                        }`}
                      >
                        {isWiresharkOnly
                          ? 'Wireshark Filter Bar ONLY (Not ~ $ Shell)'
                          : replyDiag.requiresWindowsPowerShell
                          ? 'Windows PowerShell Only'
                          : aiReply.shellLabel || 'Termux / Bash (~ $)'}
                      </span>
                      <span className="text-[11px] font-mono text-[#8A9DB2]">
                        {aiReply.engineLabel}
                      </span>
                    </div>
                  </div>
                  {aiReply.consultedSpecialists && aiReply.consultedSpecialists.length > 0 && (
                    <div
                      data-testid="cockpit-squad-assist-banner"
                      className="rounded-md bg-[#111923] border border-[#2C3F54] px-3 py-2 text-[11px] text-[#CBD5E1] space-y-0.5"
                    >
                      <p className="font-mono text-[#5EEAD4]">
                        Squad Specialist Consult: {aiReply.actorName} teamed up with{' '}
                        {aiReply.consultedSpecialists.map((s) => s.name).join(' + ')} (+4% Pairwise
                        Synergy)
                      </p>
                      <p className="text-[10px] text-[#9FB0C3]">
                        {aiReply.consultedSpecialists
                          .map((s) => `${s.name}: ${s.tools.join(', ')}`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                  {aiReply.explanation && (
                    <div
                      data-testid="cockpit-gotchi-ai-explanation"
                      className="text-xs text-[#E2E8F0] leading-relaxed whitespace-pre-line"
                    >
                      {aiReply.explanation}
                    </div>
                  )}
                  {aiReply.safetyChecklist && aiReply.safetyChecklist.length > 0 && (
                    <ul
                      data-testid="cockpit-gotchi-ai-checklist"
                      className="rounded-md bg-[#0E141B] border border-[#1E293B] px-3 py-2 space-y-1 text-[11px] text-[#CBD5E1] list-disc list-inside"
                    >
                      {aiReply.safetyChecklist.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  )}
                  {isWiresharkOnly && (
                    <div
                      data-testid="cockpit-wireshark-warning"
                      className="rounded-md bg-[#1C120D] border border-[#E65C2E]/35 px-3 py-2 text-[11px] text-[#FDBA74] flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        <strong>Not a terminal command:</strong> Paste inside{' '}
                        <strong>Wireshark’s Display Filter bar</strong> only — pasting into{' '}
                        <code className="font-mono">~ $</code> Termux/Bash causes{' '}
                        <code className="font-mono">command not found</code>.
                      </span>
                      {replyDiag.tsharkAlternative && (
                        <button
                          type="button"
                          onClick={() => {
                            setCockpitShellTarget('Bash');
                            setAiReply({
                              ...aiReply,
                              shellLabel: 'Bash (~ $)',
                              code: replyDiag.tsharkAlternative,
                              explanation:
                                'Wrapped your Wireshark filter inside tshark so you can run it in Android Termux, Kali, Parrot, or Linux (~ $).',
                            });
                          }}
                          className="px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold whitespace-nowrap"
                        >
                          Wrap in tshark (~ $)
                        </button>
                      )}
                    </div>
                  )}
                  {!isWiresharkOnly && replyDiag.requiresWindowsPowerShell && (
                    <div
                      data-testid="cockpit-powershell-warning"
                      className="rounded-md bg-[#1C120D] border border-[#E65C2E]/35 px-3 py-2 text-[11px] text-[#FDBA74] flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        Run inside <strong>Windows PowerShell</strong> only — pasting into a{' '}
                        <code className="font-mono">~ $</code> Termux/Linux shell causes{' '}
                        <code className="font-mono">No command found</code>.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCockpitShellTarget('Bash');
                          const conv = convertScriptFormat(aiReply.code, 'Bash');
                          if (conv.ok) {
                            setAiReply({
                              ...aiReply,
                              shellLabel: 'Bash (~ $)',
                              code: conv.convertedCode,
                              explanation:
                                'Converted to Android Termux / Linux / Kali / Parrot Bash (~ $ shell) commands.',
                            });
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#14B8A6] text-[#041412] font-semibold whitespace-nowrap"
                      >
                        Convert to Termux / Bash (~ $)
                      </button>
                    </div>
                  )}
                  {aiReply.code.trim() && (
                    <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-48 overflow-y-auto leading-relaxed">
                      {aiReply.code}
                    </pre>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {aiReply.code.trim() ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(aiReply.code);
                            setReplyCopied(true);
                            window.setTimeout(() => setReplyCopied(false), 1600);
                          } catch {
                            // Ignore clipboard restriction
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-xs font-semibold text-[#F8FAFC]"
                      >
                        {replyCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                        )}
                        {replyCopied
                          ? 'Copied!'
                          : isWiresharkOnly
                          ? 'Copy Filter (Wireshark GUI)'
                          : 'Copy Exact Command'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              `${aiReply.title}\n\n${aiReply.explanation}`
                            );
                            setReplyCopied(true);
                            window.setTimeout(() => setReplyCopied(false), 1600);
                          } catch {
                            // Ignore clipboard restriction
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-xs font-semibold text-[#F8FAFC]"
                      >
                        {replyCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                        )}
                        {replyCopied ? 'Copied!' : 'Copy Answer'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDispatchPrompt(aiReply.prompt)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#5EEAD4] hover:text-white"
                    >
                      Open in Script Studio &amp; Sandbox
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Better-Tool-for-the-Job GitHub Repository Advisor */}
                  {(() => {
                    const inv = loadHardwareInventory();
                    const ghMastery = loadGithubToolMastery();
                    const ghRecs = recommendGithubToolsForJob({
                      jobQuery: aiReply.prompt,
                      inventoryState: inv,
                      companionId: activeCompanion,
                      masteryByRepoId: ghMastery.masteryByRepoId,
                      limit: 2,
                    }).filter((r) => r.score >= 25);

                    if (ghRecs.length === 0) return null;
                    return (
                      <div
                        data-testid="cockpit-github-tool-advisor"
                        className="mt-2 pt-2.5 border-t border-[#1E2B3A] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-cyan-300">
                            GitHub Better-Tool Advisor ({profile.name})
                          </span>
                          <button
                            type="button"
                            onClick={() => onNavigateTab?.('tools')}
                            className="text-cyan-300 hover:text-white underline underline-offset-2"
                          >
                            Open GitHub Tool Discovery
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ghRecs.map((rec) => (
                            <div
                              key={rec.repo.id}
                              className="rounded-md border border-[#243242] bg-[#0B1017] p-2.5 flex flex-col justify-between gap-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-white truncate">
                                  {rec.repo.fullName}
                                </span>
                                <span className="font-mono text-[10px] text-amber-300 shrink-0 tabular-nums">
                                  ★ {rec.repo.stars.toLocaleString()}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#9FB0C3] line-clamp-2">
                                {rec.repo.whyBetterForJob}
                              </p>
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="font-mono text-[10px] text-[#5EEAD4]">
                                  Stage: {rec.masteryStage}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab?.('tools', rec.repo.runTemplate)}
                                  className="text-[11px] font-semibold text-cyan-300 hover:text-white"
                                >
                                  Inspect &amp; Master →
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {activeConversation.length > 0 && (
              <div
                data-testid="companion-conversation-thread"
                className="rounded-lg bg-[#090D12] border border-[#222D3A] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#8A9DB2]">
                    Recent Bonded Thread ({activeConversation.length} turns · remembers context)
                  </span>
                  <button
                    type="button"
                    onClick={() => onClearConversationHistory(activeCompanion)}
                    className="text-[11px] text-[#8A9DB2] hover:text-[#FDBA74] transition-colors"
                  >
                    Clear Thread
                  </button>
                </div>
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {activeConversation.slice(-6).map((turn) => (
                    <div
                      key={turn.id}
                      className={`text-xs rounded-md px-3 py-2 leading-relaxed ${
                        turn.role === 'operator'
                          ? 'bg-[#141D28] text-[#E2E8F0] ml-4'
                          : 'bg-[#0E1A1E] text-[#CBD5E1] mr-4 border border-[#14B8A6]/25'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-[#5EEAD4] block mb-0.5">
                        {turn.role === 'operator'
                          ? cyberBondState.operatorCallsign || 'Operator'
                          : `${profile.name} · ${HAT_LENS_META[turn.hatLens || 'purple-mentor']?.shortLabel ?? 'Purple'}`}
                      </span>
                      {turn.text}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
              <span className="text-xs text-[#8A9DB2]">Try ({activeLensMeta.shortLabel}):</span>
              {activeLensMeta.starterPrompts.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void handleAskCompanionDirect(sample)}
                  className="text-xs text-[#CBD5E1] hover:text-[#14B8A6] underline decoration-[#334155] hover:decoration-[#14B8A6] underline-offset-4 transition-colors text-left"
                >
                  {sample}
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-[#222D3A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A9DB2]">
              <span>Latest activity: {recentLog}</span>
              <span className="font-mono tabular-nums text-[#9FB0C3]">{actorProfile.specialtyBadge}</span>
            </div>
          </div>

          <div ref={operationsRef}>
            <FieldOperationRunner
              profile={profile}
              activeCompanion={activeCompanion}
              stage={evolution.current.stage}
              stageTitle={evolution.current.title}
              powerRating={stats.powerRating}
              vitals={activeVitals}
              domainXp={activeDomainXp}
              skillMastery={skillMastery}
              lastSkillId={lastSkillIds[activeCompanion]}
              currentStreak={operationStreaks[activeCompanion]}
              cooldowns={cooldowns}
              nowMs={nowMs}
              captures={captures}
              checklist={checklist}
              events={events}
              operationReceipts={operationReceipts}
              onOperationStateChange={(active, message) => {
                setMotionState(active ? 'skill' : 'idle');
                if (message) setReactionText(message);
              }}
              onNavigateTab={(tabId, cliCommand) => {
                if (onNavigateTab) {
                  onNavigateTab(tabId, cliCommand);
                } else {
                  onOpenSpecialtyLab(tabId as CompanionProfile['defaultTab']);
                }
              }}
              onCommitOperationTally={(payload) => {
                onCommitOperationTally(payload);
                setNowMs(Date.now());
                triggerMotion(
                  'play',
                  800,
                  `Grade ${payload.receipt.grade} on ${payload.receipt.skillName}: +${payload.receipt.totalXp} XP delivered!`
                );
              }}
            />
          </div>

          {/* Modular Gear, Skin/Tone & Cyber-Style Bay */}
          <div
            ref={gearBayRef}
            data-testid="gotchi-gear-style-bay"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Modular Gear &amp; Cyber-Style · Rating {stats.powerRating}
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Gear and appearance categories"
                className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start xl:self-auto"
              >
                {(['head', 'rig', 'module', 'skin', 'style'] as LoadoutBayTab[]).map((tabKey) => (
                  <button
                    key={tabKey}
                    type="button"
                    role="tab"
                    aria-selected={activeBayTab === tabKey}
                    onClick={() => setActiveBayTab(tabKey)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeBayTab === tabKey
                        ? 'bg-[#1D2836] text-white font-semibold'
                        : 'text-[#8A9DB2] hover:text-white'
                    }`}
                  >
                    {BAY_TAB_LABELS[tabKey]}
                  </button>
                ))}
              </div>
            </div>

            {(activeBayTab === 'head' || activeBayTab === 'rig' || activeBayTab === 'module') && (
              <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
                {slotItems.map((gear) => {
                  const isUnlocked = xp >= gear.unlockXp;
                  const isEquipped = equippedGear[activeCompanion][gear.slot] === gear.id;

                  return (
                    <div
                      key={gear.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                          <span>{gear.name}</span>
                          <span
                            className={`text-xs font-mono font-normal ${
                              gear.tier === 3
                                ? 'text-[#E65C2E]'
                                : gear.tier === 2
                                ? 'text-[#14B8A6]'
                                : 'text-[#8A9DB2]'
                            }`}
                          >
                            · Tier {gear.tier}
                            {gear.tier === 3 ? ' Cyber-Masterwork' : ''}
                          </span>
                        </div>
                        <p className="text-xs text-[#9FB0C3]">{gear.summary}</p>
                        <p className="text-xs font-mono text-[#14B8A6] tabular-nums">
                          +{gear.statBonuses.analysis} Analysis · +{gear.statBonuses.wireless} Wireless · +{gear.statBonuses.defense} Defense
                        </p>
                      </div>

                      <div className="shrink-0">
                        {isEquipped ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E] px-3 py-2">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Equipped
                          </span>
                        ) : isUnlocked ? (
                          <button
                            type="button"
                            onClick={() => onEquipGear(activeCompanion, gear.slot, gear.id)}
                            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#18222F] hover:bg-[#223042] text-white transition-colors whitespace-nowrap"
                          >
                            Equip Gear
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#8A9DB2] px-3 py-2 tabular-nums">
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            Unlocks at {gear.unlockXp} XP
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeBayTab === 'skin' && (
              <div className="space-y-5 border-t border-[#222D3A] pt-4" data-testid="skin-tone-customizer">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-[#F8FAFC]">
                      Chroma Skin &amp; Armor Tone ({profile.name})
                    </h3>
                    <p className="text-xs text-[#8A9DB2]">
                      Shift skin, fur, scale pigment, and studio rim reflection live.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onResetAppearance(activeCompanion)}
                    className="text-xs font-medium text-[#9FB0C3] hover:text-white whitespace-nowrap"
                  >
                    Reset Style
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {GOTCHI_SKIN_TONES.map((tone) => {
                    const selected = activeAppearance.skinTone === tone.id;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => onUpdateAppearance(activeCompanion, { skinTone: tone.id })}
                        className={`flex items-center gap-2.5 p-3 rounded-lg border text-left transition-colors ${
                          selected
                            ? 'bg-[#17202B] border-[#E65C2E] text-white'
                            : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#3A4D63]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-sm shrink-0 border border-white/25"
                          style={{
                            background: `linear-gradient(135deg, ${tone.swatchHex}, ${tone.rimHex})`,
                          }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold truncate">{tone.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#CBD5E1]">Surface Coating Finish</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GOTCHI_SKIN_FINISHES.map((finish) => {
                      const selected = activeAppearance.skinFinish === finish.id;
                      return (
                        <button
                          key={finish.id}
                          type="button"
                          onClick={() =>
                            onUpdateAppearance(activeCompanion, { skinFinish: finish.id })
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'bg-[#17202B] border-[#14B8A6] text-white'
                              : 'bg-[#0B0F14] border-[#222D3A] text-[#9FB0C3] hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-semibold">{finish.label}</div>
                          <div className="text-[11px] text-[#8A9DB2] mt-0.5 line-clamp-2">
                            {finish.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeBayTab === 'style' && (
              <div className="space-y-5 border-t border-[#222D3A] pt-4" data-testid="hair-headwear-customizer">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
                      <Sparkles className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                      Cyber Hair &amp; Crest Styles
                    </span>
                    <button
                      type="button"
                      onClick={() => onResetAppearance(activeCompanion)}
                      className="text-xs font-medium text-[#9FB0C3] hover:text-white"
                    >
                      Reset Style
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {GOTCHI_HAIR_STYLES.map((hair) => {
                      const selected = activeAppearance.hairStyle === hair.id;
                      return (
                        <button
                          key={hair.id}
                          type="button"
                          onClick={() =>
                            onUpdateAppearance(activeCompanion, { hairStyle: hair.id })
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'bg-[#17202B] border-[#E65C2E] text-white'
                              : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#3A4D63]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{hair.label}</div>
                          <div className="text-[11px] text-[#8A9DB2] mt-0.5">
                            {hair.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#222D3A]">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Headwear &amp; Street-Samurai Gear
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {GOTCHI_HEADWEAR_OPTIONS.map((hat) => {
                      const selected = activeAppearance.headwear === hat.id;
                      return (
                        <button
                          key={hat.id}
                          type="button"
                          onClick={() =>
                            onUpdateAppearance(activeCompanion, { headwear: hat.id })
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'bg-[#17202B] border-[#14B8A6] text-white'
                              : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#3A4D63]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{hat.label}</div>
                          <div className="text-[11px] text-[#8A9DB2] mt-0.5">
                            {hat.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <CockpitNextStepsDeck onNavigateTab={onNavigateTab} />

      {/* Cyberpunk Color & Layout Theme Studio */}
      <div
        data-testid="cyberpunk-theme-studio"
        className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#222D3A] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Cyberpunk Workspace Color &amp; Layout Engine
              </h2>
            </div>
            <p className="text-xs text-[#9FB0C3]">
              Re-skin PlatyPi across Night-City palettes or restructure between Top Canopy, Netrunner Left Rail, and Tactical Wide HUD.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Color Palettes */}
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-[#CBD5E1]">Color Themes</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {CYBERPUNK_THEMES.map((theme) => {
                const selected = cyberThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectCyberTheme(theme.id, true)}
                    className={`p-3 rounded-lg border text-left transition-colors space-y-2 ${
                      selected
                        ? 'bg-[#17202B] text-white'
                        : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#3A4D63]'
                    }`}
                    style={selected ? { borderColor: 'var(--cp-accent)' } : undefined}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{theme.name}</span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span
                        className="h-3 flex-1 rounded-sm border border-white/15"
                        style={{ backgroundColor: theme.swatches.bg }}
                      />
                      <span
                        className="h-3 flex-1 rounded-sm border border-white/15"
                        style={{ backgroundColor: theme.swatches.surface }}
                      />
                      <span
                        className="h-3 flex-1 rounded-sm"
                        style={{ backgroundColor: theme.swatches.accent }}
                      />
                      <span
                        className="h-3 flex-1 rounded-sm"
                        style={{ backgroundColor: theme.swatches.secondary }}
                      />
                    </div>
                    <p className="text-[11px] text-[#8A9DB2] leading-snug">{theme.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layout Modes */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
              <LayoutGrid className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              <span>Workspace Layout Architecture</span>
            </div>
            <div className="space-y-2">
              {CYBERPUNK_LAYOUTS.map((layout) => {
                const selected = layoutId === layout.id;
                return (
                  <button
                    key={layout.id}
                    type="button"
                    onClick={() => onSelectLayout(layout.id)}
                    className={`w-full p-3 rounded-lg border text-left transition-colors flex items-start justify-between gap-3 ${
                      selected
                        ? 'bg-[#17202B] border-[#14B8A6] text-white'
                        : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#3A4D63]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{layout.name}</div>
                      <div className="text-[11px] text-[#8A9DB2] mt-0.5">
                        {layout.description}
                      </div>
                    </div>
                    {selected && (
                      <Check className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
