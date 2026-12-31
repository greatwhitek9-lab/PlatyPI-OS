import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import {
  buildNetHunterAutonomousPlan,
  buildNetHunterSetupScript,
  buildNetHunterToolMatrix,
  isNetHunterPresent,
  NETHUNTER_MISSION_META,
  type NetHunterMissionId,
  type NetHunterStatus,
  type NetHunterToolCategory,
  type NetHunterToolStatusItem,
} from '../utils/nethunterEngine';
import { downloadTextFile } from '../utils/browserDownload';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';

interface NetHunterAutonomousPanelProps {
  status: NetHunterStatus | null;
  loading: boolean;
  onRefresh: () => void;
  externalSearchQuery?: string;
  onLaunchCliCommand?: (command: string, label?: string) => void;
  onEarnAutonomousReward?: (summary: string) => void;
}

const CATEGORY_TABS: Array<{ id: NetHunterToolCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'recon', label: 'Recon' },
  { id: 'wifi-rf', label: 'Wi-Fi / RF' },
  { id: 'ble', label: 'BLE' },
  { id: 'defense-pcap', label: 'Defense / PCAP' },
  { id: 'web-osint', label: 'Web / OSINT' },
  { id: 'hardware', label: 'Hardware' },
];

const MISSION_ORDER: NetHunterMissionId[] = [
  'full-defensive',
  'wireless-survey',
  'ble-audit',
  'network-health',
  'toolchain-check',
];

function formatModeBadge(mode: NetHunterStatus['mode'] | undefined, present: boolean): {
  label: string;
  cls: string;
} {
  if (!present || mode === 'offline') {
    return {
      label: 'NetHunter Not Detected · Tools Locked',
      cls: 'border-amber-500/45 bg-amber-500/10 text-amber-200',
    };
  }
  if (mode === 'adb-nethunter-root') {
    return {
      label: 'ADB Root Chroot Ready',
      cls: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
    };
  }
  if (mode === 'adb-nethunter-rootless') {
    return {
      label: 'ADB Rootless Linked',
      cls: 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200',
    };
  }
  return {
    label: 'On-Device NetHunter Active',
    cls: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
  };
}

