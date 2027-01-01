import React, { useState, useMemo } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Lock,
  Play,
  RefreshCw,
  Search,
  Terminal,
} from 'lucide-react';
import type { CompanionId, CompanionProfile } from '../data/seedData';
import { playSoundCue } from '../utils/soundEffectsEngine';
import {
  FULL_HEXSTRIKE_CATALOG,
  getToolsForCompanionAndRank,
  type HexStrikeCategory,
  type HexStrikeToolDefinition,
} from '../utils/hexstrikeArsenalEngine';
import { evaluateDisciplineRank } from '../utils/cyberBondEngine';
import {
  resolveHexStrikeEndpointUrl,
  resolveHexStrikeHealthUrl,
  type GotchiLiveToolExecutionResult,
} from '../utils/gotchiLiveExecutor';
import {
  buildHybridApiUrl,
  loadStoredOnlineServerOrigin,
} from '../utils/hybridConnectivityEngine';

interface HexStrikeAiHubPanelProps {
  profile: CompanionProfile;
  activeCompanion: CompanionId;
  onDispatchToStudio?: (prompt: string) => void;
  companionRanks?: { red: number; blue: number; ethical: number };
}

interface ToolExecutionLog {
  id: string;
  toolName: string;
  target: string;
  timestamp: string;
  status: 'running' | 'live' | 'unavailable' | 'failed';
  exitCode?: number | null;
  latencyMs?: number;
  stdout: string;
  aiSynthesis: string;
}

