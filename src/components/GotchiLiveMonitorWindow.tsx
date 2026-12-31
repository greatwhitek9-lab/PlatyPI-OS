import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  Minus,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildLiveRunTranscript,
  clearGotchiRunHistory,
  getGotchiFeedSnapshot,
  GOTCHI_RUN_MODE_LABELS,
  GotchiFeedEntryKind,
  GotchiLiveRun,
  selectGotchiActiveRun,
  setGotchiMonitorMinimized,
  setGotchiMonitorOpen,
  subscribeGotchiFeed,
  summarizeActiveRuns,
} from '../utils/gotchiLiveFeedEngine';
import { downloadTextFile } from '../utils/browserDownload';

type FeedFilter = 'all' | 'plain' | 'commands' | 'io';

const KIND_STYLES: Record<GotchiFeedEntryKind, { label: string; color: string }> = {
  step: { label: 'UPDATE', color: 'text-[#5EEAD4] border-[#14B8A6]/40 bg-[#14B8A6]/10' },
  command: { label: 'CMD', color: 'text-[#FDBA74] border-[#E65C2E]/45 bg-[#E65C2E]/10' },
  input: { label: 'INPUT', color: 'text-[#7DD3FC] border-[#38BDF8]/40 bg-[#38BDF8]/10' },
  output: { label: 'OUTPUT', color: 'text-[#86EFAC] border-[#22C55E]/40 bg-[#22C55E]/10' },
  summary: { label: 'DONE', color: 'text-[#CBD5E1] border-[#475569]/60 bg-[#1E293B]' },
  error: { label: 'ERROR', color: 'text-[#FCA5A5] border-[#EF4444]/50 bg-[#EF4444]/15' },
};

function formatElapsed(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function StatusGlyph({ status }: { status: GotchiLiveRun['status'] }) {
  if (status === 'running') {
    return <Activity className="w-3.5 h-3.5 text-[#14B8A6] animate-pulse shrink-0" aria-hidden="true" />;
  }
  if (status === 'completed') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" aria-hidden="true" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />;
  }
  return <XCircle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" aria-hidden="true" />;
}

export const GotchiLiveFeedButton: React.FC<{ variant?: 'header' | 'footer' }> = ({
  variant = 'footer',
}) => {
  const [snapshot, setSnapshot] = useState(() => getGotchiFeedSnapshot());

  useEffect(() => {
    return subscribeGotchiFeed(setSnapshot);
  }, []);

  const summary = useMemo(() => summarizeActiveRuns(snapshot.runs), [snapshot.runs]);
  const isActive = snapshot.isOpen && !snapshot.isMinimized;

  const handleClick = () => {
    if (isActive) {
      setGotchiMonitorOpen(false);
    } else {
      setGotchiMonitorOpen(true);
      setGotchiMonitorMinimized(false);
    }
  };

  if (variant === 'header') {
    return (
      <button
        type="button"
        data-testid="gotchi-live-monitor-launcher"
        onClick={handleClick}
        aria-pressed={isActive}
        aria-label={
          summary.runningCount > 0
            ? `Gotchi Live Feed · ${summary.runningCount} running`
            : 'Open Gotchi Live Execution Monitor'
        }
        title={
          summary.runningCount > 0
            ? `Gotchi Live Feed · ${summary.runningCount} running`
            : 'Open Gotchi Live Execution Monitor'
        }
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          summary.runningCount > 0 || isActive
            ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
            : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[#3A4B5E]'
        }`}
      >
        {summary.runningCount > 0 ? (
          <Activity className="w-3.5 h-3.5 text-[#14B8A6] animate-pulse shrink-0" aria-hidden="true" />
        ) : (
          <Terminal className="w-3.5 h-3.5 text-[#E65C2E] shrink-0" aria-hidden="true" />
        )}
        <span className="hidden 2xl:inline">
          {summary.runningCount > 0
            ? `Live (${summary.runningCount})`
            : summary.totalCount > 0
              ? `Live Feed (${summary.totalCount})`
              : 'Live Feed'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="gotchi-live-monitor-footer-btn"
      onClick={handleClick}
      aria-pressed={isActive}
      className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
        summary.runningCount > 0 || isActive
          ? 'text-[#5EEAD4] hover:text-white'
          : 'text-[#FDBA74] hover:text-white'
      }`}
    >
      {summary.runningCount > 0 ? (
        <Activity className="w-3.5 h-3.5 text-[#14B8A6] animate-pulse shrink-0" aria-hidden="true" />
      ) : (
        <Terminal className="w-3.5 h-3.5 text-[#E65C2E] shrink-0" aria-hidden="true" />
      )}
      <span>
        {summary.runningCount > 0
          ? `Gotchi Live Feed · ${summary.runningCount} Running`
          : summary.totalCount > 0
            ? `Gotchi Live Feed (${summary.totalCount})`
            : 'Gotchi Live Feed'}
      </span>
    </button>
  );
};

