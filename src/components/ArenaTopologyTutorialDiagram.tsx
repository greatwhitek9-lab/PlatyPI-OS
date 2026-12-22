import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ExternalLink,
  Eye,
  Flag,
  Layers,
  Lock,
  Network,
  Radio,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Users,
  Wrench,
} from 'lucide-react';
import { RANGE_SCENARIOS, type RangeScenarioId } from '../utils/cyberRangeEngine';
import {
  buildTutorialTopology,
  type TopologyEdgeView,
  type TopologyNodeView,
  type TutorialMatchPhase,
  type TutorialTeamLens,
  type TutorialTopologyMode,
} from '../utils/tutorialTopologyLayout';

export interface ArenaTopologyTutorialDiagramProps {
  initialMode?: TutorialTopologyMode;
  onNavigateTab?: (tabId: string) => void;
}

const MODE_OPTIONS: Array<{
  id: TutorialTopologyMode;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: '6v6-sandbox', label: '6v6 Sandbox', sublabel: '5 Nodes + 12 Slots', icon: Network },
  { id: '6v6-real-lab', label: '6v6 Real-Machine', sublabel: '6 Beacons + VPN', icon: Server },
  { id: '1v1-pvp', label: '1v1 PvP Duel', sublabel: '3-Node Triangle', icon: Swords },
  { id: 'two-player-sandbox', label: '2-Player Wireless', sublabel: 'Consent + 5 Drills', icon: Users },
];

const PHASE_OPTIONS: Array<{ id: TutorialMatchPhase; label: string }> = [
  { id: 'initial', label: 'Initial Defense' },
  { id: 'contested', label: 'Mid-Match' },
  { id: 'red-push', label: 'Red Push' },
];

const LENS_OPTIONS: Array<{ id: TutorialTeamLens; label: string }> = [
  { id: 'all', label: 'All Flows' },
  { id: 'blue', label: 'Blue View' },
  { id: 'red', label: 'Red View' },
];

function getNodeBoxSize(kind: TopologyNodeView['kind'], mode: TutorialTopologyMode): { w: number; h: number; rx: number } {
  switch (kind) {
    case 'hub':
      return { w: 38, h: 9.6, rx: 1.9 };
    case 'gate':
      return { w: 36, h: 8.8, rx: 1.8 };
    case 'safety':
      return { w: 43, h: 9.2, rx: 1.8 };
    case 'real-host':
      return { w: 24.5, h: 11.4, rx: 1.8 };
    case 'target':
      return mode === '1v1-pvp' ? { w: 22.5, h: 10.8, rx: 1.9 } : { w: 19.6, h: 9.8, rx: 1.7 };
    case 'drill':
      return { w: 16.4, h: 9.2, rx: 1.6 };
    case 'blue-operator':
    case 'red-operator':
      if (mode === '6v6-sandbox') return { w: 12.6, h: 6.4, rx: 1.4 };
      if (mode === '6v6-real-lab') return { w: 17.5, h: 9.8, rx: 1.6 };
      return { w: 19.2, h: 11.8, rx: 1.8 };
    default:
      return { w: 16, h: 9, rx: 1.6 };
  }
}

function getNodeColors(node: TopologyNodeView, isSelected: boolean) {
  if (node.kind === 'hub') {
    return {
      fill: '#0D1F23',
      stroke: isSelected ? '#5EEAD4' : '#14B8A6',
      text: '#CCFBF1',
      sub: '#5EEAD4',
    };
  }
  if (node.kind === 'gate') {
    return {
      fill: node.owner === 'blue' ? '#0B2420' : '#171C24',
      stroke: isSelected ? '#5EEAD4' : node.owner === 'blue' ? '#14B8A6' : '#64748B',
      text: '#F8FAFC',
      sub: node.owner === 'blue' ? '#5EEAD4' : '#CBD5E1',
    };
  }
  if (node.kind === 'safety') {
    return {
      fill: node.alertActive ? '#34101B' : '#1B1416',
      stroke: isSelected ? '#FDA4AF' : node.alertActive ? '#F43F5E' : '#881337',
      text: '#FFE4E6',
      sub: '#FDA4AF',
    };
  }
  if (node.owner === 'blue') {
    return {
      fill: isSelected ? '#0C3152' : '#0B1F33',
      stroke: isSelected ? '#7DD3FC' : '#38BDF8',
      text: '#F0F9FF',
      sub: '#7DD3FC',
    };
  }
  if (node.owner === 'red') {
    return {
      fill: isSelected ? '#4B1223' : '#2D0D17',
      stroke: isSelected ? '#FDA4AF' : '#F43F5E',
      text: '#FFF1F2',
      sub: '#FDA4AF',
    };
  }
  return {
    fill: isSelected ? '#1E293B' : '#111822',
    stroke: isSelected ? '#5EEAD4' : '#475569',
    text: '#F1F5F9',
    sub: '#94A3B8',
  };
}

