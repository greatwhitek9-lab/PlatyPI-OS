import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Download,
  FileText,
  Handshake,
  RotateCcw,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import { CompanionId } from '../data/seedData';
import { downloadTextFile } from '../utils/browserDownload';
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  pickAiTrainingOption,
} from '../utils/rangeTopologyReplay';
import {
  advanceTrainingScenario,
  canStartTrainingSession,
  confirmOperatorOptIn,
  createInitialTrainingState,
  serializeTrainingAuditLog,
  startTrainingSession,
  submitOperatorAnswer,
  TRAINING_SCENARIOS,
  TrainingPlayMode,
  TrainingSessionState,
  triggerImmediateStop,
} from '../utils/trainingArenaLogic';

interface TrainingArenaPanelProps {
  onEarnTrainingXp?: (rewardKey: string, amount: number, reason: string) => void;
}

export const TrainingArenaPanel: React.FC<TrainingArenaPanelProps> = ({
  onEarnTrainingXp,
}) => {
  const [session, setSession] = useState<TrainingSessionState>(() =>
    createInitialTrainingState('cooperative', 2026)
  );
  const [partnerKind, setPartnerKind] = useState<'human' | 'ai'>('human');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('analyst');
  const [exportMessage, setExportMessage] = useState('');

  const startGate = canStartTrainingSession(session);
  const currentScenario = TRAINING_SCENARIOS[session.currentScenarioIndex];

  const handleModeChange = (mode: TrainingPlayMode) => {
    if (session.status === 'active') return;
    setSession((prev) => ({
      ...prev,
      mode,
      logs: [
        {
          id: `log-mode-${Date.now()}`,
          timestampIso: new Date().toISOString(),
          actor: 'SYSTEM',
          level: 'info',
          message: `Switched training format to ${mode === 'cooperative' ? 'Cooperative Blue-Team' : 'Competitive Analyst Duel'}.`,
        },
        ...prev.logs,
      ],
    }));
  };

  const handleUpdateOperator = (
    key: 'operatorA' | 'operatorB',
    patch: Partial<{ callsign: string; companionId: CompanionId; consentChecked: boolean }>
  ) => {
    setSession((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
        // Changing consent checkbox off revokes opt-in
        optedIn: patch.consentChecked === false ? false : prev[key].optedIn,
      },
    }));
  };

  const handleConfirmOptIn = (operatorId: 'operator-a' | 'operator-b') => {
    setSession((prev) => confirmOperatorOptIn(prev, operatorId));
  };

  const handleStartSession = () => {
    setSession((prev) => startTrainingSession(prev));
  };

  const handleSetPartnerKind = (kind: 'human' | 'ai', difficulty: AiDifficulty = aiDifficulty) => {
    setPartnerKind(kind);
    setAiDifficulty(difficulty);
    if (kind === 'ai') {
      const botName = `AI-${AI_DIFFICULTIES[difficulty].label.replace(/\s+/g, '')}`;
      setSession((prev) => {
        const updated: TrainingSessionState = {
          ...prev,
          operatorB: {
            ...prev.operatorB,
            callsign: botName,
            consentChecked: true,
          },
        };
        return confirmOperatorOptIn(updated, 'operator-b');
      });
    } else {
      setSession((prev) => ({
        ...prev,
        operatorB: {
          ...prev.operatorB,
          callsign: prev.operatorB.callsign.startsWith('AI-') ? 'Operator B' : prev.operatorB.callsign,
          consentChecked: false,
          optedIn: false,
        },
      }));
    }
  };

  const handleSelectOption = (operatorId: 'operator-a' | 'operator-b', optionId: string) => {
    setSession((prev) => {
      let next = submitOperatorAnswer(prev, operatorId, optionId);
      if (
        partnerKind === 'ai' &&
        operatorId === 'operator-a' &&
        !next.answeredByB &&
        next.status === 'active'
      ) {
        const scenario = TRAINING_SCENARIOS[next.currentScenarioIndex];
        if (scenario) {
          const aiPick = pickAiTrainingOption(scenario, aiDifficulty);
          if (aiPick) {
            next = submitOperatorAnswer(next, 'operator-b', aiPick);
          }
        }
      }
      return next;
    });
  };

  const handleNextScenario = () => {
    setSession((prev) => {
      const next = advanceTrainingScenario(prev);
      if (next.status === 'completed') {
        onEarnTrainingXp?.(
          `training:complete:${next.sessionCode}`,
          32,
          `Completed defensive wireless training session ${next.sessionCode} (+32 XP).`
        );
      }
      return next;
    });
  };

  const handleImmediateStop = () => {
    setSession((prev) =>
      triggerImmediateStop(prev, `${prev.operatorA.callsign} / Emergency Stop Control`)
    );
  };

  const handleNewSession = () => {
    const fresh = createInitialTrainingState(session.mode, Math.floor(Date.now() % 100000));
    if (partnerKind === 'ai') {
      const botName = `AI-${AI_DIFFICULTIES[aiDifficulty].label.replace(/\s+/g, '')}`;
      setSession(
        confirmOperatorOptIn(
          {
            ...fresh,
            operatorB: {
              ...fresh.operatorB,
              callsign: botName,
              consentChecked: true,
            },
          },
          'operator-b'
        )
      );
    } else {
      setSession(fresh);
    }
    setExportMessage('');
  };

  const handleExportLog = () => {
    const json = serializeTrainingAuditLog(session);
    downloadTextFile(
      json,
      `platypi_training_log_${session.sessionCode}.json`,
      'application/json;charset=utf-8'
    );
    setExportMessage(`Exported session audit log (${session.sessionCode}) to JSON.`);
  };

  return (
    <div data-testid="training-arena-panel" className="space-y-6">
      {/* Top Banner + Always-Available Immediate Stop Control */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Users className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Two-User Wireless Security Training Mode
            </h2>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#0B0F14] border border-[#2D3B4B] text-[#F59E0B]">
              Room {session.sessionCode}
            </span>
          </div>
          <p className="text-xs text-[#9FB0C3] max-w-3xl">
            100% synthetic, strictly defensive training sandbox. Both PlatyPi participants must explicitly opt in before drills unlock. Zero live wireless transmissions or host attacks are ever performed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {session.status === 'active' && (
            <button
              type="button"
              onClick={handleImmediateStop}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold bg-[#DC2626] hover:bg-[#B91C1C] text-white border border-[#FCA5A5]/40"
            >
              <AlertOctagon className="w-4 h-4" aria-hidden="true" />
              STOP SESSION IMMEDIATELY
            </button>
          )}
          <button
            type="button"
            onClick={handleExportLog}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
          >
            <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Export Session Log
          </button>
          <button
            type="button"
            onClick={handleNewSession}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#CBD5E1]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            New Room
          </button>
        </div>
      </div>

      {/* PHASE 1: Explicit Mutual Opt-In Consent Screen */}
      {(session.status === 'consent' || session.status === 'stopped') && (
        <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
          {session.status === 'stopped' && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-[#2A1215] border border-[#DC2626]/60 text-xs text-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span>
                <strong>Session Stopped Immediately.</strong> All active drills were halted and both participants&apos; opt-in consents were cleared. Both users must re-confirm consent to begin a new session.
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222D3A] pb-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                <Handshake className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                Mutual Opt-In Consent Gate (Both Operators Required)
              </h3>
              <p className="text-xs text-[#9FB0C3]">
                Choose Cooperative Blue-Team or Competitive Analyst Duel, then confirm explicit opt-in from both Operator A and Operator B.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start">
              <div className="flex items-center gap-1 bg-[#0B0F14] border border-[#222D3A] p-1 rounded-lg">
                {(
                  [
                    ['human', 'Human Partner'],
                    ['ai', 'AI Opponent / Bot'],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    data-testid={`sandbox-partner-${kind}`}
                    onClick={() => handleSetPartnerKind(kind)}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                      partnerKind === kind
                        ? 'bg-teal-500 text-slate-950'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {kind === 'ai' && <Swords className="w-3.5 h-3.5" aria-hidden="true" />}
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 bg-[#0B0F14] border border-[#222D3A] p-1 rounded-lg">
                {(
                  [
                    ['cooperative', 'Cooperative Blue-Team'],
                    ['competitive', 'Competitive Duel'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleModeChange(m)}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold ${
                      session.mode === m
                        ? 'bg-[#E65C2E] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {partnerKind === 'ai' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#081518] border border-teal-500/35 px-3.5 py-2.5 text-xs">
              <span className="text-teal-100 font-medium">
                AI Partner Active ({AI_DIFFICULTIES[aiDifficulty].label}) — Operator B is opted in and responds automatically after your pick.
              </span>
              <div className="flex items-center gap-1">
                {(['rookie', 'analyst', 'operator'] as AiDifficulty[]).map((diffId) => (
                  <button
                    key={diffId}
                    type="button"
                    data-testid={`sandbox-ai-diff-${diffId}`}
                    onClick={() => handleSetPartnerKind('ai', diffId)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                      aiDifficulty === diffId
                        ? 'bg-teal-500/25 border-teal-400 text-teal-100'
                        : 'bg-[#0B0F14] border-[#24303D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {AI_DIFFICULTIES[diffId].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Two Operator Consent Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(
              [
                ['operatorA', 'operator-a', 'Operator A (Host)'],
                ['operatorB', 'operator-b', 'Operator B (Partner)'],
              ] as const
            ).map(([key, opId, title]) => {
              const op = session[key];
              return (
                <div
                  key={opId}
                  className={`p-5 rounded-xl border space-y-4 ${
                    op.optedIn
                      ? 'bg-[#0B1C1B]/60 border-[#14B8A6]/60'
                      : 'bg-[#0B0F14] border-[#24303D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#F8FAFC]">{title}</h4>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        op.optedIn ? 'text-[#4ADE80]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {op.optedIn ? 'OPTED IN' : 'AWAITING CONSENT'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label htmlFor={`${opId}-callsign`} className="text-[11px] text-[#8A9DB2] block mb-1">
                        Operator Callsign
                      </label>
                      <input
                        id={`${opId}-callsign`}
                        type="text"
                        value={op.callsign}
                        disabled={op.optedIn}
                        onChange={(e) => handleUpdateOperator(key, { callsign: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${opId}-gotchi`} className="text-[11px] text-[#8A9DB2] block mb-1">
                        Companion Gotchi
                      </label>
                      <select
                        id={`${opId}-gotchi`}
                        value={op.companionId}
                        disabled={op.optedIn}
                        onChange={(e) =>
                          handleUpdateOperator(key, {
                            companionId: e.target.value as CompanionId,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg bg-[#11161D] border border-[#2D3B4B] text-[#F8FAFC] disabled:opacity-60"
                      >
                        <option value="gatorgotchi">Gatorgotchi (Defense)</option>
                        <option value="platygotchi">Platygotchi (RF / PCAP)</option>
                        <option value="koalagotchi">Koalagotchi (BLE / GATT)</option>
                        <option value="dingogotchi">Dingogotchi (OSINT / Recon)</option>
                        <option value="echidnagotchi">Echidnagotchi (AppSec / Pentest)</option>
                        <option value="wombatgotchi">Wombatgotchi (Firmware / DFIR)</option>
                        <option value="tassiegotchi">Tassiegotchi (Bug Bounty / CVD)</option>
                        <option value="cassogotchi">CassoGotchi (Network Pentest & Infrastructure)</option>
                        <option value="netgotchi">Netgotchi (Legacy Alias)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={op.consentChecked}
                      onChange={(e) =>
                        handleUpdateOperator(key, { consentChecked: e.target.checked })
                      }
                      className="mt-0.5 accent-[#14B8A6]"
                    />
                    <span>
                      I ({op.callsign || title}) explicitly opt in to this synthetic, defensive-only PlatyPi training session and understand either operator can stop it immediately.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!op.consentChecked || !op.callsign.trim() || op.optedIn}
                    onClick={() => handleConfirmOptIn(opId)}
                    className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                      op.optedIn
                        ? 'bg-[#14B8A6]/20 text-[#5EEAD4] border border-[#14B8A6]/45 cursor-default'
                        : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] disabled:bg-[#1E293B] disabled:text-[#64748B]'
                    }`}
                  >
                    {op.optedIn ? `Consent Confirmed (${op.callsign})` : `Confirm Opt-In for ${title}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#222D3A]">
            <p className="text-xs text-[#9FB0C3]">
              {startGate.allowed
                ? 'Both participants have explicitly opted in. Ready to launch synthetic drills.'
                : startGate.reason}
            </p>
            <button
              type="button"
              disabled={!startGate.allowed}
              onClick={handleStartSession}
              className="px-5 py-2.5 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:bg-[#1E293B] disabled:text-[#64748B] whitespace-nowrap"
            >
              Start Training Session ({TRAINING_SCENARIOS.length} Drills)
            </button>
          </div>
        </div>
      )}

      {/* PHASE 2: Active Synthetic Scenario Drills */}
      {session.status === 'active' && currentScenario && (
        <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5">
          {/* Scoreboard & Scenario Progress */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
              <p className="text-[11px] text-[#8A9DB2]">Active Scenario</p>
              <p className="font-semibold text-[#F8FAFC] mt-0.5">
                {session.currentScenarioIndex + 1} / {TRAINING_SCENARIOS.length} ·{' '}
                {currentScenario.categoryLabel}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[#8A9DB2]">{session.operatorA.callsign}</p>
                <p className="font-mono font-bold text-[#14B8A6] text-sm tabular-nums">
                  {session.operatorA.score} pts ({session.operatorA.correctCount} verified)
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#CBD5E1]">
                {session.answeredByA ? 'LOCKED IN' : 'THINKING'}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[#8A9DB2]">{session.operatorB.callsign}</p>
                <p className="font-mono font-bold text-[#E65C2E] text-sm tabular-nums">
                  {session.operatorB.score} pts ({session.operatorB.correctCount} verified)
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#CBD5E1]">
                {session.answeredByB ? 'LOCKED IN' : 'THINKING'}
              </span>
            </div>
          </div>

          {/* Scenario Briefing & Synthetic Evidence */}
          <div className="space-y-3">
            <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
              {currentScenario.title}
            </h3>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">{currentScenario.briefing}</p>

            <div className="rounded-lg bg-[#090C10] border border-[#222D3A] p-4 space-y-2">
              <p className="text-[11px] font-mono text-[#14B8A6] uppercase tracking-wider">
                {currentScenario.evidenceTitle}
              </p>
              <div className="divide-y divide-[#1A222D]">
                {currentScenario.evidenceRows.map((row) => (
                  <div
                    key={row.label}
                    className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs"
                  >
                    <span className="font-mono font-semibold text-[#F8FAFC] shrink-0">
                      {row.label}
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        row.flag === 'indicator' ? 'text-[#FDBA74]' : 'text-[#9FB0C3]'
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-sm font-semibold text-[#F8FAFC] pt-1">{currentScenario.question}</p>
          </div>

          {/* Dual Operator Response Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(
              [
                ['operator-a', session.operatorA, session.answeredByA],
                ['operator-b', session.operatorB, session.answeredByB],
              ] as const
            ).map(([opId, op, chosenId]) => {
              const chosenOption = currentScenario.options.find((o) => o.id === chosenId);
              return (
                <div
                  key={opId}
                  className="p-4 rounded-xl bg-[#0B0F14] border border-[#24303D] space-y-2.5"
                >
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    {op.callsign}&apos;s Decision ({op.companionId})
                  </p>
                  <div className="space-y-2">
                    {currentScenario.options.map((opt) => {
                      const picked = chosenId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={chosenId !== null}
                          onClick={() => handleSelectOption(opId, opt.id)}
                          className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                            picked
                              ? opt.isCorrect
                                ? 'bg-[#0B221E] border-[#14B8A6] text-[#CCFBF1]'
                                : 'bg-[#2A1512] border-[#E65C2E] text-[#FED7AA]'
                              : 'bg-[#11161D] border-[#222D3A] text-[#CBD5E1] hover:border-[#38BDF8] disabled:opacity-55'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {chosenOption && (
                    <p className="text-[11px] text-[#9FB0C3] pt-1 leading-relaxed">
                      <strong className={chosenOption.isCorrect ? 'text-[#4ADE80]' : 'text-[#F59E0B]'}>
                        {chosenOption.isCorrect ? 'Verified:' : 'Coaching Note:'}
                      </strong>{' '}
                      {chosenOption.rationale}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Advance Control once both operators submit */}
          <div className="flex items-center justify-between pt-2 border-t border-[#222D3A]">
            <span className="text-xs text-[#8A9DB2]">
              {session.answeredByA && session.answeredByB
                ? 'Both operators submitted decisions. Ready for the next scenario.'
                : 'Waiting for both operators to lock in their defensive decision.'}
            </span>
            <button
              type="button"
              disabled={!session.answeredByA || !session.answeredByB}
              onClick={handleNextScenario}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#061217] disabled:bg-[#1E293B] disabled:text-[#64748B]"
            >
              {session.currentScenarioIndex + 1 === TRAINING_SCENARIOS.length
                ? 'Finish & Grade Session'
                : 'Next Training Scenario'}
            </button>
          </div>
        </div>
      )}

      {/* PHASE 3: Completed Session Summary */}
      {session.status === 'completed' && (
        <div className="bg-[#0B1C1B]/65 border border-[#14B8A6]/55 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#5EEAD4]">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
              Defensive Training Session Complete ({session.sessionCode})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
              <p className="text-[#8A9DB2]">{session.operatorA.callsign}</p>
              <p className="font-mono text-xl font-bold text-[#14B8A6] mt-1">
                {session.operatorA.score} pts
              </p>
              <p className="text-[#9FB0C3] mt-0.5">
                {session.operatorA.correctCount} / {TRAINING_SCENARIOS.length} correct
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
              <p className="text-[#8A9DB2]">{session.operatorB.callsign}</p>
              <p className="font-mono text-xl font-bold text-[#E65C2E] mt-1">
                {session.operatorB.score} pts
              </p>
              <p className="text-[#9FB0C3] mt-0.5">
                {session.operatorB.correctCount} / {TRAINING_SCENARIOS.length} correct
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
              <p className="text-[#8A9DB2]">
                {session.mode === 'cooperative' ? 'Combined Blue-Team Score' : 'Duel Outcome'}
              </p>
              <p className="font-mono text-xl font-bold text-[#F8FAFC] mt-1">
                {session.mode === 'cooperative'
                  ? `${session.operatorA.score + session.operatorB.score} pts`
                  : session.operatorA.score === session.operatorB.score
                  ? 'Tie Match'
                  : session.operatorA.score > session.operatorB.score
                  ? `${session.operatorA.callsign} Wins`
                  : `${session.operatorB.callsign} Wins`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Immutable Timestamped Session Audit Log */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
              Session Audit Log ({session.logs.length} events)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8A9DB2]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            Mutual Consent & Stop Events Recorded
          </span>
        </div>

        {exportMessage && (
          <p role="status" className="text-xs text-[#CCFBF1] font-mono">
            {exportMessage}
          </p>
        )}

        <div className="max-h-48 overflow-y-auto divide-y divide-[#1A222D] border border-[#222D3A] rounded-lg bg-[#090C10]">
          {session.logs.map((entry) => (
            <div key={entry.id} className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
              <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                {entry.timestampIso.slice(11, 19)}Z
              </span>
              <span
                className={`font-mono text-[10px] font-bold shrink-0 ${
                  entry.level === 'stop'
                    ? 'text-[#F87171]'
                    : entry.level === 'consent'
                    ? 'text-[#4ADE80]'
                    : entry.level === 'result'
                    ? 'text-[#38BDF8]'
                    : 'text-[#9FB0C3]'
                }`}
              >
                [{entry.actor}]
              </span>
              <span className="text-[#CBD5E1]">{entry.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