export const NetHunterAutonomousPanel: React.FC<NetHunterAutonomousPanelProps> = ({
  status,
  loading,
  onRefresh,
  externalSearchQuery = '',
  onLaunchCliCommand,
  onEarnAutonomousReward,
}) => {
  const [runningAuto, setRunningAuto] = useState(false);
  const [runningToolId, setRunningToolId] = useState<string | null>(null);
  const [missionId, setMissionId] = useState<NetHunterMissionId>('full-defensive');
  const [dryRun, setDryRun] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<NetHunterToolCategory | 'all'>('all');
  const [localQuery, setLocalQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastRunSummary, setLastRunSummary] = useState('');

  const netHunterPresent = isNetHunterPresent(status);
  const toolMatrix = useMemo(() => buildNetHunterToolMatrix(status), [status]);
  const missionPlan = useMemo(
    () => buildNetHunterAutonomousPlan(status, missionId),
    [status, missionId]
  );

  const effectiveQuery = (localQuery || externalSearchQuery).trim().toLowerCase();

  const visibleTools = useMemo(() => {
    return toolMatrix.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!effectiveQuery) return true;
      return (
        t.name.toLowerCase().includes(effectiveQuery) ||
        t.binary.toLowerCase().includes(effectiveQuery) ||
        t.description.toLowerCase().includes(effectiveQuery) ||
        t.gotchiName.toLowerCase().includes(effectiveQuery) ||
        t.category.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [toolMatrix, categoryFilter, effectiveQuery]);

  const readyCount = useMemo(
    () => toolMatrix.filter((t) => t.usable).length,
    [toolMatrix]
  );
  const canRunMission = netHunterPresent && missionPlan.runnableCount > 0 && !runningAuto;
  const modeBadge = formatModeBadge(status?.mode, netHunterPresent);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRunSingleTool = async (tool: NetHunterToolStatusItem) => {
    if (!tool.usable || !netHunterPresent) return;
    setRunningToolId(tool.id);
    setLastRunSummary('');
    const runId = startGotchiRun({
      title: `NetHunter Tool: ${tool.name}`,
      mode: 'assisted',
      gotchiName: tool.gotchiName,
      toolName: tool.name,
      command: tool.wrappedCommand,
      plainEnglishStep: formatPlainEnglishStep(
        tool.gotchiName,
        tool.name,
        `running verified NetHunter check (${tool.safeCommand})`
      ),
      input: {
        toolId: tool.id,
        binary: tool.binary,
        mode: status?.mode ?? 'offline',
      },
      progressTotal: 1,
      autoOpen: true,
    });

    try {
      const res = await fetch('/api/live/nethunter/autonomous-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId: 'toolchain-check', toolId: tool.id, dryRun: false }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        note?: string;
        executed?: Array<{
          ok: boolean;
          exitCode: number;
          stdout: string;
          stderr: string;
          durationMs: number;
          command: string;
        }>;
      };
      const item = data.executed?.[0];
      if (item) {
        logGotchiEvent(runId, {
          kind: 'output',
          gotchiName: tool.gotchiName,
          toolName: tool.name,
          command: item.command,
          summary: `${tool.gotchiName} finished ${tool.name} in ${item.durationMs}ms (exit ${item.exitCode}).`,
          payload: (item.stdout || item.stderr || `(exit ${item.exitCode})`).trim(),
          status: item.ok ? 'running' : 'warning',
          progressDone: 1,
        });
      }
      const msg = data.note || `${tool.name} check completed.`;
      setLastRunSummary(msg);
      finishGotchiRun(runId, {
        status: data.ok && item?.ok ? 'completed' : 'warning',
        summary: msg,
      });
    } catch {
      const msg = 'Could not reach /api/live/nethunter/autonomous-run on host backend.';
      setLastRunSummary(msg);
      finishGotchiRun(runId, { status: 'error', summary: msg });
    } finally {
      setRunningToolId(null);
    }
  };

  const handleRunAutonomousSquad = async () => {
    if (!netHunterPresent || missionPlan.runnableCount === 0) return;
    setRunningAuto(true);
    setLastRunSummary('');
    const meta = NETHUNTER_MISSION_META[missionId];
    const runId = startGotchiRun({
      title: `NetHunter Autonomous: ${meta.label}`,
      mode: 'full-auto',
      gotchiName: 'Gotchi Autonomous Squad',
      toolName: 'NetHunter Chroot',
      tools: missionPlan.steps.map((s) => s.toolName),
      command: `POST /api/live/nethunter/autonomous-run (${missionId}${dryRun ? ', dry-run' : ''})`,
      plainEnglishStep: formatPlainEnglishStep(
        'Gotchi Autonomous Squad',
        'NetHunter Bridge',
        dryRun
          ? `previewing ${missionPlan.runnableCount} safe command(s)`
          : `running ${meta.label.toLowerCase()} across all available NetHunter tools`
      ),
      input: {
        missionId,
        dryRun,
        mode: status?.mode ?? 'offline',
        plannedTools: missionPlan.steps.map((s) => s.binary),
      },
      progressTotal: Math.max(1, missionPlan.steps.length),
      autoOpen: true,
    });

    try {
      const res = await fetch('/api/live/nethunter/autonomous-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId, dryRun }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        dryRun?: boolean;
        note?: string;
        executed?: Array<{
          toolId: string;
          binary: string;
          toolName: string;
          gotchiName: string;
          command: string;
          ok: boolean;
          exitCode: number;
          stdout: string;
          stderr: string;
          durationMs: number;
        }>;
        plannedSteps?: Array<{
          gotchiName: string;
          toolName: string;
          wrappedCommand: string;
          plainEnglishAction: string;
        }>;
      };

      if (data.dryRun && Array.isArray(data.plannedSteps)) {
        data.plannedSteps.forEach((step, idx) => {
          logGotchiEvent(runId, {
            kind: 'command',
            gotchiName: step.gotchiName,
            toolName: step.toolName,
            command: step.wrappedCommand,
            summary: step.plainEnglishAction,
            progressDone: idx + 1,
          });
        });
      } else if (Array.isArray(data.executed)) {
        data.executed.forEach((item, idx) => {
          logGotchiEvent(runId, {
            kind: 'output',
            gotchiName: item.gotchiName,
            toolName: item.toolName,
            command: item.command,
            summary: `${item.gotchiName} finished ${item.toolName} in ${item.durationMs}ms (exit ${item.exitCode}).`,
            payload: (item.stdout || item.stderr || `(exit ${item.exitCode})`).trim(),
            status: item.ok ? 'running' : 'warning',
            progressDone: idx + 1,
          });
        });
      }

      const summaryNote = data.note || 'NetHunter autonomous mission finished cleanly.';
      setLastRunSummary(summaryNote);
      finishGotchiRun(runId, {
        status: data.ok
          ? (data.executed?.length ?? data.plannedSteps?.length ?? 0) > 0
            ? 'completed'
            : 'warning'
          : 'error',
        summary: summaryNote,
        output: {
          ran: data.executed?.length ?? 0,
          previewed: data.plannedSteps?.length ?? 0,
        },
      });
      if (data.ok && !dryRun && (data.executed?.length ?? 0) > 0) {
        onEarnAutonomousReward?.(
          `Gotchis autonomously executed ${data.executed!.length} NetHunter defensive check(s).`
        );
      }
    } catch {
      const msg = 'Could not reach /api/live/nethunter/autonomous-run on host backend.';
      setLastRunSummary(msg);
      finishGotchiRun(runId, { status: 'error', summary: msg });
    } finally {
      setRunningAuto(false);
    }
  };

  return (
    <section
      aria-label="Android Kali NetHunter Tools & Autonomous Bridge"
      data-testid="nethunter-autonomous-panel"
      className="rounded-xl border border-[#233242] bg-[#0D131C] overflow-hidden"
    >
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#1E2B38] bg-gradient-to-r from-[#0C1D20] via-[#0F1722] to-[#121622] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-[#5EEAD4] font-semibold">
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              Android Kali NetHunter Tools
            </span>
            <span
              data-testid="nethunter-mode-badge"
              className={`px-2 py-0.5 rounded border text-[11px] inline-flex items-center gap-1 ${modeBadge.cls}`}
            >
              {!netHunterPresent && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              {modeBadge.label}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
            NetHunter Tool Suite &amp; Autonomous Gotchi Mode
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-2xl">
            Every NetHunter tool below is strictly locked until Kali NetHunter is detected (rooted chroot, Rootless KeX, or local Kali/NH) and that specific tool binary is verified installed inside it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="nethunter-refresh-btn"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4]" />
            )}
            Probe NetHunter
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                buildNetHunterSetupScript('root-full'),
                'platypi_nethunter_root_setup.sh',
                'text/x-shellscript;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#2C3A4B] bg-[#0B1017] hover:bg-[#161E28] text-[#CBD5E1]"
          >
            <Download className="w-3.5 h-3.5 text-[#FDBA74]" />
            Root Script
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                buildNetHunterSetupScript('rootless-kex'),
                'platypi_nethunter_rootless_setup.sh',
                'text/x-shellscript;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#2C3A4B] bg-[#0B1017] hover:bg-[#161E28] text-[#CBD5E1]"
          >
            <Download className="w-3.5 h-3.5 text-[#7DD3FC]" />
            Rootless Script
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Status Summary Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-lg border border-[#202C3A] bg-[#090E14] p-3">
            <div className="text-[11px] font-mono text-[#7C91A7]">Chroot / Kernel</div>
            <div className="font-mono font-semibold text-[#F8FAFC] mt-1 truncate">
              {status?.chroot?.chrootPath ||
                (status?.mode === 'local-nethunter' ? 'Local Kali/NH' : 'Not detected')}
            </div>
            <div className="text-[10px] font-mono text-[#64748B] truncate mt-0.5">
              {status?.chroot?.kernelRelease
                ? `${status.chroot.kernelRelease} (${status.chroot.arch ?? '?'})`
                : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-[#202C3A] bg-[#090E14] p-3">
            <div className="text-[11px] font-mono text-[#7C91A7]">Unlocked Tools</div>
            <div
              data-testid="nethunter-unlocked-count"
              className={`font-mono font-bold text-base mt-0.5 tabular-nums ${
                readyCount > 0 ? 'text-[#5EEAD4]' : 'text-amber-300'
              }`}
            >
              {status ? `${readyCount} / ${toolMatrix.length}` : '—'}
            </div>
            <div className="text-[10px] text-[#64748B]">
              {netHunterPresent ? 'Verified inside NetHunter' : 'Locked until NetHunter detected'}
            </div>
          </div>
          <div className="rounded-lg border border-[#202C3A] bg-[#090E14] p-3">
            <div className="text-[11px] font-mono text-[#7C91A7]">NetHunter Apps</div>
            <div className="font-mono font-semibold text-[#F8FAFC] mt-1 truncate">
              {status?.packages?.nethunterApp
                ? `NH${status.packages.nethunterVersion ? ` v${status.packages.nethunterVersion}` : ''} · ${status.packages.installedPackages?.length ?? 0} pkg`
                : '0 detected'}
            </div>
            <div className="text-[10px] font-mono text-[#64748B] truncate mt-0.5">
              HID: {status?.chroot?.hidGadgets?.length ? status.chroot.hidGadgets.join(', ') : 'none'}
            </div>
          </div>
          <div className="rounded-lg border border-[#202C3A] bg-[#090E14] p-3">
            <div className="text-[11px] font-mono text-[#7C91A7]">Autonomy State</div>
            <div
              className={`font-semibold mt-1 inline-flex items-center gap-1 ${
                status?.gotchiAutoReady ? 'text-[#86EFAC]' : 'text-[#FCD34D]'
              }`}
            >
              {status?.gotchiAutoReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Autonomous Ready
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  {netHunterPresent ? 'No Tools Installed' : 'Locked (No NetHunter)'}
                </>
              )}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">
              {status?.externalAdapterCount ?? 0} external USB adapter(s)
            </div>
          </div>
        </div>

        {status?.note && (
          <p className="text-xs text-[#CBD5E1] bg-[#0A1018] border border-[#222D3A] rounded-lg px-3.5 py-2">
            {status.note}
          </p>
        )}

        {/* Autonomous Gotchi Mission Launcher */}
        <div className="rounded-lg border border-[#1E3A3F] bg-[#0A1519] p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EEAD4]">
                <Bot className="w-4 h-4" aria-hidden="true" />
                Gotchi Autonomous Mission Runner
              </div>
              <p className="text-[11px] text-[#9FB0C3]">
                Runs only verified read-only defensive NetHunter tools that are present inside your linked NetHunter environment.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dryRun}
                  disabled={!netHunterPresent}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="accent-[#14B8A6] disabled:opacity-40"
                />
                Dry-run preview
              </label>
              <button
                type="button"
                data-testid="nethunter-run-auto-btn"
                disabled={!canRunMission}
                title={
                  !netHunterPresent
                    ? 'Connect or install Kali NetHunter to unlock autonomous execution'
                    : missionPlan.runnableCount === 0
                      ? 'No required tools for this mission are installed inside NetHunter'
                      : 'Run autonomous Gotchi squad across unlocked NetHunter tools'
                }
                onClick={() => void handleRunAutonomousSquad()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors disabled:bg-[#1E293B] disabled:text-[#64748B] disabled:border disabled:border-[#334155] disabled:cursor-not-allowed whitespace-nowrap"
              >
                {runningAuto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : !canRunMission ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {!netHunterPresent
                  ? 'Locked · NetHunter Required'
                  : missionPlan.runnableCount === 0
                    ? 'Locked · Tools Missing'
                    : dryRun
                      ? 'Preview Autonomous Plan'
                      : 'Deploy Autonomous Gotchi Squad'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MISSION_ORDER.map((id) => {
              const active = missionId === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`nethunter-mission-${id}`}
                  onClick={() => setMissionId(id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#14B8A6]/20 border-[#14B8A6] text-[#5EEAD4]'
                      : 'bg-[#081014] border-[#22343A] text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {NETHUNTER_MISSION_META[id].label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#8CA0B5]">
            <span>
              Runnable now: <strong className={missionPlan.runnableCount > 0 ? 'text-[#86EFAC]' : 'text-[#FCD34D]'}>{missionPlan.runnableCount}</strong>
            </span>
            <span>
              Locked / missing: <strong className="text-[#FCD34D]">{missionPlan.skippedMissingCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
              Requires NetHunter + tool binary
            </span>
          </div>

          {lastRunSummary && (
            <p className="text-xs text-[#E2E8F0] bg-[#071014] border border-[#1E3A3F] rounded px-3 py-2">
              {lastRunSummary}
            </p>
          )}
        </div>

        {/* Available Tools Matrix */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((tab) => {
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                        : 'bg-[#090E14] border-[#222D3A] text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-56 shrink-0">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                data-testid="nethunter-tools-search"
                aria-label="Filter NetHunter tools"
                placeholder="Filter NetHunter tools..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-[#222D3A] bg-[#090E14] text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>
          </div>

          <div
            data-testid="nethunter-tools-grid"
            className="grid grid-cols-1 xl:grid-cols-2 gap-2.5"
          >
            {visibleTools.length === 0 ? (
              <div className="xl:col-span-2 rounded-lg border border-dashed border-[#2C3A4B] bg-[#090E14] p-4 text-center text-xs text-[#94A3B8]">
                No NetHunter tools match "{localQuery || externalSearchQuery}".
              </div>
            ) : (
              visibleTools.map((tool) => {
                const isRunningThis = runningToolId === tool.id;
                const badgeText = tool.usable
                  ? 'READY'
                  : tool.unavailableReason === 'nethunter-not-present'
                    ? 'LOCKED · NO NETHUNTER'
                    : 'LOCKED · MISSING';
                return (
                  <div
                    key={tool.id}
                    data-testid={`nethunter-tool-${tool.id}`}
                    data-usable={tool.usable ? 'true' : 'false'}
                    className={`rounded-lg border p-3 flex flex-col justify-between gap-2 transition-colors ${
                      tool.usable
                        ? 'border-emerald-500/35 bg-[#0F1918]'
                        : 'border-[#202936] bg-[#0B1017]/80 opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {tool.usable ? (
                            <span className="w-2 h-2 rounded-full shrink-0 bg-[#22C55E]" />
                          ) : (
                            <Lock className="w-3 h-3 shrink-0 text-[#64748B]" aria-hidden="true" />
                          )}
                          <span
                            className={`text-xs font-semibold truncate ${
                              tool.usable ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {tool.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8CA0B5] mt-1">{tool.description}</p>
                        <p className="text-[10px] font-mono text-[#7C91A7] mt-1">
                          Binary: {tool.binary} · Lead: {tool.gotchiName} ·{' '}
                          {tool.requiresRoot ? 'Root chroot' : 'Root or rootless'}
                        </p>
                        {!tool.usable && (
                          <p className="text-[10px] text-amber-300/80 mt-1">
                            {tool.availabilityNote}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 whitespace-nowrap ${
                          tool.usable
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-[#334155] bg-[#080C12] text-[#94A3B8]'
                        }`}
                      >
                        {badgeText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <code className="text-[10px] font-mono text-[#FDBA74] bg-[#070B10] border border-[#1E293B] rounded px-2 py-1 truncate max-w-full">
                        {tool.wrappedCommand}
                      </code>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(tool.id, tool.wrappedCommand)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#0B1017] border border-[#2C3A4B] text-[#CBD5E1] hover:text-white"
                        >
                          {copiedId === tool.id ? (
                            <Check className="w-3 h-3 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          Copy
                        </button>
                        <button
                          type="button"
                          data-testid={`nethunter-run-${tool.id}`}
                          disabled={!tool.usable || runningAuto || isRunningThis}
                          title={tool.usable ? `Run ${tool.name}` : tool.availabilityNote}
                          onClick={() => void handleRunSingleTool(tool)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold bg-[#14B8A6]/20 border border-[#14B8A6]/50 text-[#5EEAD4] hover:bg-[#14B8A6]/30 disabled:bg-[#0D1219] disabled:border-[#24303D] disabled:text-[#475569] disabled:cursor-not-allowed"
                        >
                          {isRunningThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : tool.usable ? (
                            <Play className="w-3 h-3" />
                          ) : (
                            <Lock className="w-3 h-3" />
                          )}
                          Run
                        </button>
                        {onLaunchCliCommand && (
                          <button
                            type="button"
                            data-testid={`nethunter-cli-${tool.id}`}
                            disabled={!tool.usable}
                            title={tool.usable ? `Send ${tool.name} to CLI` : tool.availabilityNote}
                            onClick={() => onLaunchCliCommand(tool.safeCommand, tool.name)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#142230] border border-[#14B8A6]/40 text-[#5EEAD4] hover:bg-[#1A2D40] disabled:bg-[#0D1219] disabled:border-[#24303D] disabled:text-[#475569] disabled:cursor-not-allowed"
                          >
                            <Terminal className="w-3 h-3" />
                            CLI
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