export const GotchiLiveMonitorWindow: React.FC = () => {
  const [snapshot, setSnapshot] = useState(() => getGotchiFeedSnapshot());
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [copied, setCopied] = useState(false);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const streamContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeGotchiFeed(setSnapshot);
  }, []);

  const summary = useMemo(() => summarizeActiveRuns(snapshot.runs), [snapshot.runs]);
  const activeRun = useMemo(() => {
    if (!snapshot.activeRunId) return snapshot.runs[0] ?? null;
    return snapshot.runs.find((r) => r.id === snapshot.activeRunId) ?? snapshot.runs[0] ?? null;
  }, [snapshot.runs, snapshot.activeRunId]);

  useEffect(() => {
    if (!activeRun || activeRun.status !== 'running') return;
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [activeRun?.id, activeRun?.status]);

  useEffect(() => {
    if (!snapshot.isOpen || snapshot.isMinimized) return;
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeRun?.id, snapshot.isOpen, snapshot.isMinimized]);

  useEffect(() => {
    if (!snapshot.isOpen || snapshot.isMinimized) return;
    const el = streamContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeRun?.entries.length, snapshot.isOpen, snapshot.isMinimized]);

  const filteredEntries = useMemo(() => {
    if (!activeRun) return [];
    if (filter === 'plain') {
      return activeRun.entries.filter((e) => e.kind === 'step' || e.kind === 'summary' || e.kind === 'error');
    }
    if (filter === 'commands') {
      return activeRun.entries.filter((e) => e.kind === 'command');
    }
    if (filter === 'io') {
      return activeRun.entries.filter((e) => e.kind === 'input' || e.kind === 'output');
    }
    return activeRun.entries;
  }, [activeRun, filter]);

  const elapsedMs = useMemo(() => {
    if (!activeRun) return 0;
    const startMs = Date.parse(activeRun.startedAtIso);
    if (!Number.isFinite(startMs)) return 0;
    const endMs = activeRun.completedAtIso ? Date.parse(activeRun.completedAtIso) : nowTickMs;
    return Math.max(0, endMs - startMs);
  }, [activeRun, nowTickMs]);

  const progressPct = useMemo(() => {
    if (!activeRun) return 0;
    if (activeRun.status !== 'running') return 100;
    return Math.min(96, Math.max(8, Math.round((activeRun.progressDone / Math.max(1, activeRun.progressTotal)) * 100)));
  }, [activeRun]);

  const handleCopyTranscript = async () => {
    if (!activeRun) return;
    try {
      await navigator.clipboard.writeText(buildLiveRunTranscript(activeRun));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  };

  const handleDownloadTranscript = () => {
    if (!activeRun) return;
    const safeSlug = activeRun.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    downloadTextFile(
      buildLiveRunTranscript(activeRun),
      `gotchi_live_${safeSlug || 'run'}.log`,
      'text/plain;charset=utf-8'
    );
  };

  // Trigger lives inline in the header and footer (never floats over bottom buttons)
  if (!snapshot.isOpen || snapshot.isMinimized) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="Gotchi Live Real-Time Execution Window"
      data-testid="gotchi-live-monitor-window"
      className={`fixed z-[85] flex flex-col bg-[#0B1017] border border-[#2C3A4B] shadow-[0_24px_70px_rgba(0,0,0,0.75)] rounded-xl overflow-hidden transition-all ${
        expanded
          ? 'inset-3 sm:inset-6'
          : 'bottom-3 right-3 left-3 sm:left-auto sm:w-[680px] sm:max-w-[calc(100vw-2rem)] max-h-[44vh] sm:max-h-[620px]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#121923] border-b border-[#24303D] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {activeRun ? (
            <StatusGlyph status={activeRun.status} />
          ) : (
            <Terminal className="w-3.5 h-3.5 text-[#E65C2E] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-display font-bold text-[#F8FAFC] truncate">
                Gotchi Live Execution Monitor
              </span>
              {activeRun && (
                <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-wider text-[#FDBA74] border border-[#E65C2E]/40 bg-[#E65C2E]/10 px-1.5 py-0.5 rounded shrink-0">
                  {GOTCHI_RUN_MODE_LABELS[activeRun.mode]}
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-[#7C91A7] truncate">
              {activeRun
                ? `${activeRun.gotchiName} · ${activeRun.status.toUpperCase()} · ${formatElapsed(elapsedMs)}`
                : 'Waiting for an automated or multi-tool command'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeRun && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyTranscript()}
                title="Copy live run log"
                className="p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-white transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleDownloadTranscript}
                title="Download plain-English transcript (.log)"
                className="p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {snapshot.runs.length > 0 && (
            <button
              type="button"
              onClick={clearGotchiRunHistory}
              title="Clear completed run history"
              className="p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-[#FCA5A5] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Compact window' : 'Expand window'}
            className="inline-flex p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-white transition-colors"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setGotchiMonitorMinimized(true)}
            title="Minimize to dock"
            className="p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-white transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setGotchiMonitorOpen(false)}
            title="Close window"
            className="p-1.5 rounded hover:bg-[#1E2A38] text-[#94A3B8] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Run selector strip when multiple runs recorded */}
      {snapshot.runs.length > 1 && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0E141D] border-b border-[#1E293B] overflow-x-auto shrink-0">
          {snapshot.runs.slice(0, 8).map((run) => {
            const selected = activeRun?.id === run.id;
            return (
              <button
                key={run.id}
                type="button"
                onClick={() => selectGotchiActiveRun(run.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap border transition-colors ${
                  selected
                    ? 'bg-[#172230] border-[#14B8A6]/70 text-[#F8FAFC]'
                    : 'bg-transparent border-[#24303D] text-[#7C91A7] hover:text-[#CBD5E1]'
                }`}
              >
                <StatusGlyph status={run.status} />
                <span className="max-w-[160px] truncate">{run.title}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      {!activeRun ? (
        <div className="p-6 text-center space-y-2">
          <Terminal className="w-7 h-7 text-[#475569] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#E2E8F0]">No automated run active yet</p>
          <p className="text-xs text-[#8CA0B5] max-w-md mx-auto">
            Start a Wi-Fi band sweep, Multi-Adapter Fusion scan, Gotchi Field Operation, Kali Gotchi-Assisted / Full-Auto run, or Bug Bounty live check to watch commands, input/output data, and plain-English updates stream here in real time.
          </p>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Pinned Plain-English Live Status Card (never scrolls out of view) */}
          <div className="shrink-0 p-3 pb-2 border-b border-[#1E293B] bg-[#0D131C]">
            <div className="rounded-lg border border-[#24303D] bg-[#101721] p-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#9FB0C3]">
                  Gotchi: <strong className="text-[#F8FAFC]">{activeRun.gotchiName}</strong>
                </span>
                <span className="text-[#9FB0C3]">
                  Tool: <strong className="text-[#5EEAD4]">{activeRun.currentTool}</strong>
                </span>
                <span className="text-[#9FB0C3]">
                  Progress: <strong className="text-[#F8FAFC]">{Math.min(activeRun.progressDone, activeRun.progressTotal)}/{activeRun.progressTotal}</strong>
                </span>
              </div>

              <p
                data-testid="gotchi-live-plain-english"
                className="text-xs leading-relaxed text-[#F1F5F9]"
              >
                {activeRun.currentStep}
              </p>

              {activeRun.currentCommand && (
                <div className="flex items-center gap-2 rounded bg-[#070B10] border border-[#1E293B] px-2.5 py-1 font-mono text-[11px] text-[#FDBA74] overflow-x-auto">
                  <span className="text-[#64748B] select-none">$</span>
                  <span className="whitespace-nowrap">{activeRun.currentCommand}</span>
                </div>
              )}

              <div className="h-1.5 w-full rounded-full bg-[#1B2430] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeRun.status === 'error'
                      ? 'bg-[#EF4444]'
                      : activeRun.status === 'warning'
                        ? 'bg-[#F59E0B]'
                        : activeRun.status === 'completed'
                          ? 'bg-[#22C55E]'
                          : 'bg-[#14B8A6]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div ref={bodyScrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">

          {/* Live Input & Output Side-by-Side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#24303D] bg-[#080C12] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#0F1620] border-b border-[#1E293B] text-[10px] font-mono uppercase tracking-wider text-[#7DD3FC]">
                <span>Live Input Data</span>
                <span className="text-[#64748B]">{activeRun.lastInput.length} chars</span>
              </div>
              <pre
                data-testid="gotchi-live-input"
                className="p-2 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap break-words max-h-24 overflow-y-auto flex-1"
              >
                {activeRun.lastInput || '(No input payload recorded for this command)'}
              </pre>
            </div>

            <div className="rounded-lg border border-[#24303D] bg-[#080C12] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#0F1620] border-b border-[#1E293B] text-[10px] font-mono uppercase tracking-wider text-[#86EFAC]">
                <span>Live Output Data</span>
                <span className="text-[#64748B]">{activeRun.lastOutput.length} chars</span>
              </div>
              <pre
                data-testid="gotchi-live-output"
                className="p-2 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap break-words max-h-24 overflow-y-auto flex-1"
              >
                {activeRun.lastOutput || (activeRun.status === 'running' ? 'Waiting for live response…' : '(No output payload returned)')}
              </pre>
            </div>
          </div>

          {/* Chronological Event Stream */}
          <div className="rounded-lg border border-[#24303D] bg-[#080C12] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#0F1620] border-b border-[#1E293B]">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9FB0C3]">
                Real-Time Stream ({filteredEntries.length})
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['all', 'All'],
                    ['plain', 'Plain English'],
                    ['commands', 'Commands'],
                    ['io', 'I/O Data'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                      filter === id
                        ? 'bg-[#1E293B] text-[#F8FAFC] border border-[#38BDF8]/50'
                        : 'text-[#7C91A7] hover:text-[#CBD5E1] border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              ref={streamContainerRef}
              className="divide-y divide-[#151E29] max-h-40 overflow-y-auto"
            >
              {filteredEntries.length === 0 ? (
                <p className="p-3 text-[11px] font-mono text-[#64748B]">No entries match this filter.</p>
              ) : (
                filteredEntries.map((entry) => {
                  const style = KIND_STYLES[entry.kind];
                  return (
                    <div key={entry.id} className="px-2.5 py-2 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                        <span className="text-[#64748B] shrink-0">+{formatElapsed(entry.elapsedMs)}</span>
                        <span className={`px-1.5 py-0.5 rounded border shrink-0 ${style.color}`}>
                          {style.label}
                        </span>
                        <span className="text-[#F8FAFC] font-semibold truncate">{entry.gotchiName}</span>
                        <span className="text-[#64748B]">→</span>
                        <span className="text-[#5EEAD4] truncate">{entry.toolName}</span>
                      </div>
                      <p className="text-[11px] text-[#E2E8F0] leading-snug">{entry.summary}</p>
                      {entry.payload && (
                        <pre className="mt-1 rounded bg-[#0D131C] border border-[#1E293B] px-2 py-1 text-[10px] font-mono text-[#9FB0C3] whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                          {entry.payload}
                        </pre>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </div>
        </div>
      )}
    </aside>
  );
};
