import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Handshake,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  Wrench,
} from 'lucide-react';
import { COMPANION_PROFILES, type CompanionId, type CompanionProfile } from '../data/seedData';
import {
  ALL_COMPANION_IDS,
  GOTCHI_SPECIALTY_DOSSIERS,
  MULTI_TIER_SQUAD_SCENARIOS,
  analyzeProblemAndAssembleSquad,
  evaluatePairSynergyTier,
  getCompanionDisplayName,
  getPairSynergy,
  type GotchiSquadWorkspaceState,
  type SquadAssemblyPlan,
  type SquadMissionReceipt,
  type SquadSizeCap,
} from '../utils/gotchiSquadEngine';
import {
  extractLiveTargetsFromText,
  resolveHexStrikeEndpointUrl,
  type GotchiLiveToolExecutionResult,
} from '../utils/gotchiLiveExecutor';
import { loadStoredOnlineServerOrigin } from '../utils/hybridConnectivityEngine';

interface GotchiSquadOpsPanelProps {
  profile: CompanionProfile;
  activeCompanion: CompanionId;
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

const SQUAD_SIZE_OPTIONS: Array<{ id: SquadSizeCap; label: string }> = [
  { id: 'auto', label: 'Auto (1–6)' },
  { id: 1, label: 'Solo (1)' },
  { id: 2, label: 'Duo (2)' },
  { id: 3, label: 'Trio (3)' },
  { id: 4, label: '4-Squad' },
  { id: 5, label: '5-Squad' },
  { id: 6, label: 'Full Pack (6)' },
];

export const GotchiSquadOpsPanel: React.FC<GotchiSquadOpsPanelProps> = ({
  profile,
  activeCompanion,
  squadState,
  onChangePreferredSquadCap,
  onDeploySquadOperation,
  onAskSquadInChat,
}) => {
  const defaultScenario = useMemo(() => {
    return (
      MULTI_TIER_SQUAD_SCENARIOS.find((s) => s.expectedLeadHint === activeCompanion) ??
      MULTI_TIER_SQUAD_SCENARIOS[0]
    );
  }, [activeCompanion]);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(defaultScenario.id);
  const [missionTitle, setMissionTitle] = useState<string>(defaultScenario.title);
  const [problemDraft, setProblemDraft] = useState<string>(defaultScenario.problemText);
  const [manualMembers, setManualMembers] = useState<CompanionId[] | null>(null);
  const [latestDeployStatus, setLatestDeployStatus] = useState<{
    receipt: SquadMissionReceipt;
    summary: string;
  } | null>(null);
  const [liveTargetOverride, setLiveTargetOverride] = useState<string>('');
  const [runningLiveSquad, setRunningLiveSquad] = useState<boolean>(false);
  const [liveSquadResults, setLiveSquadResults] = useState<GotchiLiveToolExecutionResult[]>([]);

  useEffect(() => {
    setSelectedScenarioId(defaultScenario.id);
    setMissionTitle(defaultScenario.title);
    setProblemDraft(defaultScenario.problemText);
    setManualMembers(null);
    setLatestDeployStatus(null);
    setLiveSquadResults([]);
  }, [activeCompanion, defaultScenario]);

  const activeDossier = GOTCHI_SPECIALTY_DOSSIERS[activeCompanion];

  const plan = useMemo(
    () =>
      analyzeProblemAndAssembleSquad({
        leadCompanionId: activeCompanion,
        problemText: problemDraft,
        squadCap: squadState.preferredSquadCap,
        manualMembers: manualMembers ?? undefined,
        squadState,
      }),
    [activeCompanion, problemDraft, squadState, manualMembers]
  );

  const handleSelectScenario = (scenarioId: string) => {
    const found = MULTI_TIER_SQUAD_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    setSelectedScenarioId(found.id);
    setMissionTitle(found.title);
    setProblemDraft(found.problemText);
    setManualMembers(null);
    setLatestDeployStatus(null);
  };

  const handleToggleTeammate = (targetId: CompanionId) => {
    if (targetId === activeCompanion) return;
    const baseMembers = manualMembers ?? plan.squadMembers;
    const exists = baseMembers.includes(targetId);
    let nextMembers: CompanionId[];
    if (exists) {
      nextMembers = baseMembers.filter((m) => m !== targetId);
    } else {
      nextMembers = [...baseMembers, targetId];
      // If user explicitly adds a teammate past numeric cap, lift cap to auto so recruitment works seamlessly
      if (
        typeof squadState.preferredSquadCap === 'number' &&
        nextMembers.length > squadState.preferredSquadCap
      ) {
        onChangePreferredSquadCap('auto');
      }
    }
    setManualMembers(nextMembers);
  };

  const handleDeploy = async () => {
    const result = onDeploySquadOperation(plan, missionTitle || 'Custom Multi-Tier Squad Op');
    setLatestDeployStatus(result);

    // Execute real live backend checks matched to the squad's tiers and any target in the prompt
    const extracted = extractLiveTargetsFromText(`${liveTargetOverride} ${problemDraft}`);
    const targetUrl = liveTargetOverride.trim().startsWith('http')
      ? liveTargetOverride.trim()
      : extracted.urls[0] || '';
    const targetDomain =
      !targetUrl && liveTargetOverride.trim() && liveTargetOverride.includes('.') && !liveTargetOverride.includes('/')
        ? liveTargetOverride.trim()
        : extracted.domains[0] || '';
    const targetCidr =
      liveTargetOverride.trim().includes('/') && !liveTargetOverride.trim().startsWith('http')
        ? liveTargetOverride.trim()
        : extracted.cidrs[0] || '';

    const checks: Array<{ toolName: string; mcpCommand: string; target: string; kind: GotchiLiveToolExecutionResult['kind'] }> = [];
    if (targetUrl) {
      checks.push({
        toolName: 'Live HTTP Posture Audit',
        mcpCommand: 'http_posture_get',
        target: targetUrl,
        kind: 'http-posture',
      });
    }
    if (targetDomain) {
      checks.push({
        toolName: 'Live DNS / SPF / DMARC Recon',
        mcpCommand: 'dns_resolve',
        target: targetDomain,
        kind: 'dns-rdap',
      });
    }
    if (targetCidr) {
      checks.push({
        toolName: 'Live CIDR Subnet Calculator',
        mcpCommand: 'cidr_audit',
        target: targetCidr,
        kind: 'cidr-topology',
      });
    }
    if (checks.length === 0) {
      const leadTool = plan.tierAssignments[0]?.recommendedTools[0]?.name || 'Host Wireless & Interface Check';
      const needsPacket = /wireshark|tshark|tcpdump|pcap|suricata|zeek/i.test(problemDraft);
      checks.push({
        toolName: leadTool,
        mcpCommand: needsPacket ? 'host_packet_inventory' : 'host_wireless_inventory',
        target: 'local-host',
        kind: needsPacket ? 'host-packet' : 'host-wireless',
      });
    }

    setRunningLiveSquad(true);
    setLiveSquadResults([]);
    const winBase =
      typeof window !== 'undefined'
        ? (window as unknown as { __PLATYPI_ONLINE_BASE_URL__?: string }).__PLATYPI_ONLINE_BASE_URL__
        : '';
    const activeBaseUrl = (winBase || loadStoredOnlineServerOrigin() || '').trim() || null;
    const endpoint = resolveHexStrikeEndpointUrl('/api/gotchi/execute-tool', activeBaseUrl);
    try {
      const collected: GotchiLiveToolExecutionResult[] = [];
      for (const item of checks.slice(0, 3)) {
        try {
          const resp = await fetch(endpoint.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: endpoint.isCrossOrigin ? 'omit' : 'same-origin',
            body: JSON.stringify(item),
          });
          const data = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            offline?: boolean;
            error?: string;
            result?: GotchiLiveToolExecutionResult;
          } | null;
          if (data?.result) {
            collected.push(data.result);
          } else {
            const phoneOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
            const errMsg =
              data?.error ||
              (data?.offline && phoneOnline
                ? `Connected to Wi-Fi/cell, but no PlatyPi host server answered at ${endpoint.url}. Link your PC/Pi 5 or set a Server URL.`
                : `Live runner returned HTTP ${resp.status} without a result (${endpoint.url}).`);
            collected.push({
              ok: false,
              mode: 'error',
              kind: item.kind,
              toolName: item.toolName,
              mcpCommand: item.mcpCommand,
              target: item.target,
              exitCode: resp.status || 1,
              latencyMs: 0,
              executedAt: new Date().toISOString(),
              stdout: errMsg,
              summary: errMsg.slice(0, 140),
            });
          }
        } catch {
          collected.push({
            ok: false,
            mode: 'error',
            kind: item.kind,
            toolName: item.toolName,
            mcpCommand: item.mcpCommand,
            target: item.target,
            exitCode: 1,
            latencyMs: 0,
            executedAt: new Date().toISOString(),
            stdout: `Could not reach live backend ${endpoint.url}.`,
            summary: 'Live backend unreachable.',
          });
        }
      }
      setLiveSquadResults(collected);
    } finally {
      setRunningLiveSquad(false);
    }
  };

  const handleBriefLiveChat = () => {
    const squadNames = plan.squadMembers.map((id) => getCompanionDisplayName(id)).join(', ');
    const prompt = `Multi-tiered authorized security squad briefing (${plan.squadMembers.length}-Gotchi squad: ${squadNames}). Problem: ${problemDraft.trim()} Please have ${profile.name} lead their specialty tier and clearly coordinate handoffs with the recruited Gotchis and their real-world security tools.`;
    onAskSquadInChat(prompt, plan);
  };

  const siblingSynergies = useMemo(() => {
    return ALL_COMPANION_IDS.filter((id) => id !== activeCompanion)
      .map((otherId) => {
        const pair = getPairSynergy(squadState, activeCompanion, otherId);
        const score = pair?.score ?? 15;
        const tier = evaluatePairSynergyTier(score);
        const otherProfile = COMPANION_PROFILES.find((p) => p.id === otherId);
        const otherDossier = GOTCHI_SPECIALTY_DOSSIERS[otherId];
        return {
          companionId: otherId,
          name: otherProfile?.name ?? otherId,
          shortTag: otherDossier.shortTag,
          topTools: otherDossier.realWorldTools.slice(0, 2).map((t) => t.name),
          score,
          tier,
          sharedOps: pair?.sharedOps ?? 0,
          sharedNote: pair?.sharedNote ?? 'Ready for their first joint mission.',
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [activeCompanion, squadState]);

  return (
    <div data-testid="gotchi-squad-ops-panel" className="min-w-0 space-y-5 pt-2 border-t border-[#222D3A]">
      {/* 1. Active Gotchi Real-World Security Toolset & Self-Aware Blind Spots */}
      <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#5EEAD4] font-semibold">
                <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {profile.name} Real-World Cyber Toolset
              </span>
              <span className="text-[#475569]">·</span>
              <span className="text-[#FDBA74]">{activeDossier.specialtyTitle}</span>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">{activeDossier.domainFocus}</p>
          </div>
        </div>

        <div
          data-testid="active-gotchi-tools-grid"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          {activeDossier.realWorldTools.map((tool) => (
            <div
              key={tool.name}
              className="rounded-md bg-[#11161D] border border-[#1E2936] p-3 space-y-1"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-[#F8FAFC]">{tool.name}</span>
                <span className="text-[10px] font-mono text-[#5EEAD4]">{tool.category}</span>
              </div>
              <p className="text-[11px] text-[#CBD5E1] leading-snug">{tool.authorizedUse}</p>
              <p className="text-[10px] font-mono text-[#8A9DB2] leading-snug">
                Defense: {tool.detectionOrHardeningNote}
              </p>
            </div>
          ))}
        </div>

        {/* Explicit Blind-Spot Self-Awareness */}
        <div className="pt-2 border-t border-[#1D2733] space-y-1.5">
          <p className="text-[11px] font-semibold text-[#CBD5E1]">
            Self-Aware Blind Spots — Who {profile.name} Seeks Out for Help
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeDossier.blindSpots.map((spot) => {
              const targetName = getCompanionDisplayName(spot.referredCompanion);
              return (
                <div
                  key={spot.area}
                  className="text-[11px] text-[#9FB0C3] leading-snug bg-[#11161D] border border-[#1E2936] rounded-md px-3 py-2"
                >
                  <span className="text-[#FDE68A] font-medium">{spot.area}</span>
                  <span className="text-[#475569]"> → </span>
                  <span className="text-[#5EEAD4] font-semibold">Recruits {targetName}</span>
                  <p className="text-[10px] text-[#8A9DB2] mt-0.5">{spot.reason}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Multi-Tiered Security Problem Solver & Dynamic Squad Builder (1 to 6 Gotchis) */}
      <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-display font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              Multi-Tiered Squad Problem Solver
            </h3>
            <p className="text-xs text-[#9FB0C3]">
              Give {profile.name} a multi-layered security or authorized pentesting task — they
              automatically detect gaps outside their specialty and recruit the right Gotchis (solo
              or in squads of 2, 3, 4, 5, or all 6).
            </p>
          </div>
        </div>

        {/* Squad Size Selector */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#CBD5E1]">Squad Formation Size</span>
            <span className="font-mono text-[#8A9DB2] tabular-nums">
              Active Squad: {plan.squadMembers.length} / {ALL_COMPANION_IDS.length} Gotchis
              {plan.squadMembers.length > 1
                ? ` · Avg Chemistry ${plan.averagePairSynergy}% (+${plan.synergyBonusPercent}% Bonus)`
                : ' · Solo Mission'}
            </span>
          </div>
          <div
            role="group"
            aria-label="Select Gotchi squad size"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#11161D] border border-[#222D3A] rounded-lg"
          >
            {SQUAD_SIZE_OPTIONS.map((opt) => {
              const selected = squadState.preferredSquadCap === opt.id && manualMembers === null;
              return (
                <button
                  key={String(opt.id)}
                  type="button"
                  data-testid={`squad-cap-${String(opt.id)}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setManualMembers(null);
                    onChangePreferredSquadCap(opt.id);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#1D2836] text-[#F8FAFC]'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scenario Picker + Custom Multi-Tier Problem Input */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="min-w-0 md:col-span-5 space-y-1.5">
            <span className="block text-[11px] font-semibold text-[#CBD5E1]">
              Multi-Tiered Pentest &amp; Defense Scenarios
            </span>
            <div className="space-y-1.5">
              {MULTI_TIER_SQUAD_SCENARIOS.map((sc) => {
                const active = selectedScenarioId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    data-testid={`squad-scenario-${sc.id}`}
                    onClick={() => handleSelectScenario(sc.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors space-y-0.5 ${
                      active
                        ? 'bg-[#17212E] border-[#5EEAD4]/60 text-[#F8FAFC]'
                        : 'bg-[#11161D] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-[#5EEAD4] truncate">{sc.recommendedSizeLabel}</span>
                      <span className="text-[#8A9DB2] shrink-0 whitespace-nowrap">
                        {sc.difficulty}
                      </span>
                    </div>
                    <div className="text-xs font-semibold leading-snug">{sc.title}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 md:col-span-7 space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="squad-problem-input"
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#CBD5E1]"
              >
                <span>Describe Your Multi-Tiered Security Problem</span>
                <span className="font-mono text-[10px] text-[#8A9DB2]">
                  Live Specialist &amp; Tool Detection
                </span>
              </label>
              <textarea
                id="squad-problem-input"
                data-testid="squad-problem-input"
                rows={4}
                value={problemDraft}
                onChange={(e) => {
                  setProblemDraft(e.target.value);
                  setSelectedScenarioId('custom');
                  setMissionTitle('Custom Multi-Tier Security Assessment');
                  setManualMembers(null);
                }}
                placeholder="Describe any multi-layered pentesting or defense scenario (e.g., BLE IoT sensor, Ettercap ARP alert, Burp Suite API auth, John the Ripper hash policy audit, Binwalk firmware image)..."
                className="w-full px-3 py-2 rounded-lg bg-[#05080C] border border-[#2C3A4B] text-xs text-[#F8FAFC] placeholder:text-[#64748B] leading-relaxed focus:outline-none focus:border-[#5EEAD4]"
              />
              <div className="pt-1">
                <label
                  htmlFor="squad-live-target"
                  className="block text-[11px] font-semibold text-[#CBD5E1] mb-1"
                >
                  Optional Live Target (Public URL, Domain, or IPv4 CIDR)
                </label>
                <input
                  id="squad-live-target"
                  type="text"
                  value={liveTargetOverride}
                  onChange={(e) => setLiveTargetOverride(e.target.value)}
                  placeholder="https://example.com, example.com, or 192.168.10.0/24"
                  className="w-full px-3 py-2 rounded-lg bg-[#05080C] border border-[#2C3A4B] text-xs font-mono text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#5EEAD4]"
                />
              </div>
            </div>

            {/* Lead Gotchi Auto-Recruitment Callout */}
            <div
              data-testid="squad-lead-callout"
              className="rounded-lg bg-[#11161D] border border-[#2C3A4B] p-3 text-xs text-[#E2E8F0] leading-relaxed"
            >
              {plan.leadCallout}
            </div>

            {/* Interactive 7-Gotchi Squad Roster Toggle */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#CBD5E1]">
                  Squad Roster (Click any Gotchi to add/remove)
                </span>
                {manualMembers !== null && (
                  <button
                    type="button"
                    onClick={() => setManualMembers(null)}
                    className="text-[11px] font-mono text-[#5EEAD4] hover:text-white"
                  >
                    Reset to Auto-Recruit
                  </button>
                )}
              </div>
              <div
                data-testid="squad-roster-selector"
                className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"
              >
                {ALL_COMPANION_IDS.map((id) => {
                  const isLead = id === activeCompanion;
                  const inSquad = plan.squadMembers.includes(id);
                  const d = GOTCHI_SPECIALTY_DOSSIERS[id];
                  const pair = getPairSynergy(squadState, activeCompanion, id);
                  const name = getCompanionDisplayName(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`squad-member-toggle-${id}`}
                      aria-pressed={inSquad}
                      disabled={isLead}
                      onClick={() => handleToggleTeammate(id)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                        isLead
                          ? 'bg-[#172531] border-[#5EEAD4]/70 text-[#F8FAFC] cursor-default'
                          : inSquad
                          ? 'bg-[#17212E] border-[#F59E0B]/60 text-[#F8FAFC]'
                          : 'bg-[#11161D] border-[#222D3A] text-[#8A9DB2] hover:border-[#3A4A5E] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                        <span className="truncate">{name}</span>
                        <span className="font-mono text-[10px] shrink-0 text-[#5EEAD4] tabular-nums">
                          {isLead ? 'Lead' : `${pair?.score ?? 15}%`}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[#9FB0C3] truncate">
                        {d.shortTag}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Uncovered Specialist Gap Alert (when user capped squad to Solo/Duo on a 3+ tier problem) */}
            {plan.uncoveredGaps.length > 0 && (
              <div
                data-testid="squad-uncovered-gaps"
                className="rounded-lg bg-[#1C140C] border border-[#F59E0B]/45 p-3 space-y-2"
              >
                <div className="flex items-start gap-2 text-xs text-[#FDE68A]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" aria-hidden="true" />
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">
                      Uncovered Specialist Tiers Detected Outside Current {plan.squadMembers.length}-Gotchi Cap
                    </p>
                    <p className="text-[11px] text-[#CBD5E1]">
                      This problem touches areas where {profile.name} recommends recruiting backup:
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {plan.uncoveredGaps.map((gap) => (
                    <button
                      key={gap.companionId}
                      type="button"
                      data-testid={`recruit-gap-${gap.companionId}`}
                      onClick={() => handleToggleTeammate(gap.companionId)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#2A1E10] hover:bg-[#3A2916] border border-[#F59E0B]/50 text-[#FDE68A] transition-colors"
                    >
                      + Recruit {gap.companionName} ({gap.topTools[0]})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Multi-Tiered Execution & Handoff Blueprint */}
        <div className="space-y-2 pt-2 border-t border-[#1D2733]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#F8FAFC]">
              Multi-Tiered Execution &amp; Handoff Blueprint
            </span>
            <span className="font-mono text-[#FDE68A] tabular-nums">
              Squad Reward: +{plan.estimatedXpPerMember} XP · +{plan.estimatedEpPerMember} EP each
            </span>
          </div>

          <div data-testid="squad-handoff-blueprint" className="space-y-2">
            {plan.tierAssignments.map((tier) => (
              <div
                key={tier.companionId}
                className="rounded-lg bg-[#11161D] border border-[#222D3A] p-3 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[#5EEAD4] font-semibold">
                      Tier {tier.tierNumber} · {tier.companionName}
                    </span>
                    <span className="text-[#475569]">·</span>
                    <span className="text-[#CBD5E1]">{tier.roleTitle}</span>
                  </div>
                  <span className="text-[#FDBA74] tabular-nums whitespace-nowrap">
                    {tier.isLead
                      ? 'Squad Lead'
                      : `Chemistry w/ ${profile.name}: ${tier.synergyWithLead}%`}
                  </span>
                </div>

                <p className="text-xs text-[#CBD5E1] leading-relaxed">{tier.actionPlan}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#8A9DB2] pt-1 border-t border-[#1C2530]">
                  <span>
                    Tools: {tier.recommendedTools.map((t) => t.name).join(' · ')}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#5EEAD4]">
                    <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {tier.handoffNote}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            data-testid="deploy-squad-op-btn"
            disabled={runningLiveSquad}
            onClick={handleDeploy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] text-[#041412] hover:brightness-110 disabled:opacity-60 transition-all whitespace-nowrap"
          >
            {runningLiveSquad ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            {runningLiveSquad ? 'Running Live Squad Checks...' : 'Deploy Squad & Run Live Checks'}
          </button>

          <button
            type="button"
            data-testid="brief-live-squad-chat-btn"
            onClick={handleBriefLiveChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17212E] hover:bg-[#213042] border border-[#2E4054] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
            Brief Live AI Squad Chat
          </button>
        </div>

        {/* Latest Squad Mission Receipt */}
        {latestDeployStatus && (
          <div
            role="status"
            data-testid="squad-deploy-receipt"
            className="rounded-lg bg-[#081A17] border border-[#14B8A6]/45 p-3.5 text-xs text-[#E2E8F0] space-y-2.5"
          >
            <p className="font-semibold inline-flex items-center gap-1.5 text-[#5EEAD4]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {latestDeployStatus.summary}
            </p>
            <p className="font-mono text-[11px] text-[#A7F3D0] tabular-nums">
              Squad ({latestDeployStatus.receipt.squadMembers.map(getCompanionDisplayName).join(' + ')})
              {' · '}+{latestDeployStatus.receipt.xpPerMember} XP · +
              {latestDeployStatus.receipt.epPerMember} EP · +
              {latestDeployStatus.receipt.bondPerMember} Bond each
              {latestDeployStatus.receipt.synergyDeltaPerPair > 0
                ? ` · +${latestDeployStatus.receipt.synergyDeltaPerPair}% Pairwise Synergy across ${latestDeployStatus.receipt.pairKeysUpdated.length} links`
                : ''}
            </p>

            {liveSquadResults.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#14B8A6]/30">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#5EEAD4]">
                  <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Live Squad Check Outcomes ({liveSquadResults.length})
                </div>
                {liveSquadResults.map((res, idx) => (
                  <div
                    key={`${res.kind}-${res.target}-${idx}`}
                    className="rounded-md bg-[#05080C] border border-[#1E293B] p-2.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-[#F8FAFC] font-semibold">
                        {res.toolName} · {res.target}
                      </span>
                      <span className="text-[#94A3B8] tabular-nums">
                        {res.mode.toUpperCase()} · {res.latencyMs}ms
                      </span>
                    </div>
                    <pre className="text-[11px] font-mono text-[#5EEAD4] whitespace-pre-wrap overflow-x-auto leading-relaxed">
                      {res.stdout}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Inter-Gotchi Chemistry & Growing Relationships Matrix */}
      <div className="bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
              <Handshake className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
              {profile.name}’s Relationships With the Other 5 Gotchis
            </h3>
            <p className="text-[11px] text-[#8A9DB2]">
              Every multi-Gotchi op or live squad consultation grows their mutual trust, handoff
              memory, and XP/EP synergy multiplier.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
            {squadState.squadMissionHistory.length} Squad Ops Logged
          </span>
        </div>

        <div
          data-testid="inter-gotchi-synergy-matrix"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          {siblingSynergies.map((rel) => (
            <div
              key={rel.companionId}
              data-testid={`pair-synergy-card-${rel.companionId}`}
              className="rounded-md bg-[#11161D] border border-[#1E2936] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F8FAFC] truncate">
                  {profile.name} ↔ {rel.name}
                </span>
                <span
                  data-testid={`pair-synergy-score-${rel.companionId}`}
                  className="font-mono text-[11px] text-[#5EEAD4] tabular-nums shrink-0 whitespace-nowrap"
                >
                  {rel.score}% · T{rel.tier.tier}
                </span>
              </div>

              <div className="h-1.5 bg-[#1A2330] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#14B8A6] transition-all duration-300"
                  style={{ width: `${rel.score}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-[#9FB0C3] tabular-nums">
                <span>
                  {rel.tier.title} ({rel.sharedOps} shared ops)
                </span>
                <span className="text-[#FDE68A]">
                  {rel.tier.bonusPercent > 0 ? `+${rel.tier.bonusPercent}% Squad Bonus` : rel.shortTag}
                </span>
              </div>

              <p className="text-[11px] text-[#8A9DB2] leading-snug">{rel.sharedNote}</p>
            </div>
          ))}
        </div>

        {/* Recent Joint Mission Log */}
        {squadState.squadMissionHistory.length > 0 && (
          <div className="pt-2 border-t border-[#1D2733] space-y-1.5">
            <p className="text-[11px] font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              Recent Joint Squad Operations
            </p>
            <ul
              data-testid="squad-mission-history-list"
              className="divide-y divide-[#1C2530] rounded-md bg-[#11161D] border border-[#1E2936]"
            >
              {squadState.squadMissionHistory.slice(0, 4).map((m) => (
                <li
                  key={m.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[#F8FAFC]">{m.title}</span>
                    <span className="text-[#475569]"> · </span>
                    <span className="font-mono text-[#5EEAD4]">
                      {m.squadMembers.map(getCompanionDisplayName).join(' + ')}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#FDE68A] tabular-nums whitespace-nowrap">
                    +{m.xpPerMember} XP · +{m.epPerMember} EP
                    {m.synergyDeltaPerPair > 0 ? ` · +${m.synergyDeltaPerPair}% Synergy` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
