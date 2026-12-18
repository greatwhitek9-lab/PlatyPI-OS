import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  HelpCircle,
  Lock,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { CompanionId, CompanionProfile } from '../data/seedData';
import {
  applyCaesarShift,
  decodeBase64Safe,
  decodeHexSafe,
  decodeJwtPayloadSafe,
  getActiveCtfMonthKey,
  getBrowsableCtfMonthKeys,
  getMonthlyCtfSeason,
  getTimeUntilNextCtfDrop,
  type MonthlyCtfChallenge,
  type MonthlyCtfWorkspaceState,
} from '../utils/monthlyCtfEngine';
import { CtfCelebrationParticles } from './CtfCelebrationParticles';

interface MonthlyCtfArenaPanelProps {
  profile: CompanionProfile;
  activeCompanion: CompanionId;
  ctfState: MonthlyCtfWorkspaceState;
  bondIqBonusPercent: number;
  onSubmitFlag: (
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
  onRevealHint: (companionId: CompanionId, challengeId: string, level: 1 | 2) => void;
  onAskCompanionHint: (prompt: string) => void;
}

type DecoderToolMode = 'base64' | 'hex' | 'rot13' | 'jwt';

export const MonthlyCtfArenaPanel: React.FC<MonthlyCtfArenaPanelProps> = ({
  profile,
  activeCompanion,
  ctfState,
  bondIqBonusPercent,
  onSubmitFlag,
  onRevealHint,
  onAskCompanionHint,
}) => {
  const now = useMemo(() => new Date(), []);
  const liveMonthKey = getActiveCtfMonthKey(now);
  const browsableMonths = useMemo(() => getBrowsableCtfMonthKeys(now), [now]);
  const nextDropCountdown = useMemo(() => getTimeUntilNextCtfDrop(now), [now]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(liveMonthKey);
  const selectedMonthMeta =
    browsableMonths.find((m) => m.monthKey === selectedMonthKey) ?? browsableMonths[0];
  const isUpcomingLocked = selectedMonthMeta.status === 'upcoming';

  const season = useMemo(() => getMonthlyCtfSeason(selectedMonthKey), [selectedMonthKey]);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(season.challenges[0].id);
  const [flagDraft, setFlagDraft] = useState('');
  const [submitStatus, setSubmitStatus] = useState<{
    challengeId: string;
    ok: boolean;
    feedback: string;
    seasonBonusUnlocked?: boolean;
    challengeCompleted?: boolean;
  } | null>(null);
  const [artifactCopied, setArtifactCopied] = useState(false);
  const [celebrationActive, setCelebrationActive] = useState(false);

  // Built-in Offline CTF Decoder Workbench
  const [decoderOpen, setDecoderOpen] = useState(false);
  const [decoderMode, setDecoderMode] = useState<DecoderToolMode>('base64');
  const [decoderInput, setDecoderInput] = useState('');

  useEffect(() => {
    setSelectedChallengeId(season.challenges[0].id);
    setFlagDraft('');
    setSubmitStatus(null);
  }, [season.monthKey]);

  useEffect(() => {
    setFlagDraft('');
    setSubmitStatus(null);
  }, [activeCompanion]);

  const activeChallenge =
    season.challenges.find((c) => c.id === selectedChallengeId) ?? season.challenges[0];

  const solvedList = ctfState.solvedByCompanion[activeCompanion] ?? [];
  const solvedIds = useMemo(() => new Set(solvedList.map((r) => r.challengeId)), [solvedList]);
  const seasonSolvedCount = season.challenges.filter((c) => solvedIds.has(c.id)).length;
  const seasonComplete = seasonSolvedCount === season.challenges.length;
  const seasonBonusClaimed = (ctfState.claimedMonthBonuses[activeCompanion] ?? []).includes(
    season.monthKey
  );
  const companionEp = ctfState.evolutionPoints[activeCompanion] ?? 0;

  const progressKey = `${activeCompanion}:${activeChallenge.id}`;
  const currentStageIndex = ctfState.challengeProgress[progressKey] ?? 0;
  const isFullySolved = solvedIds.has(activeChallenge.id);
  const activeStage =
    activeChallenge.stages[Math.min(currentStageIndex, activeChallenge.stages.length - 1)] ??
    activeChallenge.stages[0];

  const hintKey = `${activeCompanion}:${activeChallenge.id}`;
  const revealedHintLevel = ctfState.revealedHints[hintKey] ?? 0;

  const decoderOutput = useMemo(() => {
    if (!decoderInput.trim()) return '';
    if (decoderMode === 'base64') return decodeBase64Safe(decoderInput);
    if (decoderMode === 'hex') return decodeHexSafe(decoderInput);
    if (decoderMode === 'rot13') return applyCaesarShift(decoderInput, 13);
    return decodeJwtPayloadSafe(decoderInput);
  }, [decoderInput, decoderMode]);

  const handleLoadArtifactIntoDecoder = () => {
    setDecoderOpen(true);
    setDecoderInput(activeStage.artifactContent || activeChallenge.artifactContent);
  };

  const handleFlagFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSubmitFlag(activeCompanion, activeChallenge, flagDraft);
    setSubmitStatus({
      challengeId: activeChallenge.id,
      ok: res.ok,
      feedback: res.feedback,
      seasonBonusUnlocked: res.seasonBonusUnlocked,
      challengeCompleted: res.challengeCompleted,
    });
    if (res.ok) {
      setFlagDraft('');
      setCelebrationActive(true);
      window.setTimeout(() => setCelebrationActive(false), 2200);
    }
  };

  return (
    <div data-testid="monthly-ctf-arena" className="min-w-0 space-y-4 pt-2 border-t border-[#222D3A] relative">
      <CtfCelebrationParticles active={celebrationActive} />

      {/* Season Header & Monthly Rotation Countdown */}
      <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#FDBA74] font-semibold">
                <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {season.monthName} {season.year} · {season.seasonCodeName}
              </span>
              <span className="text-[#475569]">·</span>
              <span className="text-[#5EEAD4] tabular-nums whitespace-nowrap" data-testid="ctf-ep-balance">
                {companionEp} Evolution Points (EP)
              </span>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">{season.themeSummary}</p>
          </div>

          <div
            data-testid="ctf-next-drop-countdown"
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#CBD5E1] sm:whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
            <span className="tabular-nums">{nextDropCountdown.label}</span>
          </div>
        </div>

        {/* Month Season Selector (Live + Archive + Next Month Preview) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1D2733]">
          <div
            role="group"
            aria-label="Select monthly CTF season"
            className="flex flex-wrap items-center gap-1"
          >
            {browsableMonths.map((item) => {
              const active = item.monthKey === selectedMonthKey;
              return (
                <button
                  key={item.monthKey}
                  type="button"
                  data-testid={`ctf-month-${item.status}-${item.monthKey}`}
                  aria-pressed={active}
                  onClick={() => setSelectedMonthKey(item.monthKey)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#182330] border-[#5EEAD4]/60 text-[#F8FAFC]'
                      : 'bg-[#11161D] border-[#222D3A] text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {item.status === 'upcoming' && (
                    <Lock className="w-3 h-3 inline mr-1 -mt-0.5 text-[#F59E0B]" aria-hidden="true" />
                  )}
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
            <span className="text-[#9FB0C3] whitespace-nowrap" data-testid="ctf-season-progress">
              Season: {seasonSolvedCount} / {season.challenges.length} Flags
            </span>
            {seasonBonusClaimed ? (
              <span className="inline-flex items-center gap-1 text-[#22C55E] whitespace-nowrap">
                <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Season Cleared (+100 XP / +50 EP)
              </span>
            ) : (
              <span className="text-[#FDE68A] whitespace-nowrap">
                Clear 5/5: +{season.completionBonusXp} XP · +{season.completionBonusEp} EP
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming Month Locked State */}
      {isUpcomingLocked ? (
        <div
          data-testid="ctf-upcoming-locked"
          className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-5 text-center space-y-2.5"
        >
          <Lock className="w-6 h-6 text-[#F59E0B] mx-auto" aria-hidden="true" />
          <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
            {season.monthName} {season.year} — {season.seasonCodeName} Unlocks Soon
          </h3>
          <p className="text-xs text-[#9FB0C3] max-w-lg mx-auto leading-relaxed">
            New monthly CTF challenges drop automatically on the 1st of every month with 5 fresh
            Crypto, Wireshark/PCAP, Web AppSec, DFIR, and Purple Boss flags worth bonus XP and
            Evolution Points.
          </p>
          <p className="font-mono text-xs text-[#5EEAD4] tabular-nums">{nextDropCountdown.label}</p>
          <button
            type="button"
            onClick={() => setSelectedMonthKey(liveMonthKey)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 transition-all"
          >
            Return to Live {getMonthlyCtfSeason(liveMonthKey).monthName} CTF
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Challenge Roster Column */}
          <div className="min-w-0 md:col-span-5 space-y-1.5">
            {season.challenges.map((ch) => {
              const solved = solvedIds.has(ch.id);
              const active = ch.id === activeChallenge.id;
              const stagesCount = ch.stages.length;
              const chProg = ctfState.challengeProgress[`${activeCompanion}:${ch.id}`] ?? 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  data-testid={`select-ctf-${ch.id}`}
                  onClick={() => {
                    setSelectedChallengeId(ch.id);
                    setFlagDraft('');
                    setSubmitStatus(null);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors space-y-1 ${
                    active
                      ? 'bg-[#17212E] border-[#5EEAD4]/60 text-[#F8FAFC]'
                      : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span
                      className={`truncate ${
                        ch.category === 'Purple Boss'
                          ? 'text-[#E879F9]'
                          : ch.discipline === 'blue-team'
                          ? 'text-[#5EEAD4]'
                          : 'text-[#FDBA74]'
                      }`}
                    >
                      {ch.category} · {ch.difficulty} ({stagesCount} {stagesCount === 1 ? 'Stage' : 'Stages'})
                    </span>
                    {solved ? (
                      <span className="inline-flex items-center gap-1 text-[#22C55E] shrink-0 whitespace-nowrap">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Captured
                      </span>
                    ) : chProg > 0 ? (
                      <span className="text-[#FBBF24] shrink-0 whitespace-nowrap">
                        Stage {chProg + 1}/{stagesCount}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs font-semibold leading-snug">{ch.title}</div>
                  <div
                    className={`text-[10px] font-mono tabular-nums ${
                      solved ? 'text-[#8A9DB2]' : 'text-[#FDE68A]'
                    }`}
                  >
                    +{ch.xpReward} XP · +{ch.evolutionPointsReward} EP
                  </div>
                </button>
              );
            })}

            {seasonComplete && (
              <div className="rounded-lg bg-[#081A17] border border-[#14B8A6]/40 px-3 py-2.5 text-[11px] text-[#5EEAD4] flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {profile.name} swept all 5 flags in {season.monthName} {season.year}!
                </span>
              </div>
            )}
          </div>

          {/* Active Challenge Terminal & Offline Decoder */}
          <div
            data-testid="active-ctf-challenge-card"
            className="min-w-0 md:col-span-7 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-[#5EEAD4]">{activeChallenge.mitreOrOwaspRef}</span>
              <span className="text-[#FDBA74] tabular-nums">
                +{activeChallenge.xpReward} XP · +{activeChallenge.evolutionPointsReward} EP · +
                {activeChallenge.bondReward} Bond
                {bondIqBonusPercent > 0 ? ` (+${bondIqBonusPercent}% Bond Boost)` : ''}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  {activeChallenge.title}
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#182330] text-[#5EEAD4] border border-[#2C3A4B]">
                  {isFullySolved
                    ? 'Fully Cleared ✓'
                    : `Stage ${activeStage.stageNumber} of ${activeChallenge.stages.length}: ${activeStage.title}`}
                </span>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {isFullySolved ? activeChallenge.briefing : activeStage.briefing}
              </p>
            </div>

            {/* Progressive Stage Stepper Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeChallenge.stages.map((st) => {
                const isCurrent = !isFullySolved && st.stageNumber === activeStage.stageNumber;
                const isPast = isFullySolved || st.stageNumber < activeStage.stageNumber;
                return (
                  <div
                    key={st.stageNumber}
                    className={`px-2.5 py-1 text-[10px] font-mono rounded-md border flex items-center gap-1 transition-all ${
                      isCurrent
                        ? 'bg-[#14B8A6]/20 border-[#5EEAD4] text-[#5EEAD4] font-semibold'
                        : isPast
                        ? 'bg-[#0E1A17] border-[#22C55E]/40 text-[#22C55E]'
                        : 'bg-[#11161D] border-[#222D3A] text-[#64748B]'
                    }`}
                  >
                    {isPast ? <Check className="w-3 h-3" /> : <span className="w-2 h-2 rounded-full bg-current inline-block" />}
                    <span>Stage {st.stageNumber}: {st.title.split(':')[1]?.trim() || st.title}</span>
                  </div>
                );
              })}
            </div>

            {/* Artifact Code Box */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono text-[#8A9DB2]">
                  {activeStage.artifactLabel || activeChallenge.artifactLabel}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="ctf-load-decoder-btn"
                    onClick={handleLoadArtifactIntoDecoder}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5EEAD4] hover:text-white transition-colors"
                  >
                    <Wrench className="w-3 h-3" aria-hidden="true" />
                    Open in CTF Decoder
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          activeStage.artifactContent || activeChallenge.artifactContent
                        );
                        setArtifactCopied(true);
                        window.setTimeout(() => setArtifactCopied(false), 1500);
                      } catch {
                        // ignore
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9FB0C3] hover:text-white transition-colors"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    {artifactCopied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <pre
                data-testid="ctf-artifact-block"
                className="p-3 rounded-md bg-[#05080C] border border-[#1E293B] text-[#E2E8F0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed"
              >
                {activeStage.artifactContent || activeChallenge.artifactContent}
              </pre>
            </div>

            {/* Built-in Offline CTF Decoder Workbench */}
            {decoderOpen && (
              <div
                data-testid="ctf-decoder-workbench"
                className="rounded-lg bg-[#0F151E] border border-[#2C3A4B] p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    Offline CTF Decoder Workbench
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'base64', label: 'Base64' },
                        { id: 'hex', label: 'Hex → UTF-8' },
                        { id: 'rot13', label: 'ROT13' },
                        { id: 'jwt', label: 'JWT Payload' },
                      ] as const
                    ).map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        data-testid={`decoder-mode-${tool.id}`}
                        aria-pressed={decoderMode === tool.id}
                        onClick={() => setDecoderMode(tool.id)}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors ${
                          decoderMode === tool.id
                            ? 'bg-[#14B8A6] text-[#041412] font-semibold'
                            : 'bg-[#18222F] text-[#9FB0C3] hover:text-white'
                        }`}
                      >
                        {tool.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDecoderOpen(false)}
                      className="px-1.5 py-0.5 text-[11px] text-[#8A9DB2] hover:text-white"
                    >
                      Hide
                    </button>
                  </div>
                </div>

                <label htmlFor="ctf-decoder-input" className="sr-only">
                  Encoded CTF artifact input
                </label>
                <textarea
                  id="ctf-decoder-input"
                  data-testid="ctf-decoder-input"
                  rows={2}
                  value={decoderInput}
                  onChange={(e) => setDecoderInput(e.target.value)}
                  placeholder="Paste Base64, Hex bytes, ROT13 text, or a JWT token here..."
                  className="w-full px-2.5 py-2 rounded-md bg-[#05080C] border border-[#24303D] text-[#E2E8F0] font-mono text-[11px] focus:outline-none focus:border-[#5EEAD4]"
                />

                {decoderOutput && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#5EEAD4]">
                      <span className="whitespace-nowrap">Decoded Output</span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setDecoderInput(decoderOutput)}
                          className="text-[#9FB0C3] hover:text-white whitespace-nowrap"
                        >
                          Pipe to Input ↺
                        </button>
                        {decoderOutput.includes('PLATYPI{') && (
                          <button
                            type="button"
                            data-testid="ctf-use-decoded-flag-btn"
                            onClick={() => {
                              const match = /PLATYPI\{[^}\s"]+\}/i.exec(decoderOutput);
                              if (match) setFlagDraft(match[0]);
                            }}
                            className="text-[#22C55E] hover:text-white font-semibold whitespace-nowrap"
                          >
                            Use Flag →
                          </button>
                        )}
                      </div>
                    </div>
                    <pre
                      data-testid="ctf-decoder-output"
                      className="p-2.5 rounded bg-[#05080C] border border-[#14B8A6]/35 text-[#A7F3D0] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all"
                    >
                      {decoderOutput}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Flag Submission Form */}
            {!isFullySolved ? (
              <form onSubmit={handleFlagFormSubmit} className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="ctf-flag-input" className="sr-only">
                  Submit Stage {activeStage.stageNumber} flag in PLATYPI format
                </label>
                <input
                  id="ctf-flag-input"
                  data-testid="ctf-flag-input"
                  type="text"
                  value={flagDraft}
                  onChange={(e) => setFlagDraft(e.target.value)}
                  placeholder={`Enter Stage ${activeStage.stageNumber} flag e.g. PLATYPI{...}`}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#5EEAD4]"
                />
                <button
                  type="submit"
                  data-testid="ctf-submit-flag-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 whitespace-nowrap transition-all"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  Submit Stage {activeStage.stageNumber} Flag
                </button>
              </form>
            ) : (
              <div className="rounded-lg bg-[#081A17] border border-[#14B8A6]/4id p-3 text-center text-xs text-[#5EEAD4] font-semibold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                <span>Challenge Fully Cleared &amp; Captured!</span>
              </div>
            )}

            {/* Progressive Hints & Live AI Mentor Shortcut */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="ctf-reveal-hint1-btn"
                  onClick={() => onRevealHint(activeCompanion, activeChallenge.id, 1)}
                  className="inline-flex items-center gap-1 text-[#9FB0C3] hover:text-[#FDE68A] transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {revealedHintLevel >= 1 ? 'Hint 1 Revealed' : 'Hint 1 (Free)'}
                </button>
                {revealedHintLevel >= 1 && (
                  <button
                    type="button"
                    data-testid="ctf-reveal-hint2-btn"
                    onClick={() => onRevealHint(activeCompanion, activeChallenge.id, 2)}
                    className="inline-flex items-center gap-1 text-[#9FB0C3] hover:text-[#FDBA74] transition-colors"
                  >
                    {revealedHintLevel >= 2 ? 'Hint 2 Revealed' : 'Hint 2 (-15% XP, Full EP)'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  onAskCompanionHint(
                    `Give me a gentle methodology hint (without spoiling the final answer) for solving Stage ${activeStage.stageNumber} of "${activeChallenge.title}" (${activeChallenge.category} / ${activeChallenge.mitreOrOwaspRef}).`
                  )
                }
                className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white font-semibold transition-colors"
              >
                <Send className="w-3 h-3" aria-hidden="true" />
                Ask {profile.name} for a Hint
              </button>
            </div>

            {revealedHintLevel >= 1 && (
              <div className="rounded-md bg-[#11161D] border border-[#24303D] p-2.5 text-[11px] text-[#CBD5E1] space-y-1">
                <p>
                  <strong className="text-[#FDE68A]">Hint 1:</strong> {activeChallenge.hint1}
                </p>
                {revealedHintLevel >= 2 && (
                  <p className="font-mono text-[#93C5FD]">
                    <strong className="text-[#FDBA74] font-sans">Hint 2:</strong>{' '}
                    {activeChallenge.hint2}
                  </p>
                )}
              </div>
            )}

            {/* Submission Feedback & Post-Solve Debrief */}
            {submitStatus && submitStatus.challengeId === activeChallenge.id && (
              <div
                role="status"
                data-testid="ctf-submit-feedback"
                className={`rounded-lg p-3 border text-xs space-y-1.5 ${
                  submitStatus.ok
                    ? 'bg-[#081A17] border-[#14B8A6]/45 text-[#E2E8F0]'
                    : 'bg-[#1C120D] border-[#E65C2E]/45 text-[#FDBA74]'
                }`}
              >
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#22C55E]" aria-hidden="true" />
                  {submitStatus.feedback}
                </p>
                {submitStatus.seasonBonusUnlocked && (
                  <p className="font-mono text-[11px] text-[#22C55E]">
                    MONTHLY SEASON SWEEP BONUS UNLOCKED: +{season.completionBonusXp} Bonus XP &amp;
                    +{season.completionBonusEp} Bonus Evolution Points!
                  </p>
                )}
                {submitStatus.challengeCompleted && (
                  <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                    <strong className="text-[#5EEAD4]">Security Debrief:</strong>{' '}
                    {activeChallenge.debrief}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