function getEdgeStyle(edge: TopologyEdgeView, emphasized: boolean, dimmed: boolean) {
  const opacity = dimmed ? 0.14 : emphasized ? 0.95 : edge.active ? 0.72 : 0.34;
  switch (edge.kind) {
    case 'attack':
      return { stroke: '#F43F5E', width: emphasized ? 0.65 : 0.42, dash: '1.6 1.2', opacity, marker: 'url(#topo-arrow-red)' };
    case 'defense':
      return { stroke: '#38BDF8', width: emphasized ? 0.62 : 0.4, dash: undefined, opacity, marker: 'url(#topo-arrow-blue)' };
    case 'heartbeat':
      return { stroke: '#34D399', width: emphasized ? 0.6 : 0.38, dash: '1.2 1.2', opacity, marker: 'url(#topo-arrow-emerald)' };
    case 'gate':
      return { stroke: '#14B8A6', width: emphasized ? 0.62 : 0.42, dash: '1.5 1', opacity, marker: 'url(#topo-arrow-teal)' };
    case 'safety':
      return { stroke: '#FB7185', width: emphasized ? 0.58 : 0.38, dash: '1 1', opacity, marker: undefined };
    default:
      return { stroke: emphasized ? '#5EEAD4' : '#334155', width: emphasized ? 0.58 : 0.38, dash: undefined, opacity: dimmed ? 0.2 : 0.85, marker: undefined };
  }
}

