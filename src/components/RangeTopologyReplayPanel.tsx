import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipBack,
  SkipForward,
  Wifi,
} from 'lucide-react';
import type {
  ClientRangeNode,
  CyberTeam,
  RangeFeedEvent,
} from '../utils/cyberRangeEngine';
import {
  buildTimelineFrames,
  type ReplayEventFilter,
} from '../utils/rangeTopologyReplay';

interface RangeTopologyReplayPanelProps {
  nodes: ClientRangeNode[];
  events: RangeFeedEvent[];
  startedAt: string | null;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  title?: string;
  subtitle?: string;
  defaultView?: 'live' | 'replay';
  compact?: boolean;
  showModeToggle?: boolean;
}

const FILTER_OPTIONS: Array<{ id: ReplayEventFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'capture', label: 'Captures' },
  { id: 'patch', label: 'Patches' },
  { id: 'alert', label: 'Alerts' },
];

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RangeTopologyReplayPanel: React.FC<RangeTopologyReplayPanelProps> = ({
  nodes,
  events,
  startedAt,
  selectedNodeId,
  onSelectNode,
  title = 'Network Topology & Timeline',
  subtitle,
  defaultView = 'live',
  compact = false,
  showModeToggle = true,
}) => {
  const [viewMode, setViewMode] = useState<'live' | 'replay'>(defaultView);
  const [filter, setFilter] = useState<ReplayEventFilter>('all');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [frameIdx, setFrameIdx] = useState(0);

  const frames = useMemo(
    () => buildTimelineFrames(nodes, events, startedAt, filter),
    [nodes, events, startedAt, filter]
  );

  // Clamp frame index whenever events or filter change
  useEffect(() => {
    setFrameIdx((prev) => {
      if (frames.length === 0) return 0;
      if (viewMode === 'live') return frames.length - 1;
      return Math.min(prev, frames.length - 1);
    });
  }, [frames.length, viewMode]);

  // Playback timer
  useEffect(() => {
    if (!playing || viewMode !== 'replay' || frames.length <= 1) return;
    const intervalMs = speed === 2 ? 750 : 1400;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => {
        if (prev + 1 >= frames.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, speed, viewMode, frames.length]);

  const activeFrame =
    viewMode === 'replay' && frames.length > 0
      ? frames[Math.min(frameIdx, frames.length - 1)]
      : null;

  const getNodeOwner = (node: ClientRangeNode): CyberTeam =>
    activeFrame ? (activeFrame.nodeOwners[node.id] ?? node.owner) : node.owner;

  const getNodeHasAlert = (node: ClientRangeNode): boolean =>
    activeFrame
      ? activeFrame.alertNodeIds.includes(node.id)
      : Boolean(node.lastAlertAt);

  const getNodePatched = (node: ClientRangeNode): boolean =>
    activeFrame
      ? activeFrame.patchedNodeIds.includes(node.id)
      : node.patchedVulnCount > 0;

  const handleToggleMode = (nextMode: 'live' | 'replay') => {
    setViewMode(nextMode);
    if (nextMode === 'replay') {
      setFrameIdx(0);
    } else {
      setPlaying(false);
      setFrameIdx(Math.max(0, frames.length - 1));
    }
  };

  const handlePlayToggle = () => {
    if (frames.length === 0) return;
    if (viewMode !== 'replay') {
      setViewMode('replay');
      setFrameIdx(0);
      setPlaying(true);
      return;
    }
    if (!playing && frameIdx >= frames.length - 1) {
      setFrameIdx(0);
    }
    setPlaying((p) => !p);
  };

  const activeBeamSource =
    activeFrame?.sourceNodeId && activeFrame?.nodeId
      ? nodes.find((n) => n.id === activeFrame.sourceNodeId)
      : null;
  const activeBeamTarget = activeFrame?.nodeId
    ? nodes.find((n) => n.id === activeFrame.nodeId)
    : null;

  const blueCount = nodes.filter((n) => getNodeOwner(n) === 'blue').length;
  const redCount = nodes.length - blueCount;

  return (
    <div
      data-testid="topology-replay-panel"
      className="rounded-xl bg-[#0D1218] border border-[var(--cp-border)] p-3.5 sm:p-4 space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-[var(--cp-secondary)] shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">{title}</h3>
          </div>
          <p className="text-[11px] font-mono text-[var(--cp-muted)] tabular-nums mt-0.5">
            {subtitle ? `${subtitle} · ` : ''}
            <span className="text-sky-400">Blue {blueCount}</span>
            <span className="mx-1.5 opacity-40">/</span>
            <span className="text-rose-400">Red {redCount}</span>
            <span className="mx-1.5 opacity-40">·</span>
            <span>{frames.length} event{frames.length === 1 ? '' : 's'}</span>
          </p>
        </div>

        {showModeToggle && (
          <div
            role="tablist"
            aria-label="Topology view mode"
            className="inline-flex items-center rounded-lg bg-[#090D12] border border-[var(--cp-border)] p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'live'}
              data-testid="topology-mode-live"
              onClick={() => handleToggleMode('live')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'live'
                  ? 'bg-[#161E28] text-[#F8FAFC]'
                  : 'text-[var(--cp-muted)] hover:text-[#E2E8F0]'
              }`}
            >
              Live Map
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'replay'}
              data-testid="topology-mode-replay"
              onClick={() => handleToggleMode('replay')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                viewMode === 'replay'
                  ? 'bg-[#161E28] text-[#5EEAD4]'
                  : 'text-[var(--cp-muted)] hover:text-[#E2E8F0]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Timeline Replay</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive SVG Topology Graph */}
      <div className="relative rounded-lg bg-[#070B10] border border-[#1E293B] overflow-hidden">
        <svg
          viewBox="0 -2 100 68"
          preserveAspectRatio="xMidYMid meet"
          className={`w-full block ${compact ? 'h-[205px] sm:h-[240px]' : 'h-[235px] sm:h-[295px]'}`}
          role="img"
          aria-label="Interactive Cyber Range network topology"
        >
          {/* Subtle coordinate grid */}
          <defs>
            <pattern id="rangeGridPattern" width="8" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M 8 0 L 0 0 0 8"
                fill="none"
                stroke="#132030"
                strokeWidth="0.22"
              />
            </pattern>
            <marker
              id="beamArrowRed"
              markerWidth="3.5"
              markerHeight="3.5"
              refX="2.5"
              refY="1.75"
              orient="auto"
            >
              <polygon points="0 0, 3.5 1.75, 0 3.5" fill="#fb7185" />
            </marker>
            <marker
              id="beamArrowBlue"
              markerWidth="3.5"
              markerHeight="3.5"
              refX="2.5"
              refY="1.75"
              orient="auto"
            >
              <polygon points="0 0, 3.5 1.75, 0 3.5" fill="#38bdf8" />
            </marker>
          </defs>
          <rect x="0" y="0" width="100" height="62" fill="url(#rangeGridPattern)" />

          {/* Static Mesh Links */}
          {nodes.map((node) =>
            node.linksTo.map((targetId) => {
              if (node.id >= targetId) return null;
              const target = nodes.find((n) => n.id === targetId);
              if (!target) return null;
              const nOwner = getNodeOwner(node);
              const tOwner = getNodeOwner(target);
              const stroke =
                nOwner === 'red' && tOwner === 'red'
                  ? '#9f1239'
                  : nOwner === 'red' || tOwner === 'red'
                  ? '#b45309'
                  : '#1e3a5f';
              return (
                <line
                  key={`${node.id}-${targetId}`}
                  x1={node.x}
                  y1={node.y * 0.62}
                  x2={target.x}
                  y2={target.y * 0.62}
                  stroke={stroke}
                  strokeWidth={nOwner === tOwner ? '0.55' : '0.75'}
                  strokeDasharray={nOwner === tOwner ? undefined : '1.4 1.1'}
                />
              );
            })
          )}

          {/* Active Replay Event Vector Arc */}
          {activeBeamSource && activeBeamTarget && activeBeamSource.id !== activeBeamTarget.id && (
            <line
              x1={activeBeamSource.x}
              y1={activeBeamSource.y * 0.62}
              x2={activeBeamTarget.x}
              y2={activeBeamTarget.y * 0.62}
              stroke={activeFrame?.team === 'red' ? '#fb7185' : '#38bdf8'}
              strokeWidth="1.15"
              strokeDasharray="2 1"
              markerEnd={
                activeFrame?.team === 'red' ? 'url(#beamArrowRed)' : 'url(#beamArrowBlue)'
              }
            />
          )}

          {/* Nodes */}
          {nodes.map((node) => {
            const owner = getNodeOwner(node);
            const isSelected = selectedNodeId === node.id;
            const isFocusedEventNode = activeFrame?.nodeId === node.id;
            const hasAlert = getNodeHasAlert(node);
            const isPatched = getNodePatched(node);
            const cy = node.y * 0.62;
            const fill = owner === 'red' ? '#3f0e1c' : '#0b2239';
            const stroke = isSelected
              ? '#f8fafc'
              : isFocusedEventNode
              ? owner === 'red'
                ? '#fda4af'
                : '#7dd3fc'
              : owner === 'red'
              ? '#f43f5e'
              : '#38bdf8';

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.name} (${owner.toUpperCase()} team)`}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {hasAlert && (
                  <circle
                    cx={node.x}
                    cy={cy}
                    r="5.6"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="0.45"
                    strokeDasharray="1.2 0.9"
                  />
                )}
                {isSelected && (
                  <circle
                    cx={node.x}
                    cy={cy}
                    r="6.2"
                    fill="none"
                    stroke="#14b8a6"
                    strokeWidth="0.5"
                  />
                )}
                <circle
                  cx={node.x}
                  cy={cy}
                  r="4.1"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? '0.95' : '0.65'}
                />
                {/* IDS Shield Indicator */}
                {node.idsLevel > 0 && (
                  <circle
                    cx={node.x + 3.2}
                    cy={cy - 3.1}
                    r="1.45"
                    fill="#0f766e"
                    stroke="#5eead4"
                    strokeWidth="0.35"
                  />
                )}
                {/* Patched Check Dot */}
                {isPatched && (
                  <circle
                    cx={node.x - 3.2}
                    cy={cy - 3.1}
                    r="1.3"
                    fill="#065f46"
                    stroke="#34d399"
                    strokeWidth="0.35"
                  />
                )}
                <text
                  x={node.x}
                  y={cy + 0.9}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="2.35"
                  fontFamily="ui-monospace, monospace"
                  fontWeight="700"
                >
                  {owner === 'red' ? 'R' : 'B'}
                  {node.unknownVulnCount > 0 ? '?' : ''}
                </text>
                <text
                  x={node.x}
                  y={cy + 8.3}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="2.3"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                  fontWeight="600"
                >
                  {node.name.length > 14 ? `${node.name.slice(0, 12)}…` : node.name}
                </text>
              </g>
            );
          })}
        </svg>

        {activeFrame && (
          <div className="px-3 py-2 border-t border-[#1E293B] bg-[#0B1016]/95 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#E2E8F0] min-w-0 truncate">
              <span className="font-mono text-[#5EEAD4] tabular-nums mr-2">
                {formatElapsed(activeFrame.elapsedSec)}
              </span>
              {activeFrame.message}
            </span>
            <span className="font-mono text-[11px] text-[var(--cp-muted)] tabular-nums shrink-0">
              {frameIdx + 1}/{frames.length}
            </span>
          </div>
        )}
      </div>

      {/* Android Tap-Friendly Node Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {nodes.map((node) => {
          const owner = getNodeOwner(node);
          const isSelected = selectedNodeId === node.id;
          const isFocused = activeFrame?.nodeId === node.id;
          return (
            <button
              key={node.id}
              type="button"
              data-testid={`topo-node-card-${node.id}`}
              onClick={() => onSelectNode(node.id)}
              className={`min-w-0 w-full overflow-hidden min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors ${
                isSelected
                  ? 'bg-[#13202C] border-[#14B8A6] text-white'
                  : isFocused
                  ? 'bg-[#171E29] border-amber-500/60 text-slate-100'
                  : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <span className="text-xs font-semibold truncate min-w-0 flex-1">{node.name}</span>
                <span
                  className={`text-[10px] font-mono font-bold shrink-0 ${
                    owner === 'red' ? 'text-rose-400' : 'text-sky-400'
                  }`}
                >
                  {owner === 'red' ? 'RED' : 'BLUE'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono text-[var(--cp-muted)] mt-0.5 tabular-nums min-w-0">
                <span className="truncate min-w-0 flex-1">{node.ip}</span>
                {node.idsLevel > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-teal-400 shrink-0">
                    <Shield className="w-2.5 h-2.5" aria-hidden="true" />
                    T{node.idsLevel}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 truncate mt-0.5">{node.role}</p>
            </button>
          );
        })}
      </div>

      {/* Match Timeline Replay Bar */}
      {(viewMode === 'replay' || frames.length > 0) && (
        <div
          data-testid="replay-controls"
          className="rounded-lg bg-[#090D12] border border-[#1E293B] p-3 space-y-2.5 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Playback buttons (wraps cleanly on 390px Android screens) */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                aria-label="Jump to start"
                disabled={frames.length === 0}
                onClick={() => {
                  setViewMode('replay');
                  setPlaying(false);
                  setFrameIdx(0);
                }}
                className="min-w-[40px] min-h-[40px] rounded-md bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white disabled:opacity-40 inline-flex items-center justify-center"
              >
                <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Previous event"
                disabled={frames.length === 0 || (viewMode === 'replay' && frameIdx <= 0)}
                onClick={() => {
                  setViewMode('replay');
                  setPlaying(false);
                  setFrameIdx((prev) => Math.max(0, prev - 1));
                }}
                className="min-w-[40px] min-h-[40px] rounded-md bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white disabled:opacity-40 inline-flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="replay-play-btn"
                aria-label={playing ? 'Pause timeline replay' : 'Play timeline replay'}
                disabled={frames.length === 0}
                onClick={handlePlayToggle}
                className="min-w-[78px] min-h-[40px] px-3 rounded-md bg-[var(--cp-accent)] text-[var(--cp-accent-fg)] text-xs font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                {playing ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Next event"
                disabled={frames.length === 0 || frameIdx >= frames.length - 1}
                onClick={() => {
                  setViewMode('replay');
                  setPlaying(false);
                  setFrameIdx((prev) => Math.min(frames.length - 1, prev + 1));
                }}
                className="min-w-[40px] min-h-[40px] rounded-md bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white disabled:opacity-40 inline-flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Jump to end"
                disabled={frames.length === 0}
                onClick={() => {
                  setViewMode('replay');
                  setPlaying(false);
                  setFrameIdx(Math.max(0, frames.length - 1));
                }}
                className="min-w-[40px] min-h-[40px] rounded-md bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white disabled:opacity-40 inline-flex items-center justify-center"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Playback speed ${speed}x`}
                onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
                className="min-w-[42px] min-h-[40px] px-2 rounded-md bg-[#11161D] border border-[#24303D] text-xs font-mono text-[#5EEAD4] tabular-nums"
              >
                {speed}x
              </button>
              {viewMode === 'replay' && (
                <button
                  type="button"
                  aria-label="Return to live state"
                  onClick={() => handleToggleMode('live')}
                  className="min-w-[40px] min-h-[40px] px-2 rounded-md bg-[#11161D] border border-[#24303D] text-xs text-slate-300 hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Event Kind Filter */}
            <div className="flex items-center gap-1 overflow-x-auto">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`replay-filter-${opt.id}`}
                  onClick={() => {
                    setFilter(opt.id);
                    setPlaying(false);
                    setFrameIdx(0);
                    setViewMode('replay');
                  }}
                  className={`min-h-[36px] px-2.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                    filter === opt.id
                      ? 'bg-[#162332] border-[#14B8A6] text-[#5EEAD4]'
                      : 'bg-[#11161D] border-[#24303D] text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrubber Range */}
          {frames.length > 0 ? (
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-[var(--cp-muted)] tabular-nums w-11 shrink-0">
                {formatElapsed(frames[Math.min(frameIdx, frames.length - 1)]?.elapsedSec ?? 0)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, frames.length - 1)}
                value={Math.min(frameIdx, Math.max(0, frames.length - 1))}
                aria-label="Match timeline scrubber"
                data-testid="replay-scrubber"
                onChange={(e) => {
                  setViewMode('replay');
                  setPlaying(false);
                  setFrameIdx(Number(e.target.value));
                }}
                className="flex-1 accent-teal-400 h-2 cursor-pointer"
              />
              <span className="text-[11px] font-mono text-[var(--cp-muted)] tabular-nums w-11 text-right shrink-0">
                {formatElapsed(frames[frames.length - 1]?.elapsedSec ?? 0)}
              </span>
            </div>
          ) : (
            <p className="text-xs text-[var(--cp-muted)]">
              No {filter === 'all' ? '' : `${filter} `}events recorded yet — start a match or clear the filter to scrub history.
            </p>
          )}

          {/* Compact Chronological Event Rail (only expanded in replay mode) */}
          {viewMode === 'replay' && frames.length > 0 && (
            <div className="max-h-36 overflow-y-auto divide-y divide-[#1A2432] border-t border-[#1E293B] pt-1">
              {frames.map((fr, idx) => (
                <button
                  key={fr.eventId}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setFrameIdx(idx);
                    if (fr.nodeId) onSelectNode(fr.nodeId);
                  }}
                  className={`w-full text-left px-2 py-1.5 text-xs flex items-start gap-2 transition-colors ${
                    idx === frameIdx
                      ? 'bg-[#13202C] text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#5EEAD4] tabular-nums shrink-0 mt-0.5">
                    {formatElapsed(fr.elapsedSec)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{fr.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