export const HexStrikeAiHubPanel: React.FC<HexStrikeAiHubPanelProps> = ({
  profile,
  activeCompanion,
  onDispatchToStudio,
  companionRanks = { red: 100, blue: 100, ethical: 100 },
}) => {
  const [mcpEndpoint, setMcpEndpoint] = useState('/api/gotchi/execute-tool');
  const [apiKey, setApiKey] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'standby' | 'connected' | 'error'>('standby');
  const [connectionNote, setConnectionNote] = useState<string>('');
  
  const unlockedTools = useMemo(
    () => getToolsForCompanionAndRank(activeCompanion, companionRanks),
    [activeCompanion, companionRanks]
  );

  const [selectedToolId, setSelectedToolId] = useState<string>(
    unlockedTools[0]?.id ?? FULL_HEXSTRIKE_CATALOG[0].id
  );
  const [targetInput, setTargetInput] = useState<string>(
    unlockedTools[0]?.defaultTarget ?? '192.168.1.50'
  );
  const [agentPrompt, setAgentPrompt] = useState<string>(
    'Orchestrate tool execution with autonomous AI agent validation.'
  );
  const [executing, setExecuting] = useState<boolean>(false);
  const [logs, setLogs] = useState<ToolExecutionLog[]>([]);
  const [activeCategory, setActiveCategory] = useState<'all' | HexStrikeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeTool = useMemo(
    () => FULL_HEXSTRIKE_CATALOG.find((t) => t.id === selectedToolId) ?? FULL_HEXSTRIKE_CATALOG[0],
    [selectedToolId]
  );

  const isToolUnlocked = useMemo(
    () => unlockedTools.some((t) => t.id === activeTool.id),
    [unlockedTools, activeTool.id]
  );

  const filteredCatalog = useMemo(() => {
    let list = FULL_HEXSTRIKE_CATALOG;
    if (activeCategory !== 'all') {
      list = list.filter((t) => t.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.mcpCommand.toLowerCase().includes(q) ||
          t.mitreOrOwasp.toLowerCase().includes(q)
      );
    }
    return list;
  }, [activeCategory, searchQuery]);

  const getActiveHybridBaseUrl = (): string | null => {
    if (typeof window === 'undefined') return null;
    const winBase = (window as unknown as { __PLATYPI_ONLINE_BASE_URL__?: string })
      .__PLATYPI_ONLINE_BASE_URL__;
    const candidate = (winBase || loadStoredOnlineServerOrigin() || '').trim();
    return candidate || null;
  };

  const resolvedEndpoint = useMemo(
    () => resolveHexStrikeEndpointUrl(mcpEndpoint, getActiveHybridBaseUrl()),
    [mcpEndpoint]
  );

  const handleTestConnection = async () => {
    setConnectionStatus('standby');
    const baseUrl = getActiveHybridBaseUrl();
    const health = resolveHexStrikeHealthUrl(mcpEndpoint, baseUrl);
    if (!health.valid) {
      setConnectionStatus('error');
      setConnectionNote('Invalid endpoint URL — use http(s)://host:port or /api/gotchi/execute-tool.');
      return;
    }
    setConnectionNote(`Checking ${health.url}...`);
    playSoundCue('skill-phase-ready');
    try {
      const started = performance.now();
      const res = await fetch(health.url, {
        cache: 'no-store',
        credentials: health.isCrossOrigin ? 'omit' : 'same-origin',
      });
      const latency = Math.round(performance.now() - started);
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { ok?: boolean; offline?: boolean } | null;
        if (data?.offline) {
          setConnectionStatus('error');
          const online = typeof navigator === 'undefined' || navigator.onLine !== false;
          setConnectionNote(
            online
              ? 'Wi-Fi/cell active, but no PlatyPi host server responded. Enter your PC/Pi 5 URL above.'
              : 'Device offline — connect to Wi-Fi/cell or link a Pi 5 / PC host.'
          );
        } else {
          setConnectionStatus('connected');
          setConnectionNote(`Live PlatyPi runner reachable at ${health.url} (${latency}ms)`);
        }
      } else {
        setConnectionStatus('error');
        setConnectionNote(`Backend returned HTTP ${res.status} (${health.url})`);
      }
    } catch {
      setConnectionStatus('error');
      setConnectionNote(`Live backend unreachable at ${health.url}`);
    }
  };

  const handleExecuteMcpTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (executing || !targetInput.trim() || !isToolUnlocked) return;

    setExecuting(true);
    playSoundCue('skill-phase-ready');

    const runId = `hex-${Date.now()}`;
    const timestamp = new Date().toLocaleTimeString();
    const cleanedTarget = targetInput.trim();
    const activeBaseUrl = getActiveHybridBaseUrl();
    const endpoint = resolveHexStrikeEndpointUrl(mcpEndpoint, activeBaseUrl);

    if (!endpoint.valid) {
      setConnectionStatus('error');
      setConnectionNote(endpoint.error || 'Invalid HexStrike endpoint URL.');
      setLogs((prev) => [
        {
          id: runId,
          toolName: activeTool.name,
          target: cleanedTarget,
          timestamp,
          status: 'failed',
          stdout: endpoint.error || 'Invalid HexStrike endpoint URL.',
          aiSynthesis: `${profile.name}: Fix the endpoint URL and retry.`,
        },
        ...prev,
      ]);
      setExecuting(false);
      return;
    }

    const newLog: ToolExecutionLog = {
      id: runId,
      toolName: activeTool.name,
      target: cleanedTarget,
      timestamp,
      status: 'running',
      stdout: `Running live check for ${activeTool.name} (${activeTool.mcpCommand}) against ${cleanedTarget}...\nEndpoint: ${endpoint.url}\nCompanion Lead: ${profile.name}\n`,
      aiSynthesis: `${profile.name} is waiting for live runner output...`,
    };

    setLogs((prev) => [newLog, ...prev]);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers,
        credentials: endpoint.isCrossOrigin ? 'omit' : 'same-origin',
        body: JSON.stringify({
          toolName: activeTool.name,
          mcpCommand: activeTool.mcpCommand,
          category: activeTool.category,
          target: cleanedTarget,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        offline?: boolean;
        error?: string;
        result?: GotchiLiveToolExecutionResult;
      } | null;

      if (!payload?.result) {
        setConnectionStatus('error');
        const phoneOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
        const fallbackErr = payload?.error
          || (payload?.offline && phoneOnline
            ? `Connected to Wi-Fi/cell, but no PlatyPi host server answered at ${endpoint.url}. Enter your PC/Pi 5 URL (e.g. http://192.168.1.x:3000) above or pair in Link Manager.`
            : `Live runner request failed (HTTP ${res.status}) at ${endpoint.url}.`);
        setConnectionNote(fallbackErr.slice(0, 140));
        setLogs((prev) =>
          prev.map((l) =>
            l.id === runId
              ? {
                  ...l,
                  status: 'failed',
                  stdout: fallbackErr,
                  aiSynthesis: `${profile.name}: No simulated output generated because the live runner returned an error.`,
                }
              : l
          )
        );
        return;
      }

      const result = payload.result;
      setConnectionStatus(result.mode === 'live' ? 'connected' : 'error');
      setConnectionNote(`Last run: ${result.mode} (${result.latencyMs}ms)`);

      let synthesis = `${profile.name}: ${result.summary}`;
      if (result.mode === 'live') {
        try {
          const aiCtrl = new AbortController();
          const timer = window.setTimeout(() => aiCtrl.abort(), 3500);
          try {
            const assistantOrigin = endpoint.origin || activeBaseUrl;
            const assistantUrl = buildHybridApiUrl('/api/assistant', assistantOrigin);
            const aiRes = await fetch(assistantUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: endpoint.isCrossOrigin ? 'omit' : 'same-origin',
              signal: aiCtrl.signal,
              body: JSON.stringify({
                companion: activeCompanion,
                targetLanguage: 'Auto',
                routingMode: 'auto',
                prompt: `Give a 2-sentence defensive summary of this real live output from ${activeTool.name} on ${cleanedTarget}. Cite only observed facts:\n${result.stdout.slice(0, 1200)}`,
              }),
            });
            if (aiRes.ok) {
              const aiData = (await aiRes.json()) as {
                explanation?: string;
                routeInfo?: { destination?: string };
              };
              if (aiData?.explanation && aiData.routeInfo?.destination !== 'offline-fallback') {
                synthesis = `${profile.name}: ${aiData.explanation}`;
              }
            }
          } finally {
            window.clearTimeout(timer);
          }
        } catch {
          // Keep factual live result summary when AI endpoint is unavailable
        }
      }

      setLogs((prev) =>
        prev.map((l) =>
          l.id === runId
            ? {
                ...l,
                status:
                  result.mode === 'live'
                    ? 'live'
                    : result.mode === 'unavailable'
                      ? 'unavailable'
                      : 'failed',
                exitCode: result.exitCode,
                latencyMs: result.latencyMs,
                stdout: result.stdout,
                aiSynthesis: synthesis,
              }
            : l
        )
      );
    } catch (err) {
      setConnectionStatus('error');
      const message = err instanceof Error ? err.message : 'Unable to reach live backend.';
      setConnectionNote(`Unreachable: ${endpoint.url}`);
      setLogs((prev) =>
        prev.map((l) =>
          l.id === runId
            ? {
                ...l,
                status: 'failed',
                stdout: `Live execution request failed (${endpoint.url}): ${message}`,
                aiSynthesis: `${profile.name}: Zero simulated data logged.`,
              }
            : l
        )
      );
    } finally {
      setExecuting(false);
    }
  };

  return (
    <section
      aria-label="HexStrike 150-Tool Arsenal & Model Context Protocol Hub"
      data-testid="hexstrike-ai-hub-panel"
      className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-6"
    >
      {/* Header & Status Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222D3A] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#5EEAD4]">
            <Bot className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <span>HexStrike AI · 150-Tool Arsenal Mapped to {profile.name} &amp; Sector Ranks</span>
          </div>
          <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
            HexStrike AI &amp; Gotchi Specialty Arsenal
          </h2>
          <p className="text-xs text-[#9FB0C3] mt-1 max-w-2xl leading-relaxed">
            All 150 HexStrike security tools are partitioned across Red Team, Blue Team, Ethical Hacking, and Purple sectors. Level up {profile.name}’s sector rank to unlock advanced MCP agent capabilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] text-xs font-mono">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionStatus === 'connected' ? 'bg-[#22C55E] animate-pulse' : 'bg-[#F59E0B]'
              }`}
            />
            <span className="text-[#CBD5E1]">
              Unlocked: {unlockedTools.length} / {FULL_HEXSTRIKE_CATALOG.length} Tools
            </span>
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1D2836] hover:bg-[#263547] border border-[#334155] text-[#F8FAFC] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            Ping MCP
          </button>
        </div>
      </div>

      {/* MCP Endpoint Config */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-[#0B0F14] border border-[#222D3A] rounded-xl p-4">
        <div className="md:col-span-7 space-y-1.5">
          <label htmlFor="hexstrike-endpoint" className="text-xs font-semibold text-[#F8FAFC]">
            HexStrike MCP Server Endpoint URL
          </label>
          <input
            id="hexstrike-endpoint"
            type="text"
            value={mcpEndpoint}
            onChange={(e) => setMcpEndpoint(e.target.value)}
            placeholder="/api/gotchi/execute-tool or http://192.168.1.x:3000"
            className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
          />
          <p className="text-[11px] font-mono text-[#64748B] truncate">
            {resolvedEndpoint.valid ? `Resolved: ${resolvedEndpoint.url}` : resolvedEndpoint.error}
          </p>
        </div>
        <div className="md:col-span-5 space-y-1.5">
          <label htmlFor="hexstrike-token" className="text-xs font-semibold text-[#F8FAFC]">
            API Session Token / Key
          </label>
          <input
            id="hexstrike-token"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Optional bearer token for external MCP server"
            className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
          />
          {connectionNote && (
            <p className="text-[11px] font-mono text-[#94A3B8]">{connectionNote}</p>
          )}
        </div>
      </div>

      {/* Full Catalog Grid & Execution Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: 150-Tool Catalog & Search */}
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8A9DB2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search all 150 HexStrike tools…"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#0B0F14] border border-[#222D3A] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter HexStrike tools by category"
              className="flex flex-wrap items-center gap-1 bg-[#0B0F14] p-1 border border-[#222D3A] rounded-lg text-[11px]"
            >
              {(
                [
                  { id: 'all', label: 'All (150)' },
                  { id: 'recon', label: 'Recon' },
                  { id: 'web-app', label: 'Web' },
                  { id: 'exploit', label: 'Exploit' },
                  { id: 'cloud', label: 'Cloud' },
                  { id: 'wireless', label: 'RF' },
                  { id: 'dfir', label: 'DFIR' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={activeCategory === cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-2 py-1 rounded font-semibold transition-colors ${
                    activeCategory === cat.id
                      ? 'bg-[#1D2836] text-[#5EEAD4]'
                      : 'text-[#8A9DB2] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {filteredCatalog.map((tool) => {
              const selected = tool.id === selectedToolId;
              const unlocked = unlockedTools.some((t) => t.id === tool.id);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setSelectedToolId(tool.id);
                    setTargetInput(tool.defaultTarget);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all space-y-1 ${
                    selected
                      ? 'bg-[#17212E] border-[#14B8A6] text-[#F8FAFC]'
                      : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className={unlocked ? 'text-[#5EEAD4]' : 'text-[#8A9DB2]'}>
                      {tool.mcpCommand}
                    </span>
                    <span className={unlocked ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                      {unlocked ? `Rank ${tool.minRank} ✓` : <Lock className="w-3 h-3 inline" />}
                    </span>
                  </div>
                  <div className="text-xs font-semibold">{tool.name}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Active Tool Workbench & Output Logs */}
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={handleExecuteMcpTool}
            className="bg-[#0B0F14] border border-[#222D3A] rounded-xl p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-[#5EEAD4]">{activeTool.mcpCommand}</span>
              <span className="text-[#FDBA74]">
                {activeTool.sector.toUpperCase()} · Min Rank {activeTool.minRank}
              </span>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                {activeTool.name}
              </h3>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">{activeTool.description}</p>
            </div>

            {!isToolUnlocked ? (
              <div className="rounded-lg bg-[#1C120D] border border-[#E65C2E]/45 p-3 text-xs text-[#FDBA74] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0 text-[#E65C2E]" />
                <span>
                  Locked! {profile.name} needs to reach {activeTool.sector} Rank {activeTool.minRank} to unlock this tool. Train in Cyber Drills &amp; Field Ops to level up.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="hexstrike-target" className="text-xs font-semibold text-[#F8FAFC] block">
                    Target / Scope
                  </label>
                  <input
                    id="hexstrike-target"
                    type="text"
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#11161D] border border-[#2C3A4B] text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={executing || !targetInput.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-[#041412] transition-all"
                >
                  {executing ? (
                    <Activity className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  )}
                  {executing ? 'Executing MCP Tool...' : `Dispatch ${activeTool.name}`}
                </button>
              </div>
            )}
          </form>

          {/* Live Execution Logs */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Execution Stream ({logs.length})
            </h3>

            {logs.length === 0 ? (
              <div className="rounded-xl bg-[#0B0F14] border border-[#222D3A] p-6 text-center text-xs text-[#8A9DB2]">
                Dispatch an unlocked HexStrike tool to view live MCP agent output.
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-[#0B0F14] border border-[#222D3A] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#F8FAFC]">
                      <span>{log.toolName}</span>
                      <span className="font-mono text-[11px] text-[#8A9DB2] tabular-nums">
                        {log.status.toUpperCase()}
                        {typeof log.exitCode === 'number' ? ` · exit ${log.exitCode}` : ''}
                        {typeof log.latencyMs === 'number' ? ` · ${log.latencyMs}ms` : ''}
                        {' · '}
                        {log.timestamp}
                      </span>
                    </div>
                    <pre className="p-3 rounded-lg bg-[#05080C] border border-[#1E293B] text-[#5EEAD4] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                      {log.stdout}
                    </pre>
                    {log.aiSynthesis && (
                      <div className="rounded-lg bg-[#0B1C1B] border border-[#14B8A6]/35 p-3 text-xs text-[#CCFBF1]">
                        <span className="font-semibold text-[#5EEAD4] block">AI Synthesis:</span>
                        <p>{log.aiSynthesis}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
