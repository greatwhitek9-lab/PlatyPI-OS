import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Globe, Info, ShieldCheck, Users } from 'lucide-react';
import { CompanionId, DefenseChecklistItem, DefenseEvent } from '../data/seedData';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import { computeDefenseReadiness } from '../utils/workbenchLogic';
import { OsintCommandCenterPanel } from './OsintCommandCenterPanel';
import { TrainingArenaPanel } from './TrainingArenaPanel';
import { GatorgotchiDefensePanel } from './GatorgotchiDefensePanel';
import { MissingGotchiModulesPanel } from './MissingGotchiModulesPanel';

interface DefenseLabProps {
  checklist: DefenseChecklistItem[];
  events: DefenseEvent[];
  rewardedKeys: string[];
  onToggleChecklist: (id: string) => void;
  onResolveEvent: (id: string) => void;
  onEarnTrainingXp?: (rewardKey: string, amount: number, reason: string) => void;
  activeCompanion?: CompanionId;
  aiWallet?: PublicAiWalletSnapshot | null;
  onWalletUpdated?: (wallet: PublicAiWalletSnapshot) => void;
  onOpenTokenStore?: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  onDispatchToStudio?: (promptText: string) => void;
}

const CATEGORIES: Array<DefenseChecklistItem['category'] | 'All'> = [
  'All',
  'Wi-Fi',
  'Bluetooth',
  'Privacy',
  'Endpoint',
];

