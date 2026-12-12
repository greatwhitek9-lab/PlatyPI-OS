import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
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
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';
import {
  convertScriptFormat,
  diagnoseShellCommandMismatch,
} from '../utils/scriptStudioLogic';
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
import { GOTCHI_AI_ACTORS } from '../utils/hybridRouterLogic';

interface CockpitAiReply {
  actorName: string;
  title: string;
  explanation: string;
  code: string;
  engineLabel: string;
  shellLabel: string;
  prompt: string;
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
  onOpenTokenStore: (tab?: 'store' | 'owner') => void;
}

type LoadoutBayTab = GearSlot | 'skin' | 'style';

const BAY_TAB_LABELS: Record<LoadoutBayTab, string> = {
  head: 'Optics & Headgear',
  rig: 'Core Rig',
  module: 'Utility Module',
  skin: 'Skin & Tone',
  style: 'Hair & Hats',
};

type MotionState = 'idle' | 'feed' | 'play' | 'rest' | 'skill' | 'evolve';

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
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  const operationsRef = useRef<HTMLDivElement | null>(null);
  const careDeckRef = useRef<HTMLDivElement | null>(null);
  const gearBayRef = useRef<HTMLDivElement | null>(null);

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
  const readiness = evaluateDeepEvolutionReadiness({
    profile,
    currentStage: currentUnlockedStage,
    xp,
    bond: activeVitals.bond,
    successfulSkillRuns: successfulSkillCounts[activeCompanion],
    highGradeOpsCount: highGradeOpsCounts[activeCompanion],
    domainXp: activeDomainXp,
    equippedTier2GearCount: tier2GearCount,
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
  const equippedHeadTier: 1 | 2 | 3 = equippedHeadItem?.tier ?? 1;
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
  });

  // Cycle spontaneous Tamagotchi speech lines
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIdleSpeechIndex((idx) => (idx + 1) % profile.idleLines.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [profile.idleLines.length, activeCompanion]);

  // Detect Pokemon-style evolution surge when stage increases
  useEffect(() => {
    const previous = prevStageRef.current[activeCompanion];
    if (evolution.current.stage > previous) {
      prevStageRef.current[activeCompanion] = evolution.current.stage;
      setMotionState('evolve');
      setEvolutionBanner(
        `${profile.name} evolved into Stage ${evolution.current.stage}: ${evolution.current.title}!`
      );
      const t = window.setTimeout(() => setMotionState('idle'), 1100);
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
    setTilt({ x: -relY * 7, y: relX * 9 });
  };

  const actorProfile = GOTCHI_AI_ACTORS[activeCompanion];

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
      const resp = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleaned,
          companion: activeCompanion,
          targetLanguage: cockpitShellTarget,
          routingMode: 'auto',
          sensitiveData: false,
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
          setReactionText(
            `${profile.name}: Monthly free AI coins reached — buy Urban Poacher tokens or run local :8080.`
          );
          onOpenTokenStore('store');
        } else if (data?.code === 'GEMINI_PREPAYMENT_DEPLETED') {
          setReactionText(
            `${profile.name}: Cloud AI credits depleted — top up in AI Studio (ai.studio/projects) or run local :8080.`
          );
        } else {
          setReactionText(`${profile.name}: AI model standing by — check Script Studio or USB Vault.`);
        }
        return;
      }

      const engineLabel = data?.routeInfo?.engineLabel || 'Hybrid AI Router';
      setAiReply({
        actorName: profile.name,
        title: data.title || `${profile.name} Defensive Answer`,
        explanation: data.explanation || '',
        code: typeof data.code === 'string' ? data.code : '',
        engineLabel,
        shellLabel: data.shell || cockpitShellTarget,
        prompt: cleaned,
      });
      setReactionText(
        data.explanation
          ? `${profile.name}: ${String(data.explanation).slice(0, 96)}`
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

  const motionClass =
    motionState === 'idle'
      ? `animate-gotchi-idle-${activeCompanion}`
      : `animate-gotchi-${motionState}`;

  const stageGlowStyle =
    evolution.current.stage >= 5
      ? 'shadow-[0_0_55px_-12px_rgba(230,92,46,0.45)] border-[var(--cp-accent)]'
      : evolution.current.stage >= 3
      ? 'shadow-[0_0_40px_-14px_rgba(20,184,166,0.35)] border-[var(--cp-secondary)]'
      : 'border-[var(--cp-border)]';

  return (
    <section aria-label="Aussie Cyberpunk Companion Cockpit" className="cockpit-section space-y-7">
      {/* Cockpit Header & Species Switcher */}
      <div className="cockpit-hero-bar flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--cp-border)] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono text-[var(--cp-accent)]">
            Outback Tactical Cockpit · Stage {evolution.current.stage} of 6 · Mood: {mood}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC] text-balance">
            {profile.name} — {evolution.current.title}
          </h1>
          <p className="cockpit-tagline text-sm text-[var(--cp-muted)] max-w-2xl leading-relaxed">{profile.tagline}</p>
        </div>

        <div
          role="tablist"
          aria-label="Select active companion"
          data-testid="gotchi-selector-tablist"
          className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 bg-[#11161D] border border-[#24303D] rounded-lg w-full lg:w-auto shrink-0"
        >
          {COMPANION_PROFILES.map((item) => {
            const selected = item.id === activeCompanion;
            const itemStage = unlockedStages[item.id] ?? 1;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                data-testid={`select-gotchi-${item.id}`}
                aria-selected={selected}
                title={`${item.name} — ${item.role}`}
                onClick={() => {
                  onSelectCompanion(item.id);
                  setReactionText('');
                  setEvolutionBanner('');
                }}
                className={`px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-center focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  selected
                    ? ''
                    : 'text-[#9FB0C3] hover:text-white hover:bg-[#19222D]'
                }`}
                style={
                  selected
                    ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                    : undefined
                }
              >
                {item.name} · S{itemStage}
              </button>
            );
          })}
        </div>
      </div>

      {evolutionBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-5 py-3.5 rounded-xl bg-[#E65C2E]/15 border border-[#E65C2E]/50 text-sm text-[#FDE68A]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Flame className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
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
        {/* Left: Animated 3D Tamagotchi / Kaiju Pedestal & Care Deck */}
        <div className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden">
          {/* Live Character Bay */}
          <div
            className={`studio-stage-3d relative bg-[#0B0F14] aspect-square overflow-hidden flex items-center justify-center border-b transition-all duration-300 ${stageGlowStyle}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
            data-testid="companion-3d-stage"
          >
            {/* Subtle Cockpit Corner Framing Brackets */}
            <div className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#E65C2E]/60 z-10" />
            <div className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#14B8A6]/60 z-10" />

            {/* Top Speech Dialogue Strip */}
            <div className="absolute top-3 inset-x-10 z-10 flex justify-center pointer-events-none">
              <div className="bg-[#090C10]/85 backdrop-blur-xs border border-[#2A3746] rounded-lg px-3.5 py-1.5 text-[11px] font-mono text-[#E2E8F0] text-center max-w-full truncate">
                {reactionText || profile.idleLines[idleSpeechIndex % profile.idleLines.length]}
              </div>
            </div>

            <div
              className="studio-figure-card w-full h-full relative"
              style={{
                transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
            >
              {!imageErrorMap[evolution.activeImage] ? (
                <img
                  src={evolution.activeImage}
                  alt={`${profile.name} Stage ${evolution.current.stage} ${evolution.current.title} 3D render`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImageErrorMap((prev) => ({ ...prev, [evolution.activeImage]: true }))
                  }
                  style={{ filter: buildGotchiImageFilter(activeAppearance) }}
                  className={`w-full h-full object-cover select-none transition-[filter] duration-300 ${motionClass}`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#1A232E] to-[#0B0F14] text-slate-200">
                  <Shield className="w-10 h-10 text-[var(--cp-secondary)] mb-3" />
                  <p className="font-display font-semibold text-lg">{profile.name}</p>
                  <p className="text-xs text-slate-400 mt-1">{evolution.current.title}</p>
                </div>
              )}

              <GotchiAvatarOverlay
                companionId={activeCompanion}
                stage={evolution.current.stage}
                appearance={activeAppearance}
                equippedHeadTier={equippedHeadTier}
              />

              {/* Scrim for high-contrast character status */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-5 pt-14 pb-4">
                <div className="flex items-end justify-between gap-3 text-white">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[var(--cp-secondary)] tabular-nums">
                      Stage {evolution.current.stage} of 6 · Level {levelInfo.level}
                    </p>
                    <p className="text-base font-display font-semibold tracking-tight">
                      {evolution.current.title}
                    </p>
                    <p className="text-[11px] font-mono text-slate-300 leading-snug">
                      {activeToneSpec.label} · {activeHairSpec.label}
                      {activeAppearance.headwear !== 'none' ? ` · ${activeHeadSpec.label}` : ''}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-200 tabular-nums shrink-0">
                    <div>{xp} XP</div>
                    <div className="text-[#FDBA74]">Rating {stats.powerRating}</div>
                  </div>
                </div>
              </div>
            </div>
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
                </div>
              )}

              {/* Evolution Trial Confirmation Summary */}
              {showEvolutionTrial && readiness.canEvolve && readiness.nextStage && (
                <div
                  data-testid="evolution-trial-panel"
                  className="rounded-lg bg-[#161E28] border border-[var(--cp-accent)]/60 p-3.5 space-y-2.5 text-xs"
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
                        if (evolved) setShowEvolutionTrial(false);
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

        {/* Right: Actionable Field Operations Arena, Plain-English Prompt Deck & Modular Gear Bay */}
        <div className="lg:col-span-7 space-y-6">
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

          {/* Live Gotchi AI Actor Console — Platygotchi, Koalagotchi & Gatorgotchi as AI Faces */}
          <div
            data-testid="cockpit-gotchi-ai-console"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Speak Directly to {profile.name} · {actorProfile.actorTitle}
                </h2>
                <p className="text-xs text-[#9FB0C3] mt-0.5">
                  {profile.name} is the live face and voice for your Hybrid AI (Dual Standby Gemma 4 E4B ↔ Qwen 3.5 27B/14B + Frontier Cloud).
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#5EEAD4] whitespace-nowrap">
                <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                {actorProfile.preferredStandbySlot} ↔ Cloud
              </span>
            </div>

            <div
              data-testid="cockpit-coin-balance-bar"
              className="rounded-lg bg-[#0B0F14] border border-[#222D3A] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 text-[#CBD5E1]">
                <Coins className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
                <span>
                  Free Monthly Big AI:{' '}
                  <strong className="font-mono text-[#5EEAD4] tabular-nums">
                    {aiWallet ? `${aiWallet.freeCoinsRemaining}/${aiWallet.monthlyFreeLimit}` : '500/500'}
                  </strong>{' '}
                  coins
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
                Buy / Redeem AI Tokens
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
                  {aiReply.explanation && (
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">{aiReply.explanation}</p>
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
                  {aiReply.code && (
                    <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto max-h-40 overflow-y-auto leading-relaxed">
                      {aiReply.code}
                    </pre>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                    <button
                      type="button"
                      onClick={() => onDispatchPrompt(aiReply.prompt)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#5EEAD4] hover:text-white"
                    >
                      Open in Script Studio &amp; Sandbox
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
              <span className="text-xs text-[#8A9DB2]">Try:</span>
              {profile.samplePrompts.map((sample) => (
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
