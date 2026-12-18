import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  HeartHandshake,
  Plus,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { CompanionId, CompanionProfile } from '../data/seedData';
import type { CompanionVitals } from '../utils/tamagotchiEngine';
import {
  BOND_RITUALS,
  type BondRitualId,
  checkBondRitualEligibility,
  computeOverallCyberIq,
  CYBER_INTELLIGENCE_DRILLS,
  type CyberBondWorkspaceState,
  type CyberDiscipline,
  type CyberHatLens,
  type CyberIntelligenceDrill,
  evaluateBondTier,
  evaluateDisciplineRank,
  HAT_LENS_META,
  type MemoryCategory,
} from '../utils/cyberBondEngine';
import {
  getActiveCtfMonthKey,
  getMonthlyCtfSeason,
  type MonthlyCtfChallenge,
  type MonthlyCtfWorkspaceState,
} from '../utils/monthlyCtfEngine';
import { MonthlyCtfArenaPanel } from './MonthlyCtfArenaPanel';
import { GotchiSquadOpsPanel } from './GotchiSquadOpsPanel';
import { CtfCelebrationParticles } from './CtfCelebrationParticles';
import { HexStrikeAiHubPanel } from './HexStrikeAiHubPanel';
import type {
  GotchiSquadWorkspaceState,
  SquadAssemblyPlan,
  SquadMissionReceipt,
  SquadSizeCap,
} from '../utils/gotchiSquadEngine';

interface CyberBondAcademyPanelProps {
  profile: CompanionProfile;
  activeCompanion: CompanionId;
  vitals: CompanionVitals;
  bondState: CyberBondWorkspaceState;
  cooldowns: Record<string, number>;
  nowMs: number;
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
  onSubmitDrill: (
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
  onAskCompanionTopic: (prompt: string) => void;
  ctfState: MonthlyCtfWorkspaceState;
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
  requestedSubTab?: { tab: 'bond' | 'squad' | 'ctf' | 'drills' | 'codex' | 'hexstrike'; nonce: number } | null;
  squadState: GotchiSquadWorkspaceState;
  onChangePreferredSquadCap: (cap: SquadSizeCap) => void;
  onDeploySquadOperation: (
    plan: SquadAssemblyPlan,
    missionTitle: string
  ) => {
    receipt: SquadMissionReceipt;
    summary: string;
  };
  onAskSquadInChat: (prompt: string, plan: SquadAssemblyPlan) => void;
}

type AcademySubTab = 'bond' | 'squad' | 'ctf' | 'drills' | 'codex' | 'hexstrike';

const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  bond: 'Bond',
  tactical: 'Tactical',
  milestone: 'Milestone',
  'red-team': 'Red Team',
  'blue-team': 'Blue Team',
  'ethical-hacker': 'Ethical Hacking',
  preference: 'Lab Setup',
};

const QUICK_MEMORY_SUGGESTIONS: Array<{ text: string; category: MemoryCategory }> = [
  { text: 'Prefers Wireshark & tshark breakdowns for packet hunting', category: 'blue-team' },
  { text: 'Studying MITRE ATT&CK Purple Team detection mapping', category: 'red-team' },
  { text: 'Focuses on OWASP API security & ethical bug-bounty reporting', category: 'ethical-hacker' },
  { text: 'Runs a home lab on Kali Linux + Raspberry Pi 5', category: 'preference' },
];