export const ArenaTopologyTutorialDiagram: React.FC<ArenaTopologyTutorialDiagramProps> = ({
  initialMode = '6v6-sandbox',
  onNavigateTab,
}) => {
  const [mode, setMode] = useState<TutorialTopologyMode>(initialMode);
  const [scenarioId, setScenarioId] = useState<RangeScenarioId>('outback-enterprise');
  const [phase, setPhase] = useState<TutorialMatchPhase>('contested');
  const [teamLens, setTeamLens] = useState<TutorialTeamLens>('all');
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string>('edge-gw');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const model = useMemo(
    () => buildTutorialTopology(mode, scenarioId, phase, teamLens),
    [mode, scenarioId, phase, teamLens]
  );

  // Keep selected node valid whenever mode or scenario changes
  useEffect(() => {
    if (!model.nodes.some((n) => n.id === selectedId)) {
      setSelectedId(model.defaultSelectedId);
    }
  }, [model, selectedId]);

  const selectedNode = useMemo(
    () => model.nodes.find((n) => n.id === selectedId) ?? model.nodes[0],
    [model, selectedId]
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, TopologyNodeView>();
    for (const n of model.nodes) map.set(n.id, n);
    return map;
  }, [model.nodes]);

  const visibleEdges = useMemo(() => {
    if (showVectors) return model.edges;
    return model.edges.filter((e) => e.kind === 'mesh' || e.kind === 'gate');
  }, [model.edges, showVectors]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    for (const e of visibleEdges) {
      if (e.from === selectedNode.id) set.add(e.to);
      if (e.to === selectedNode.id) set.add(e.from);
    }
    return set;
  }, [visibleEdges, selectedNode]);

  const counts = useMemo(() => {
    const scorable = model.nodes.filter((n) => n.kind === 'target' || n.kind === 'real-host' || n.kind === 'drill');
    return {
      blue: scorable.filter((n) => n.owner === 'blue').length,
      red: scorable.filter((n) => n.owner === 'red').length,
      total: scorable.length,
    };
  }, [model.nodes]);

  const showScenarioPicker = mode !== 'two-player-sandbox';

  return (
    <div
      data-testid="tutorial-topo-diagram"
      className="rounded-2xl border border-[#1E2E40] bg-gradient-to-b from-[#0A1118] to-[#070B10] p-4 sm:p-5 space-y-4 shadow-xl"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 border-b border-[#1A2636] pb-3.5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#5EEAD4]">
            <Network className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span>Interactive Node Placement &amp; Flow Map</span>
          </div>
          <h3 className="text-base sm:text-lg font-display font-bold text-[#F8FAFC]">
            {model.title}
          </h3>
          <p className="text-xs text-[#9FB0C3] leading-relaxed max-w-3xl">{model.subtitle}</p>
        </div>

        {/* Live Score Snapshot */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-950/30 px-3 py-1.5 text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
            <span className="text-sky-200 font-semibold">Blue {counts.blue}/{counts.total}</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/30 px-3 py-1.5 text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-rose-400" aria-hidden="true" />
            <span className="text-rose-200 font-semibold">Red {counts.red}/{counts.total}</span>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Select match topology mode"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2"
      >
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`tutorial-topo-mode-${opt.id}`}
              onClick={() => setMode(opt.id)}
              className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors ${
                active
                  ? 'bg-[#0F2A2A] border-[#14B8A6] text-[#F8FAFC]'
                  : 'bg-[#0B1017] border-[#223040] text-[#CBD5E1] hover:border-[#3A4D63] hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? 'text-[#5EEAD4]' : 'text-[#7A8FA6]'}`}
                aria-hidden={true}
              />
              <span className="min-w-0">
                <span className="block text-xs font-bold leading-tight truncate">{opt.label}</span>
                <span className="block text-[10px] font-mono text-[#8FA3B8] truncate">{opt.sublabel}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Controls Bar: Scenario + Phase + Team Lens + Vectors */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 rounded-xl border border-[#1B2635] bg-[#0B1118] p-2.5">
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto min-w-0">
          {showScenarioPicker && (
            <label className="inline-flex items-center gap-2 text-[11px] font-mono text-[#9FB0C3] max-w-full min-w-0">
              <Layers className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
              <span className="sr-only">Scenario blueprint</span>
              <select
                data-testid="tutorial-topo-scenario-select"
                value={scenarioId}
                onChange={(e) => setScenarioId(e.target.value as RangeScenarioId)}
                className="min-h-[38px] max-w-[calc(100vw-6rem)] sm:max-w-xs w-full min-w-0 rounded-lg border border-[#2C3C50] bg-[#070B10] px-2.5 py-1.5 text-xs font-sans font-medium text-[#F1F5F9] focus:outline-none focus:border-[#14B8A6]"
              >
                {RANGE_SCENARIOS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name} ({sc.defaultSubnet})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div
            role="group"
            aria-label="Match phase simulation"
            className="inline-flex rounded-lg border border-[#263547] bg-[#070B10] p-0.5"
          >
            {PHASE_OPTIONS.map((p) => {
              const active = phase === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`tutorial-topo-phase-${p.id}`}
                  aria-pressed={active}
                  onClick={() => setPhase(p.id)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#14B8A6] text-[#051412]'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showScenarioPicker && (
            <div
              role="group"
              aria-label="Team flow lens"
              className="inline-flex rounded-lg border border-[#263547] bg-[#070B10] p-0.5"
            >
              {LENS_OPTIONS.map((l) => {
                const active = teamLens === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    data-testid={`tutorial-topo-lens-${l.id}`}
                    aria-pressed={active}
                    onClick={() => setTeamLens(l.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      active
                        ? l.id === 'blue'
                          ? 'bg-sky-500 text-slate-950'
                          : l.id === 'red'
                            ? 'bg-rose-500 text-white'
                            : 'bg-[#263547] text-white'
                        : 'text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            data-testid="tutorial-topo-toggle-vectors"
            aria-pressed={showVectors}
            onClick={() => setShowVectors((v) => !v)}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              showVectors
                ? 'border-[#14B8A6]/60 bg-[#0B2A27] text-[#5EEAD4]'
                : 'border-[#263547] bg-[#070B10] text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showVectors ? 'Flows On' : 'Flows Off'}</span>
          </button>
        </div>
      </div>

      {/* Main Interactive SVG Canvas */}
      <div className="relative rounded-xl border border-[#1E2E40] bg-[#070B10] overflow-hidden">
        <svg
          viewBox={`0 0 ${model.viewBox.width} ${model.viewBox.height}`}
          role="img"
          aria-label={`Interactive network topology diagram for ${model.title}. Click or tab to nodes to inspect placements, IPs, and actions.`}
          className="w-full h-auto block"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <pattern id="topo-tut-grid" width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M 6 0 L 0 0 0 6" fill="none" stroke="#111D2B" strokeWidth="0.18" />
            </pattern>
            <marker id="topo-arrow-red" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E" />
            </marker>
            <marker id="topo-arrow-blue" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
            </marker>
            <marker id="topo-arrow-emerald" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34D399" />
            </marker>
            <marker id="topo-arrow-teal" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#14B8A6" />
            </marker>
          </defs>

          <rect x="0" y="0" width={model.viewBox.width} height={model.viewBox.height} fill="url(#topo-tut-grid)" />

          {/* Structural Zone Containers */}
          {mode === '6v6-sandbox' && (
            <g>
              <rect x="2" y="3" width="16" height="66" rx="2" fill="#061423" fillOpacity="0.65" stroke="#0EA5E9" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
              <text x="10" y="6.4" textAnchor="middle" fill="#7DD3FC" fontSize="2.1" fontWeight="700" fontFamily="monospace">BLUE (6)</text>

              <rect x="22" y="3" width="76" height="66" rx="2" fill="#0A131E" fillOpacity="0.55" stroke="#14B8A6" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.6 1.2" />
              <text x="60" y="6.4" textAnchor="middle" fill="#5EEAD4" fontSize="2.1" fontWeight="700" fontFamily="monospace">
                {model.subnetLabel.toUpperCase()} · 5-NODE SANDBOX MESH
              </text>

              <rect x="102" y="3" width="16" height="66" rx="2" fill="#210912" fillOpacity="0.65" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
              <text x="110" y="6.4" textAnchor="middle" fill="#FDA4AF" fontSize="2.1" fontWeight="700" fontFamily="monospace">RED (6)</text>
            </g>
          )}

          {mode === '6v6-real-lab' && (
            <g>
              <rect x="4" y="19" width="60" height="51" rx="2" fill="#071626" fillOpacity="0.55" stroke="#0EA5E9" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.5 1.1" />
              <text x="34" y="22.4" textAnchor="middle" fill="#7DD3FC" fontSize="1.9" fontWeight="700" fontFamily="monospace">
                BLUE HOSTS (6) · king.txt / flag.txt
              </text>

              <line x1="70" y1="19" x2="70" y2="70" stroke="#F59E0B" strokeWidth="0.45" strokeDasharray="1.8 1.2" strokeOpacity="0.7" />

              <rect x="75.5" y="19" width="42.5" height="51" rx="2" fill="#210912" fillOpacity="0.55" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.5 1.1" />
              <text x="96.7" y="22.4" textAnchor="middle" fill="#FDA4AF" fontSize="1.9" fontWeight="700" fontFamily="monospace">
                RED LAB MACHINES (6)
              </text>
            </g>
          )}

          {mode === '1v1-pvp' && (
            <g>
              <rect x="2" y="27" width="20" height="28" rx="2" fill="#061423" fillOpacity="0.65" stroke="#0EA5E9" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
              <text x="12" y="31.2" textAnchor="middle" fill="#7DD3FC" fontSize="2.05" fontWeight="700" fontFamily="monospace">BLUE SOLO</text>

              <rect x="26" y="8" width="68" height="56" rx="2.2" fill="#0A131E" fillOpacity="0.55" stroke="#14B8A6" strokeOpacity="0.38" strokeWidth="0.35" strokeDasharray="1.6 1.2" />
              <text x="60" y="11.8" textAnchor="middle" fill="#5EEAD4" fontSize="2.1" fontWeight="700" fontFamily="monospace">
                {model.subnetLabel.toUpperCase()} · 3-NODE DUEL TRIANGLE
              </text>

              <rect x="98" y="27" width="20" height="28" rx="2" fill="#210912" fillOpacity="0.65" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
              <text x="108" y="31.2" textAnchor="middle" fill="#FDA4AF" fontSize="2.05" fontWeight="700" fontFamily="monospace">RED SOLO</text>
            </g>
          )}

          {mode === 'two-player-sandbox' && (
            <g>
              <rect x="4" y="23" width="22" height="26" rx="2" fill="#061423" fillOpacity="0.6" stroke="#0EA5E9" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
              <rect x="30" y="21" width="60" height="33" rx="2.2" fill="#0A131E" fillOpacity="0.6" stroke="#14B8A6" strokeOpacity="0.4" strokeWidth="0.35" strokeDasharray="1.6 1.2" />
              <text x="60" y="24.5" textAnchor="middle" fill="#5EEAD4" fontSize="2.05" fontWeight="700" fontFamily="monospace">
                5 SYNTHETIC WIRELESS DRILLS (+32 XP)
              </text>
              <rect x="94" y="23" width="22" height="26" rx="2" fill="#210912" fillOpacity="0.6" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="0.35" strokeDasharray="1.4 1" />
            </g>
          )}

          {/* Edges / Connections */}
          <g>
            {visibleEdges.map((edge) => {
              const a = nodeMap.get(edge.from);
              const b = nodeMap.get(edge.to);
              if (!a || !b) return null;
              const emphasized = !!selectedNode && (edge.from === selectedNode.id || edge.to === selectedNode.id);
              const dimmed = !!selectedNode && !emphasized;
              const st = getEdgeStyle(edge, emphasized, dimmed);

              return (
                <line
                  key={edge.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={st.stroke}
                  strokeWidth={st.width}
                  strokeDasharray={st.dash}
                  strokeOpacity={st.opacity}
                  markerEnd={st.marker}
                />
              );
            })}
          </g>

          {/* Render LAN/VPN divider pill on top of horizontal edges so lines never cut across text */}
          {mode === '6v6-real-lab' && (
            <g>
              <rect x="64.9" y="43.2" width="10.2" height="6.8" rx="1.2" fill="#1A1205" stroke="#F59E0B" strokeWidth="0.4" />
              <text x="70" y="46.2" textAnchor="middle" fill="#FCD34D" fontSize="1.55" fontWeight="700" fontFamily="monospace">LAN / VPN</text>
              <text x="70" y="48.5" textAnchor="middle" fill="#FDE68A" fontSize="1.35" fontFamily="monospace">RFC1918</text>
            </g>
          )}

          {/* Interactive Nodes */}
          <g>
            {model.nodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const isNeighbor = connectedNodeIds.has(node.id);
              const { w, h, rx } = getNodeBoxSize(node.kind, mode);
              const colors = getNodeColors(node, isSelected);
              const isCompactOp = (node.kind === 'blue-operator' || node.kind === 'red-operator') && mode === '6v6-sandbox';

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`tutorial-topo-node-${node.id}`}
                  aria-label={`${node.label}, ${node.ip}, ${node.owner === 'neutral' ? 'shared' : node.owner + ' owned'}. Press Enter to inspect.`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                  style={{ cursor: 'pointer', outline: 'none' }}
                >
                  {/* Active IDS/Alert Outer Ring */}
                  {node.alertActive && (
                    <rect
                      x={node.x - w / 2 - 1.1}
                      y={node.y - h / 2 - 1.1}
                      width={w + 2.2}
                      height={h + 2.2}
                      rx={rx + 0.6}
                      fill="none"
                      stroke="#FBBF24"
                      strokeWidth="0.45"
                      strokeDasharray="1.2 0.8"
                    />
                  )}

                  {/* Selected Halo */}
                  {isSelected && (
                    <rect
                      x={node.x - w / 2 - 0.8}
                      y={node.y - h / 2 - 0.8}
                      width={w + 1.6}
                      height={h + 1.6}
                      rx={rx + 0.4}
                      fill="none"
                      stroke="#5EEAD4"
                      strokeWidth="0.55"
                      strokeOpacity="0.95"
                    />
                  )}

                  {/* Main Card */}
                  <rect
                    x={node.x - w / 2}
                    y={node.y - h / 2}
                    width={w}
                    height={h}
                    rx={rx}
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth={isSelected ? 0.6 : isNeighbor ? 0.45 : 0.34}
                  />

                  {/* Labels */}
                  {isCompactOp ? (
                    <text
                      x={node.x}
                      y={node.y + 0.9}
                      textAnchor="middle"
                      fill={colors.text}
                      fontSize="2.25"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {node.shortLabel}
                    </text>
                  ) : (
                    <>
                      <text
                        x={node.x}
                        y={node.y - (node.kind === 'hub' || node.kind === 'gate' || node.kind === 'safety' ? 0.5 : 1)}
                        textAnchor="middle"
                        fill={colors.text}
                        fontSize={
                          node.kind === 'hub'
                            ? 2.25
                            : node.kind === 'real-host'
                              ? 1.85
                              : node.kind === 'target'
                                ? mode === '1v1-pvp' ? 1.9 : 1.75
                                : node.kind === 'drill'
                                  ? 1.95
                                  : 2.0
                        }
                        fontWeight="700"
                        fontFamily="sans-serif"
                      >
                        {node.shortLabel}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + (node.kind === 'hub' || node.kind === 'gate' || node.kind === 'safety' ? 2.4 : 2.25)}
                        textAnchor="middle"
                        fill={colors.sub}
                        fontSize={node.kind === 'safety' ? 1.5 : 1.55}
                        fontFamily="monospace"
                      >
                        {node.kind === 'hub' ? 'Host :3000 (/ws + /api)' : node.ip}
                      </text>
                    </>
                  )}

                  {/* Status Dots on Target / Real Host Nodes */}
                  {(node.kind === 'target' || node.kind === 'real-host') && (
                    <>
                      {node.idsLevel > 0 && (
                        <circle cx={node.x - w / 2 + 1.5} cy={node.y - h / 2 + 1.5} r="0.95" fill="#14B8A6">
                          <title>IDS Level {node.idsLevel}</title>
                        </circle>
                      )}
                      {node.patched && (
                        <circle cx={node.x + w / 2 - 1.5} cy={node.y - h / 2 + 1.5} r="0.95" fill="#34D399">
                          <title>Patched &amp; Hardened</title>
                        </circle>
                      )}
                      {node.beaconActive && (
                        <circle cx={node.x + w / 2 - 1.5} cy={node.y + h / 2 - 1.5} r="0.85" fill="#FBBF24">
                          <title>5s Host Beacon Active</title>
                        </circle>
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Bottom Subtle Phase Caption */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#162230] bg-[#090E14] px-3 py-2 text-[11px] font-mono text-[#9FB0C3]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Phase: {model.phaseLabel}</span>
          </span>
          <span>Tap or click any node to inspect IP, role &amp; actions</span>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#9FB0C3]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#0B1F33] border border-sky-400" aria-hidden="true" />
          Blue Owned / Defend
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#2D0D17] border border-rose-400" aria-hidden="true" />
          Red Captured / Attack
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-400" aria-hidden="true" />
          IDS Tier 1–2
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
          Patched / 5s Heartbeat
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border border-dashed border-amber-400" aria-hidden="true" />
          Active Alert / Beacon
        </span>
      </div>

      {/* Selected Node Inspector + Takeaways */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Inspector Card */}
        {selectedNode && (
          <div
            data-testid="tutorial-topo-inspector"
            className="lg:col-span-2 rounded-xl border border-[#233245] bg-[#0B1118] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1B2635] pb-2.5">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4
                    data-testid="tutorial-topo-inspector-title"
                    className="text-sm font-bold text-[#F8FAFC]"
                  >
                    {selectedNode.label}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold uppercase ${
                      selectedNode.owner === 'blue'
                        ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                        : selectedNode.owner === 'red'
                          ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                          : 'bg-teal-500/15 border-teal-400/40 text-teal-300'
                    }`}
                  >
                    {selectedNode.owner === 'neutral' ? 'Shared / Gate' : `${selectedNode.owner} owned`}
                  </span>
                  {selectedNode.idsLevel > 0 && (
                    <span className="px-2 py-0.5 rounded border border-teal-400/40 bg-teal-500/15 text-teal-300 text-[10px] font-mono">
                      IDS T{selectedNode.idsLevel}
                    </span>
                  )}
                  {selectedNode.patched && (
                    <span className="px-2 py-0.5 rounded border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 text-[10px] font-mono inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      Patched
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-[#5EEAD4]">
                  {selectedNode.ip}
                  {selectedNode.exposedPorts ? ` · Ports: ${selectedNode.exposedPorts}` : ''}
                </div>
                <p className="text-xs text-[#9FB0C3]">{selectedNode.role}</p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#263547] bg-[#070B10] px-2.5 py-1 text-[11px] font-mono text-[#CBD5E1]">
                <Wrench className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                <span>{selectedNode.recommendedTool}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-sky-500/30 bg-[#081625] p-3 space-y-1">
                <div className="font-mono text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>BLUE / DEFENSE ACTION</span>
                </div>
                <p className="text-[#CBD5E1] leading-relaxed">{selectedNode.blueAction}</p>
              </div>

              <div className="rounded-lg border border-rose-500/30 bg-[#1B0C13] p-3 space-y-1">
                <div className="font-mono text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>RED / PRESSURE VECTOR</span>
                </div>
                <p className="text-[#CBD5E1] leading-relaxed">{selectedNode.redAction}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-2 rounded-lg border border-[#1E3333] bg-[#081414] px-3 py-2 text-xs text-[#CCFBF1]">
              {selectedNode.kind === 'gate' ? (
                <Lock className="w-3.5 h-3.5 text-[#5EEAD4] mt-0.5 shrink-0" aria-hidden="true" />
              ) : selectedNode.kind === 'safety' ? (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" aria-hidden="true" />
              ) : selectedNode.beaconActive ? (
                <Flag className="w-3.5 h-3.5 text-amber-300 mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <Radio className="w-3.5 h-3.5 text-[#5EEAD4] mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <span className="leading-relaxed">
                <strong>Placement Tip:</strong> {selectedNode.placementTip}
              </span>
            </div>
          </div>
        )}

        {/* Takeaways + Quick Jump */}
        <div className="rounded-xl border border-[#233245] bg-[#0B1118] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#5EEAD4]">
              Placement Takeaways
            </div>
            <ul className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed list-disc list-inside">
              {model.keyTakeaways.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>

          {onNavigateTab && (
            <button
              type="button"
              onClick={() =>
                onNavigateTab(mode === 'two-player-sandbox' ? 'akademia' : 'arena')
              }
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#14B8A6]/60 bg-[#0B2A27] hover:bg-[#14B8A6]/20 text-[#5EEAD4] text-xs font-semibold transition-colors"
            >
              <span>
                {mode === 'two-player-sandbox'
                  ? 'Launch 2-Player Sandbox'
                  : 'Try This Layout in Versus Arena'}
              </span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile & Keyboard Quick Node Picker Grid */}
      <div className="space-y-2 pt-1">
        <div className="text-[11px] font-mono text-[#8FA3B8]">
          Quick Select Node ({model.nodes.length} placed elements):
        </div>
        <div className="flex flex-wrap gap-1.5">
          {model.nodes.map((node) => {
            const active = selectedNode?.id === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedId(node.id)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                  active
                    ? 'bg-[#14B8A6] border-[#14B8A6] text-[#051412] font-bold'
                    : node.owner === 'blue'
                      ? 'bg-[#091826] border-sky-500/35 text-sky-200 hover:border-sky-400'
                      : node.owner === 'red'
                        ? 'bg-[#210B14] border-rose-500/35 text-rose-200 hover:border-rose-400'
                        : 'bg-[#0F1722] border-[#2C3C50] text-[#CBD5E1] hover:border-[#5EEAD4]'
                }`}
              >
                {node.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