export const DefenseLab: React.FC<DefenseLabProps> = ({
  checklist,
  events,
  rewardedKeys,
  onToggleChecklist,
  onResolveEvent,
  onEarnTrainingXp,
  activeCompanion = 'gatorgotchi',
  aiWallet = null,
  onWalletUpdated,
  onOpenTokenStore,
  onDispatchToStudio,
}) => {
  const [defenseSubTab, setDefenseSubTab] = useState<'osint' | 'gatorgotchi' | 'squad-modules' | 'hardening' | 'training'>('osint');
  const [category, setCategory] = useState<DefenseChecklistItem['category'] | 'All'>('All');

  const readiness = useMemo(
    () => computeDefenseReadiness(checklist, events),
    [checklist, events]
  );

  const visibleChecklist = useMemo(
    () =>
      category === 'All' ? checklist : checklist.filter((item) => item.category === category),
    [checklist, category]
  );

  return (
    <section aria-label="PlatyPi AI OSINT & Defensive Privacy Center" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#222D3A] pb-5">
        <div>
          <p className="text-xs font-mono text-[#E65C2E]">
            Flagship Raspberry Pi 5 OS · Kali · Parrot · Linux · Windows · Apple macOS
          </p>
          <h1 className="text-2xl font-display font-bold text-[#F8FAFC] mt-1">
            AI OSINT Ops, Workstation Hardening &amp; 2-User Training
          </h1>
          <p className="text-sm text-[#9FB0C3] mt-1 max-w-2xl">
            Run passive public-record OSINT lookups, inspect native CLI tools across your Raspberry Pi 5 flagship rig or Kali/Parrot/Linux/Windows/macOS workstation, audit defense controls, or train in 2-User Mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#11161D] border border-[#24303D] p-1 rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setDefenseSubTab('osint')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              defenseSubTab === 'osint'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            AI OSINT Ops
          </button>
          <button
            type="button"
            data-testid="defense-tab-gatorgotchi"
            onClick={() => setDefenseSubTab('gatorgotchi')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              defenseSubTab === 'gatorgotchi'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Gatorgotchi Threat Monitor
          </button>
          <button
            type="button"
            data-testid="defense-tab-squad-modules"
            onClick={() => setDefenseSubTab('squad-modules')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              defenseSubTab === 'squad-modules'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Squad Specialty Modules
          </button>
          <button
            type="button"
            onClick={() => setDefenseSubTab('hardening')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              defenseSubTab === 'hardening'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Workstation Hardening
          </button>
          <button
            type="button"
            onClick={() => setDefenseSubTab('training')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              defenseSubTab === 'training'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            2-User Training Mode
          </button>
        </div>
      </div>

      {defenseSubTab === 'osint' ? (
        <OsintCommandCenterPanel
          activeCompanion={activeCompanion}
          aiWallet={aiWallet}
          onWalletUpdated={onWalletUpdated}
          onOpenTokenStore={onOpenTokenStore}
          onEarnTrainingXp={onEarnTrainingXp}
          onDispatchToStudio={onDispatchToStudio}
        />
      ) : defenseSubTab === 'gatorgotchi' ? (
        <GatorgotchiDefensePanel
          onFindingsDetected={(findings) => {
            if (!onEarnTrainingXp || findings.length === 0) return;
            const first = findings[0];
            onEarnTrainingXp(
              `gator-detect:${first.id}`,
              12,
              `Gatorgotchi flagged defensive indicator: ${first.title} (+12 XP).`
            );
          }}
        />
      ) : defenseSubTab === 'squad-modules' ? (
        <MissingGotchiModulesPanel />
      ) : defenseSubTab === 'training' ? (
        <TrainingArenaPanel onEarnTrainingXp={onEarnTrainingXp} />
      ) : (
        <>
          {/* Readiness KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5">
              <p className="text-xs text-[#8A9DB2]">Hardening Checklist</p>
              <p className="text-2xl font-display font-bold text-[#F8FAFC] mt-1 tabular-nums">
                {readiness.completedCount} / {readiness.totalCount}
              </p>
          <p className="text-xs text-[#14B8A6] mt-1 tabular-nums">
            {readiness.percentComplete}% verified on this workstation
          </p>
        </div>

        <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5">
          <p className="text-xs text-[#8A9DB2]">Open Safety Advisories</p>
          <p className="text-2xl font-display font-bold text-[#F8FAFC] mt-1 tabular-nums">
            {readiness.openAlerts}
          </p>
          <p className="text-xs text-[#9FB0C3] mt-1">
            {events.length === 0
              ? 'No live advisories detected in your selected area yet'
              : readiness.openAlerts === 0
              ? 'All live advisories reviewed'
              : 'Review recommended mitigations below'}
          </p>
        </div>

        <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5">
          <p className="text-xs text-[#8A9DB2]">Resolved Hygiene Checks</p>
          <p className="text-2xl font-display font-bold text-[#F8FAFC] mt-1 tabular-nums">
            {readiness.resolvedAlerts}
          </p>
          <p className="text-xs text-[#9FB0C3] mt-1">
            Each unique verification awards one-time Gatorgotchi XP
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Defensive Advisory Feed */}
        <div className="lg:col-span-6 bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Wireless Hygiene & Tracker Advisories
            </h2>
            <span className="text-xs font-mono text-[#8A9DB2]">Defensive Monitor</span>
          </div>

          <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
            {events.length === 0 ? (
              <div className="py-6 text-center space-y-1.5">
                <p className="text-sm font-medium text-[#F8FAFC]">No live wireless advisories yet</p>
                <p className="text-xs text-[#9FB0C3] max-w-md mx-auto">
                  PlatyPi does not generate simulated alerts. Real advisories appear automatically when live scans detect open/captive hotspots, unknown BLE trackers, or anomalies in your selected area.
                </p>
              </div>
            ) : (
            events.map((evt) => {
              const SeverityIcon =
                evt.severity === 'Alert'
                  ? AlertTriangle
                  : evt.severity === 'Advisory'
                  ? Info
                  : CheckCircle2;
              const severityTextClass =
                evt.severity === 'Alert'
                  ? 'text-[#F87171]'
                  : evt.severity === 'Advisory'
                  ? 'text-[#FBBF24]'
                  : 'text-[#4ADE80]';

              return (
                <div key={evt.id} className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${severityTextClass}`}>
                      <SeverityIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      {evt.severity}
                    </span>
                    <span className="font-mono text-[#8A9DB2] tabular-nums">
                      {evt.channel} · {evt.timestamp}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-[#F8FAFC]">{evt.title}</h3>
                  <p className="text-xs text-[#9FB0C3] leading-relaxed">{evt.explanation}</p>
                  <p className="text-xs text-[#CBD5E1]">
                    <span className="font-semibold text-[#F8FAFC]">Mitigation:</span>{' '}
                    {evt.recommendedAction}
                  </p>

                  <div className="pt-1">
                    {evt.resolved ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4ADE80]">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Reviewed & Mitigated
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onResolveEvent(evt.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors"
                      >
                        Mark Mitigated (+15 XP)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* Right: Interactive Hardening Checklist */}
        <div className="lg:col-span-6 bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Workstation Hardening Checklist
            </h2>

            <div className="flex flex-wrap gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg self-start sm:self-auto">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    category === cat
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#222D3A] border-t border-[#222D3A]">
            {visibleChecklist.map((item) => (
              <div key={item.id} className="py-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => onToggleChecklist(item.id)}
                    className="mt-0.5 rounded border-[#334155] accent-[#14B8A6]"
                  />
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      <span className={item.completed ? 'line-through text-[#64748B]' : ''}>
                        {item.title}
                      </span>
                      <span className="ml-2 text-xs font-mono font-normal text-[#8A9DB2]">
                        · {item.category}
                        {rewardedKeys.includes(`checklist:${item.id}`) ? ' · XP Claimed' : ' · +18 XP'}
                      </span>
                    </div>
                    <p className="text-xs text-[#9FB0C3]">{item.riskSummary}</p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#CBD5E1]">
                      {item.mitigationSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ul>
                  </div>
                </label>
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}
    </section>
  );
};