export const CyberBondAcademyPanel: React.FC<CyberBondAcademyPanelProps> = ({
  profile,
  activeCompanion,
  vitals,
  bondState,
  cooldowns,
  nowMs,
  onUpdateCallsign,
  onSelectHatLens,
  onRunBondRitual,
  onAddMemory,
  onRemoveMemory,
  onSubmitDrill,
  onAskCompanionTopic,
  ctfState,
  onSubmitCtfFlag,
  onRevealCtfHint,
  requestedSubTab,
  squadState,
  onChangePreferredSquadCap,
  onDeploySquadOperation,
  onAskSquadInChat,
}) => {
  const [subTab, setSubTab] = useState<AcademySubTab>('bond');
  const [callsignDraft, setCallsignDraft] = useState(bondState.operatorCallsign);
  const [callsignSavedNotice, setCallsignSavedNotice] = useState('');
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryCategory, setMemoryCategory] = useState<MemoryCategory>('bond');
  const [memoryError, setMemoryError] = useState('');
  const [ritualFeedback, setRitualFeedback] = useState('');

  // Drill Arena state
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | CyberDiscipline>('all');
  const [selectedDrillId, setSelectedDrillId] = useState<string>(CYBER_INTELLIGENCE_DRILLS[0].id);
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [drillCelebrationActive, setDrillCelebrationActive] = useState<boolean>(false);
  const [drillResult, setDrillResult] = useState<{
    drillId: string;
    correct: boolean;
    xpEarned: number;
    iqEarned: number;
    bondEarned: number;
    firstTimeMastery: boolean;
    codexUnlocked: string | null;
  } | null>(null);

  useEffect(() => {
    setCallsignDraft(bondState.operatorCallsign);
  }, [bondState.operatorCallsign]);

  useEffect(() => {
    setRitualFeedback('');
    setDrillResult(null);
    setSelectedOptionId('');
    setMemoryError('');
  }, [activeCompanion]);

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab.tab);
    }
  }, [requestedSubTab]);

  const activeLens = bondState.activeHatLens[activeCompanion] ?? 'purple-mentor';
  const activeIq = bondState.cyberIq[activeCompanion] ?? { red: 30, blue: 30, ethical: 30 };
  const memories = bondState.bondMemories[activeCompanion] ?? [];
  const completedDrills = bondState.completedDrillIds[activeCompanion] ?? [];
  const learnedCodex = bondState.learnedCodex[activeCompanion] ?? [];
  const recentRituals = bondState.ritualLogs[activeCompanion] ?? [];
  const companionEp = ctfState.evolutionPoints[activeCompanion] ?? 0;
  const liveCtfSeason = useMemo(() => getMonthlyCtfSeason(getActiveCtfMonthKey()), []);
  const liveMonthSolvedCount = useMemo(() => {
    const solvedIds = new Set(
      (ctfState.solvedByCompanion[activeCompanion] ?? []).map((r) => r.challengeId)
    );
    return liveCtfSeason.challenges.filter((c) => solvedIds.has(c.id)).length;
  }, [activeCompanion, ctfState.solvedByCompanion, liveCtfSeason.challenges]);

  const bondTier = evaluateBondTier({
    bondScore: vitals.bond,
    memoryCount: memories.length,
    completedDrillCount: completedDrills.length,
  });
  const overallIq = computeOverallCyberIq(activeIq, bondTier.tier, learnedCodex.length);
  const redRank = evaluateDisciplineRank(activeIq.red);
  const blueRank = evaluateDisciplineRank(activeIq.blue);
  const ethicalRank = evaluateDisciplineRank(activeIq.ethical);

  const filteredDrills = useMemo(() => {
    if (disciplineFilter === 'all') return CYBER_INTELLIGENCE_DRILLS;
    return CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === disciplineFilter);
  }, [disciplineFilter]);

  const activeDrill =
    filteredDrills.find((d) => d.id === selectedDrillId) ??
    filteredDrills[0] ??
    CYBER_INTELLIGENCE_DRILLS[0];

  const handleSaveCallsign = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = callsignDraft.trim().slice(0, 32);
    if (!cleaned) return;
    onUpdateCallsign(cleaned);
    setCallsignSavedNotice(`Synced as "${cleaned}"`);
    window.setTimeout(() => setCallsignSavedNotice(''), 2500);
  };

  const handleAddMemorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddMemory(activeCompanion, memoryDraft, memoryCategory);
    if (!res.ok) {
      setMemoryError(res.error ?? 'Could not save memory.');
      return;
    }
    setMemoryDraft('');
    setMemoryError('');
  };

  const handleTriggerRitual = (ritualId: BondRitualId) => {
    const res = onRunBondRitual(activeCompanion, ritualId);
    setRitualFeedback(res.message);
  };

  const handleSelectDrill = (drillId: string) => {
    setSelectedDrillId(drillId);
    setSelectedOptionId('');
    setDrillResult(null);
  };

  const handleSubmitActiveDrill = () => {
    if (!selectedOptionId) return;
    const outcome = onSubmitDrill(activeCompanion, activeDrill, selectedOptionId);
    setDrillResult({
      drillId: activeDrill.id,
      ...outcome,
    });
    if (outcome.correct) {
      setDrillCelebrationActive(true);
      window.setTimeout(() => setDrillCelebrationActive(false), 2200);
    }
  };

  return (
    <section
      aria-label="Cyber Pet Bond and Cybersecurity Intelligence Studio"
      data-testid="cyber-bond-academy-panel"
      className="min-w-0 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5 relative"
    >
      <CtfCelebrationParticles active={drillCelebrationActive} />
      {/* Top Bond & Cyber IQ Telemetry Header */}
      <div className="space-y-3 border-b border-[#222D3A] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-[#5EEAD4]">
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span data-testid="bond-tier-label" className="whitespace-nowrap">
              Tier {bondTier.tier} · {bondTier.title}
            </span>
            <span className="text-[#475569]">·</span>
            <span
              className="text-[#FDBA74] tabular-nums whitespace-nowrap"
              data-testid="companion-cyber-iq"
            >
              Cyber IQ {overallIq}
            </span>
            <span className="text-[#475569]">·</span>
            <span
              className="text-[#FDE68A] tabular-nums whitespace-nowrap"
              data-testid="studio-ep-counter"
            >
              {companionEp} EP
            </span>
          </div>

          {/* Sub-view Switcher */}
          <div
            role="tablist"
            aria-label="Bond and Cyber IQ sections"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg max-w-full"
          >
            {(
              [
                { id: 'bond', label: 'Bond & Memory' },
                { id: 'squad', label: 'Squad & Tools' },
                { id: 'ctf', label: `Monthly CTFs (${liveMonthSolvedCount}/${liveCtfSeason.challenges.length})` },
                { id: 'drills', label: `Cyber Drills (${completedDrills.length}/${CYBER_INTELLIGENCE_DRILLS.length})` },
                { id: 'codex', label: `Codex (${learnedCodex.length})` },
                { id: 'hexstrike', label: 'HexStrike AI (0x4m4)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                data-testid={`academy-tab-${tab.id}`}
                onClick={() => setSubTab(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  subTab === tab.id
                    ? 'bg-[#1D2836] text-[#F8FAFC]'
                    : 'text-[#8A9DB2] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-display font-semibold text-[#F8FAFC]">
            {profile.name} Bond &amp; Cyber Intelligence Studio
          </h2>
          <p className="text-xs text-[#9FB0C3] leading-relaxed">
            Build real trust with {profile.name} and train elite mastery across Red Team emulation,
            Blue Team SOC detection, and Ethical Hacking.
          </p>
        </div>
      </div>

      {/* Active Cyber Lens Bar — tunes both drills & live AI Actor chat */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            Active Cyber Lens for {profile.name}
          </span>
          <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
            Bond Synergy: +{bondTier.iqBonusPercent}% IQ Gain · {memories.length} Memories
          </span>
        </div>

        <div
          role="group"
          aria-label="Select companion cybersecurity lens"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
        >
          {(['purple-mentor', 'red-team', 'blue-team', 'ethical-hacker'] as CyberHatLens[]).map(
            (lensId) => {
              const meta = HAT_LENS_META[lensId];
              const selected = activeLens === lensId;
              return (
                <button
                  key={lensId}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`hat-lens-${lensId}`}
                  onClick={() => onSelectHatLens(activeCompanion, lensId)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border text-left transition-colors ${
                    selected
                      ? 'bg-[#18222F] text-[#F8FAFC] border-[#5EEAD4]/60'
                      : 'bg-[#0B0F14] text-[#9FB0C3] border-[#222D3A] hover:border-[#334155] hover:text-white'
                  }`}
                >
                  <span className="block truncate">{meta.shortLabel}</span>
                </button>
              );
            }
          )}
        </div>
        <p className="text-[11px] text-[#8A9DB2] leading-relaxed">
          {HAT_LENS_META[activeLens].description}
        </p>
      </div>

      {/* 3-Discipline Cyber IQ Bar (Red / Blue / Ethical) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        {[
          {
            key: 'red',
            label: 'Red Team',
            rank: redRank,
            barClass: 'bg-[#E65C2E]',
            textClass: 'text-[#FDBA74]',
          },
          {
            key: 'blue',
            label: 'Blue Team',
            rank: blueRank,
            barClass: 'bg-[#14B8A6]',
            textClass: 'text-[#5EEAD4]',
          },
          {
            key: 'ethical',
            label: 'Ethical Hack',
            rank: ethicalRank,
            barClass: 'bg-[#F59E0B]',
            textClass: 'text-[#FDE68A]',
          },
        ].map((track) => (
          <div
            key={track.key}
            data-testid={`iq-track-${track.key}`}
            className="bg-[#0B0F14] border border-[#222D3A] rounded-lg px-3 py-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#CBD5E1] whitespace-nowrap">{track.label}</span>
              <span className={`font-mono tabular-nums whitespace-nowrap ${track.textClass}`}>
                R{track.rank.rank} · {track.rank.title}
              </span>
            </div>
            <div className="h-1.5 bg-[#1A2330] rounded-full overflow-hidden">
              <div
                className={`h-full ${track.barClass} transition-all duration-300`}
                style={{ width: `${track.rank.progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#8A9DB2] tabular-nums">
              <span>{track.rank.xp} IQ XP</span>
              <span>
                {track.rank.nextRankXp ? `Next: ${track.rank.nextRankXp}` : 'Grandmaster'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* SUB-TAB 1: BONDING RITUALS & MEMORY JOURNAL */}
      {subTab === 'bond' && (
        <div className="space-y-5 pt-2 border-t border-[#222D3A]">
          {/* Operator Callsign & Bond Tier Progress */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 space-y-2 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F8FAFC] whitespace-nowrap tabular-nums">
                    Bond · {vitals.bond}%
                  </span>
                  <span className="font-mono text-[11px] text-[#5EEAD4] whitespace-nowrap">
                    {bondTier.nextTierTitle ? `Next: ${bondTier.nextTierTitle}` : 'Max Tier'}
                  </span>
                </div>
                <div className="h-1.5 bg-[#1A2330] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F59E0B] transition-all duration-300"
                    style={{ width: `${bondTier.progressPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#9FB0C3] leading-relaxed">{bondTier.summary}</p>
              </div>
              {bondTier.nextTierTitle && (
                <p className="text-[11px] font-mono text-[#8A9DB2]">
                  Unlock {bondTier.nextTierTitle}: {bondTier.nextTierRequirement}
                </p>
              )}
            </div>

            <form
              onSubmit={handleSaveCallsign}
              className="md:col-span-5 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 space-y-2"
            >
              <label
                htmlFor="operator-callsign-input"
                className="flex items-center justify-between text-xs font-semibold text-[#F8FAFC]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  Your Operator Callsign
                </span>
                {callsignSavedNotice && (
                  <span className="font-mono text-[10px] text-[#22C55E]">
                    {callsignSavedNotice}
                  </span>
                )}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="operator-callsign-input"
                  data-testid="operator-callsign-input"
                  type="text"
                  maxLength={32}
                  value={callsignDraft}
                  onChange={(e) => setCallsignDraft(e.target.value)}
                  placeholder="e.g. CipherFox"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#5EEAD4]"
                />
                <button
                  type="submit"
                  data-testid="save-callsign-btn"
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1D2836] hover:bg-[#263547] border border-[#334155] text-[#F8FAFC] whitespace-nowrap transition-colors"
                >
                  Save
                </button>
              </div>
              <p className="text-[11px] text-[#8A9DB2]">
                All 7 cyber pets greet and mentor you directly by this callsign.
              </p>
            </form>
          </div>

          {/* 4 Interactive Bonding Rituals */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                Bonding Rituals with {profile.name}
              </h3>
              <span className="text-[11px] font-mono text-[#8A9DB2]">
                Favorite Snack: {profile.favoriteSnack}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BOND_RITUALS.map((ritual) => {
                const check = checkBondRitualEligibility({
                  companionId: activeCompanion,
                  ritualId: ritual.id,
                  vitals,
                  cooldowns,
                  nowMs,
                });
                const label =
                  ritual.id === 'favorite-treat'
                    ? `Hand-Feed ${profile.favoriteSnack}`
                    : ritual.label;

                return (
                  <button
                    key={ritual.id}
                    type="button"
                    data-testid={`bond-ritual-${ritual.id}`}
                    disabled={!check.allowed}
                    title={check.reason}
                    onClick={() => handleTriggerRitual(ritual.id)}
                    className="text-left p-3 rounded-lg bg-[#0B0F14] hover:bg-[#141D28] disabled:opacity-50 disabled:cursor-not-allowed border border-[#222D3A] hover:border-[#3A4A5E] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F8FAFC]">{label}</span>
                      <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums whitespace-nowrap">
                        {check.remainingMs > 0
                          ? `${Math.ceil(check.remainingMs / 1000)}s`
                          : `+${ritual.bondDelta} Bond`}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9FB0C3] leading-snug">{ritual.shortDesc}</p>
                  </button>
                );
              })}
            </div>

            {(ritualFeedback || recentRituals[0]) && (
              <div
                role="status"
                data-testid="bond-ritual-feedback"
                className="rounded-lg bg-[#0B161A] border border-[#14B8A6]/35 px-3.5 py-2.5 text-xs text-[#E2E8F0] space-y-1"
              >
                <p className="leading-relaxed">
                  {ritualFeedback || recentRituals[0]?.companionReply}
                </p>
                {recentRituals[0] && (
                  <p className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
                    Latest ritual: {recentRituals[0].ritualLabel} · +{recentRituals[0].xpDelta} XP ·{' '}
                    {recentRituals[0].iqSummary}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Persistent Companion Memory Journal */}
          <div className="space-y-3 pt-2 border-t border-[#222D3A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  {profile.name}’s Persistent Memory Journal
                </h3>
                <p className="text-[11px] text-[#8A9DB2]">
                  Teach {profile.name} your tools, lab habits, or learning goals — saved to local
                  storage &amp; USB snapshots and recalled in every AI conversation.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
                {memories.length} / 24 Stored
              </span>
            </div>

            <form onSubmit={handleAddMemorySubmit} className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="memory-category-select" className="sr-only">
                Memory category
              </label>
              <select
                id="memory-category-select"
                value={memoryCategory}
                onChange={(e) => setMemoryCategory(e.target.value as MemoryCategory)}
                className="px-2.5 py-2 text-xs rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#E2E8F0] focus:outline-none focus:border-[#5EEAD4]"
              >
                {Object.entries(MEMORY_CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              <label htmlFor="companion-memory-input" className="sr-only">
                Add a memory note for {profile.name}
              </label>
              <input
                id="companion-memory-input"
                data-testid="companion-memory-input"
                type="text"
                maxLength={180}
                value={memoryDraft}
                onChange={(e) => {
                  setMemoryDraft(e.target.value);
                  if (memoryError) setMemoryError('');
                }}
                placeholder={`Teach ${profile.name} something to remember (e.g. "My home lab uses Kali + Wireshark")`}
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#5EEAD4]"
              />
              <button
                type="submit"
                data-testid="add-memory-btn"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 whitespace-nowrap transition-all"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Save Memory
              </button>
            </form>

            {memoryError && (
              <p role="alert" className="text-xs text-[#FDBA74]">
                {memoryError}
              </p>
            )}

            {memories.length === 0 ? (
              <div className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-3.5 space-y-2.5">
                <p className="text-xs text-[#9FB0C3]">
                  No personal memories saved for {profile.name} yet. Tap a starter note below or
                  write your own:
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_MEMORY_SUGGESTIONS.map((item) => (
                    <button
                      key={item.text}
                      type="button"
                      onClick={() => onAddMemory(activeCompanion, item.text, item.category)}
                      className="text-left px-2.5 py-1.5 text-[11px] rounded-md bg-[#141D28] hover:bg-[#1D2A3A] border border-[#2A3746] text-[#CBD5E1] transition-colors"
                    >
                      + {item.text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ul
                data-testid="companion-memory-list"
                className="divide-y divide-[#1E2936] rounded-lg bg-[#0B0F14] border border-[#222D3A]"
              >
                {memories.map((mem) => (
                  <li
                    key={mem.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="font-mono text-[10px] text-[#5EEAD4]">
                        {MEMORY_CATEGORY_LABELS[mem.category]}
                      </span>
                      <p className="text-[#E2E8F0] leading-snug break-words">{mem.text}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove memory: ${mem.text}`}
                      onClick={() => onRemoveMemory(activeCompanion, mem.id)}
                      className="p-1.5 rounded text-[#8A9DB2] hover:text-[#FDBA74] hover:bg-[#19222D] shrink-0 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: GOTCHI SQUAD OPS, REAL-WORLD TOOLS & INTER-GOTCHI SYNERGY */}
      {subTab === 'squad' && (
        <GotchiSquadOpsPanel
          profile={profile}
          activeCompanion={activeCompanion}
          squadState={squadState}
          onChangePreferredSquadCap={onChangePreferredSquadCap}
          onDeploySquadOperation={onDeploySquadOperation}
          onAskSquadInChat={onAskSquadInChat}
        />
      )}

      {/* SUB-TAB 3: MONTHLY CTFs (XP & EVOLUTION POINTS) */}
      {subTab === 'ctf' && (
        <MonthlyCtfArenaPanel
          profile={profile}
          activeCompanion={activeCompanion}
          ctfState={ctfState}
          bondIqBonusPercent={bondTier.iqBonusPercent}
          onSubmitFlag={onSubmitCtfFlag}
          onRevealHint={onRevealCtfHint}
          onAskCompanionHint={onAskCompanionTopic}
        />
      )}

      {/* SUB-TAB 3: RED TEAM / BLUE TEAM / ETHICAL HACKING INTELLIGENCE DRILLS */}
      {subTab === 'drills' && (
        <div className="space-y-4 pt-2 border-t border-[#222D3A]">
          {/* Discipline Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter cyber intelligence drills by discipline"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg"
            >
              {(
                [
                  { id: 'all', label: 'All (12)' },
                  { id: 'red-team', label: 'Red Team (4)' },
                  { id: 'blue-team', label: 'Blue Team (4)' },
                  { id: 'ethical-hacker', label: 'Ethical Hacking (4)' },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  aria-pressed={disciplineFilter === flt.id}
                  data-testid={`drill-filter-${flt.id}`}
                  onClick={() => {
                    setDisciplineFilter(flt.id);
                    const nextList =
                      flt.id === 'all'
                        ? CYBER_INTELLIGENCE_DRILLS
                        : CYBER_INTELLIGENCE_DRILLS.filter((d) => d.discipline === flt.id);
                    if (nextList[0]) {
                      handleSelectDrill(nextList[0].id);
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    disciplineFilter === flt.id
                      ? 'bg-[#1D2836] text-[#F8FAFC]'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
              Authorized Lab &amp; Defense Curriculum
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Drill Selector Column */}
            <div className="md:col-span-5 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredDrills.map((drill) => {
                const mastered = completedDrills.includes(drill.id);
                const active = drill.id === activeDrill.id;
                const discLabel =
                  drill.discipline === 'red-team'
                    ? 'Red Team'
                    : drill.discipline === 'blue-team'
                    ? 'Blue Team'
                    : 'Ethical';
                return (
                  <button
                    key={drill.id}
                    type="button"
                    data-testid={`select-drill-${drill.id}`}
                    onClick={() => handleSelectDrill(drill.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors space-y-1 ${
                      active
                        ? 'bg-[#17212E] border-[#5EEAD4]/60 text-[#F8FAFC]'
                        : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span
                        className={
                          drill.discipline === 'red-team'
                            ? 'text-[#FDBA74]'
                            : drill.discipline === 'blue-team'
                            ? 'text-[#5EEAD4]'
                            : 'text-[#FDE68A]'
                        }
                      >
                        {discLabel} · {drill.mitreOrOwaspRef}
                      </span>
                      {mastered && (
                        <span className="inline-flex items-center gap-1 text-[#22C55E]">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Mastered
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold leading-snug">{drill.title}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Scenario Workbench */}
            <div
              data-testid="active-cyber-drill-card"
              className="md:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#5EEAD4]">
                  {activeDrill.mitreOrOwaspRef} · {activeDrill.difficulty}
                </span>
                <span className="font-mono text-[11px] text-[#FDBA74] tabular-nums">
                  +{activeDrill.baseIq} IQ · +{activeDrill.baseBond} Bond
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  {activeDrill.title}
                </h3>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">{activeDrill.scenario}</p>
              </div>

              <pre className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {activeDrill.telemetrySnippet}
              </pre>

              <p className="text-xs font-semibold text-[#F8FAFC]">{activeDrill.question}</p>

              <div role="radiogroup" aria-label={activeDrill.question} className="space-y-2">
                {activeDrill.options.map((opt) => {
                  const chosen = selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      data-testid={`drill-option-${opt.id}`}
                      onClick={() => setSelectedOptionId(opt.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs leading-relaxed transition-colors ${
                        chosen
                          ? 'bg-[#172330] border-[#5EEAD4] text-[#F8FAFC]'
                          : 'bg-[#11161D] border-[#24303D] text-[#CBD5E1] hover:border-[#3A4A5E]'
                      }`}
                    >
                      <span className="font-mono text-[#5EEAD4] mr-2 uppercase">{opt.id}.</span>
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-testid="submit-cyber-drill-btn"
                  disabled={!selectedOptionId}
                  onClick={handleSubmitActiveDrill}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                >
                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                  Verify &amp; Train {profile.name}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onAskCompanionTopic(
                      `Walk me through ${activeDrill.title} (${activeDrill.mitreOrOwaspRef}) — explain both the authorized Red Team signal and the exact Blue Team detection & hardening steps.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9FB0C3] hover:text-[#5EEAD4] transition-colors"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Discuss live with {profile.name}
                </button>
              </div>

              {/* Expert Red/Blue/Ethical Debrief */}
              {drillResult && drillResult.drillId === activeDrill.id && (
                <div
                  role="status"
                  data-testid="cyber-drill-debrief"
                  className={`rounded-lg p-3.5 border space-y-2.5 text-xs ${
                    drillResult.correct
                      ? 'bg-[#081A17] border-[#14B8A6]/45 text-[#E2E8F0]'
                      : 'bg-[#1C120D] border-[#E65C2E]/45 text-[#FDE68A]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {drillResult.correct
                        ? `${profile.name} mastered this concept!`
                        : `Good field rep — review the Purple Team breakdown below and try again.`}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#5EEAD4]">
                      +{drillResult.iqEarned} IQ · +{drillResult.xpEarned} XP · +
                      {drillResult.bondEarned} Bond
                    </span>
                  </div>

                  {drillResult.codexUnlocked && (
                    <p className="font-mono text-[11px] text-[#22C55E]">
                      Unlocked in Cyber Codex: {drillResult.codexUnlocked}
                    </p>
                  )}

                  <div className="space-y-1.5 text-[11px] text-[#CBD5E1] leading-relaxed pt-1 border-t border-white/10">
                    <p>
                      <strong className="text-[#FDBA74]">Red Team Mechanics:</strong>{' '}
                      {activeDrill.redTeamPerspective}
                    </p>
                    <p>
                      <strong className="text-[#5EEAD4]">Blue Team Detection &amp; Fix:</strong>{' '}
                      {activeDrill.blueTeamDefense}
                    </p>
                    <p>
                      <strong className="text-[#FDE68A]">Ethical Guardrail:</strong>{' '}
                      {activeDrill.ethicalTakeaway}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: LEARNED CYBER CODEX */}
      {subTab === 'codex' && (
        <div className="space-y-3 pt-2 border-t border-[#222D3A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                {profile.name}’s Neural Cyber Codex
              </h3>
              <p className="text-[11px] text-[#8A9DB2]">
                Every concept mastered here is automatically injected into {profile.name}’s AI
                mentorship context.
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
              {learnedCodex.length} / {CYBER_INTELLIGENCE_DRILLS.length} Mastered
            </span>
          </div>

          {learnedCodex.length === 0 ? (
            <div className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  No Cyber Codex entries unlocked for {profile.name} yet
                </p>
                <p className="text-xs text-[#9FB0C3]">
                  Complete your first Red Team, Blue Team, or Ethical Hacking drill to permanently
                  boost {profile.name}’s intelligence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('drills')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 whitespace-nowrap self-start sm:self-auto"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                Open Cyber Drills
              </button>
            </div>
          ) : (
            <ul
              data-testid="learned-codex-list"
              className="divide-y divide-[#1E2936] rounded-lg bg-[#0B0F14] border border-[#222D3A]"
            >
              {learnedCodex.map((topic) => (
                <li
                  key={topic}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <span className="inline-flex items-center gap-2 text-[#E2E8F0] font-medium">
                    <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" aria-hidden="true" />
                    {topic}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onAskCompanionTopic(
                        `Quiz me on ${topic} and give one practical lab audit command I can verify safely.`
                      )
                    }
                    className="text-[11px] font-semibold text-[#5EEAD4] hover:text-white whitespace-nowrap"
                  >
                    Deep-Dive with {profile.name} →
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {subTab === 'hexstrike' && (
        <div className="pt-2 border-t border-[#222D3A]">
          <HexStrikeAiHubPanel
            profile={profile}
            activeCompanion={activeCompanion}
            onDispatchToStudio={onAskCompanionTopic}
            companionRanks={activeIq}
          />
        </div>
      )}
    </section>
  );
};
