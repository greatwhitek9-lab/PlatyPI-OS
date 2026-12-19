/**
 * Pure engine for:
 *  1) Visual Network Topology Map & Match Timeline Replay reconstruction
 *  2) Offline/Solo AI Opponents & AI Squadmates for the 1v1-6v6 Versus Arena
 *  3) AI Rival / Co-op Bot decision helper for the 2-Player Practice Sandbox
 *
 * Reuses cyberRangeEngine.ts directly so AI matches follow identical rules,
 * fog-of-war, tools, vulnerabilities, and tiebreaker scoring as live rooms.
 */

import {
  addOrUpdateRoomPlayer,
  type ClientRangeNode,
  createCyberRangeRoom,
  type CyberTeam,
  executeRangeAction,
  generateScenarioNodes,
  getScenarioById,
  type PlayerOsPlatform,
  pushRoomEvent,
  type RangeActionType,
  type RangeFeedEvent,
  type RangeScenarioId,
  SECURITY_TOOL_CATALOG,
  type ServerCyberRangeRoom,
  startRangeMatch,
  type TeamSize,
} from './cyberRangeEngine';
import type { TrainingScenario } from './trainingArenaLogic';

export type AiDifficulty = 'rookie' | 'analyst' | 'operator';

export interface AiDifficultySpec {
  id: AiDifficulty;
  label: string;
  description: string;
  /** Minimum milliseconds between bot actions per team slot */
  actionIntervalMs: number;
  /** Probability [0..1] the bot picks the optimal tactical action */
  optimalMoveChance: number;
  /** Probability [0..1] the AI answers correctly in the 2P Sandbox duel */
  sandboxAccuracy: number;
  /** Max bots allowed to act during a single engine tick */
  maxMovesPerTick: number;
}

export const AI_DIFFICULTIES: Record<AiDifficulty, AiDifficultySpec> = {
  rookie: {
    id: 'rookie',
    label: 'Rookie Bot',
    description: 'Relaxed pacing with occasional suboptimal moves — great for learning topology & patching.',
    actionIntervalMs: 6500,
    optimalMoveChance: 0.55,
    sandboxAccuracy: 0.5,
    maxMovesPerTick: 1,
  },
  analyst: {
    id: 'analyst',
    label: 'Analyst Bot',
    description: 'Balanced tactical pressure that maps flaws, deploys IDS, and contests control consistently.',
    actionIntervalMs: 4200,
    optimalMoveChance: 0.8,
    sandboxAccuracy: 0.78,
    maxMovesPerTick: 2,
  },
  operator: {
    id: 'operator',
    label: 'Apex Operator',
    description: 'Aggressive squad-level AI that chains recon, specialty analysis, captures, and fast IR reclaims.',
    actionIntervalMs: 2800,
    optimalMoveChance: 0.96,
    sandboxAccuracy: 0.94,
    maxMovesPerTick: 3,
  },
};

export type ReplayEventFilter = 'all' | 'capture' | 'patch' | 'alert';

export interface TimelineFrame {
  index: number;
  eventId: string;
  timestampIso: string;
  elapsedSec: number;
  kind: RangeFeedEvent['kind'];
  team?: CyberTeam;
  actorCallsign?: string;
  nodeId?: string;
  sourceNodeId?: string;
  message: string;
  nodeOwners: Record<string, CyberTeam>;
  blueOwnedCount: number;
  redOwnedCount: number;
  totalNodes: number;
  alertNodeIds: string[];
  patchedNodeIds: string[];
}

const BLUE_BOT_CALLSIGNS = [
  'AI-BlueGum',
  'AI-Billabong',
  'AI-Kookaburra',
  'AI-Barrier',
  'AI-Sentinal',
  'AI-Nullarbor',
];

const RED_BOT_CALLSIGNS = [
  'AI-RedBack',
  'AI-Taipan',
  'AI-WedgeTail',
  'AI-FunnelWeb',
  'AI-BlackSwan',
  'AI-DingoSix',
];

const BOT_OS_POOL: PlayerOsPlatform[] = [
  'kali-linux',
  'parrot-os',
  'arch-blackarch',
  'windows-secops',
  'platypi-os',
];

export function isAiBotPlayerId(playerId: string): boolean {
  return playerId.startsWith('ai-bot-');
}

function pickToolForBot(team: CyberTeam, idx: number): string {
  const matching = SECURITY_TOOL_CATALOG.filter(
    (t) => t.teamAffinity === team || t.teamAffinity === 'both'
  );
  return matching[idx % matching.length]?.id ?? SECURITY_TOOL_CATALOG[0].id;
}

export interface CreateAiArenaOptions {
  roomCode?: string;
  scenarioId: RangeScenarioId;
  teamSize: TeamSize;
  durationSec: number;
  humanPlayerId: string;
  humanCallsign: string;
  humanTeam: CyberTeam;
  humanOs: PlayerOsPlatform;
  humanToolId: string;
  humanHostname: string;
  humanIp: string;
  difficulty: AiDifficulty;
  autoStart?: boolean;
  randomFn?: () => number;
}

export function createAiArenaSession(opts: CreateAiArenaOptions): ServerCyberRangeRoom {
  const scenario = getScenarioById(opts.scenarioId);
  const diff = AI_DIFFICULTIES[opts.difficulty];
  const code = (opts.roomCode || `AI-${opts.teamSize}V${opts.teamSize}`).toUpperCase();

  const room = createCyberRangeRoom({
    roomCode: code,
    name: `${scenario.name} vs ${diff.label}`,
    mode: 'sandbox-range',
    teamSize: opts.teamSize,
    scenarioId: opts.scenarioId,
    durationSec: opts.durationSec,
    randomFn: opts.randomFn,
  });

  // Add human operator first
  addOrUpdateRoomPlayer(room, {
    id: opts.humanPlayerId,
    callsign: opts.humanCallsign,
    team: opts.humanTeam,
    osPlatform: opts.humanOs,
    toolId: opts.humanToolId,
    machineHostname: opts.humanHostname,
    labIp: opts.humanIp,
  });

  // Fill allied AI bots (teamSize - 1) and full opposing AI squad (teamSize)
  const teams: CyberTeam[] = ['blue', 'red'];
  for (const side of teams) {
    const needed = side === opts.humanTeam ? Math.max(0, opts.teamSize - 1) : opts.teamSize;
    const names = side === 'blue' ? BLUE_BOT_CALLSIGNS : RED_BOT_CALLSIGNS;
    for (let i = 0; i < needed; i++) {
      const botId = `ai-bot-${side}-${i + 1}`;
      addOrUpdateRoomPlayer(room, {
        id: botId,
        callsign: names[i % names.length],
        team: side,
        osPlatform: BOT_OS_POOL[(i + (side === 'red' ? 2 : 0)) % BOT_OS_POOL.length],
        toolId: pickToolForBot(side, i),
        machineHostname: `ai-${side}-node-${i + 1}`,
        labIp: side === 'blue' ? `10.42.10.${10 + i}` : `10.42.20.${10 + i}`,
      });
    }
  }

  pushRoomEvent(room, {
    visibility: 'all',
    kind: 'system',
    message: `AI Versus Match ready (${opts.teamSize}v${opts.teamSize} · ${diff.label}). Human ${opts.humanCallsign} joined ${opts.humanTeam.toUpperCase()} Team.`,
  });

  if (opts.autoStart !== false) {
    startRangeMatch(room, opts.humanPlayerId, opts.randomFn);
  }

  return room;
}

interface BotCandidateMove {
  nodeId: string;
  action: RangeActionType;
  vulnId?: string;
  priority: number;
}

function chooseBlueBotMove(
  room: ServerCyberRangeRoom,
  optimal: boolean,
  randomFn: () => number
): BotCandidateMove | null {
  const candidates: BotCandidateMove[] = [];
  for (const node of room.nodes) {
    if (node.owner === 'red') {
      candidates.push({ nodeId: node.id, action: 'blue-reclaim', priority: 100 + node.blueReclaimProgress });
    }
    const discoveredUnpatched = node.vulnerabilities.find((v) => v.discoveredByBlue && !v.patched);
    if (discoveredUnpatched) {
      const sevBonus =
        discoveredUnpatched.severity === 'critical' ? 18 : discoveredUnpatched.severity === 'high' ? 10 : 4;
      candidates.push({
        nodeId: node.id,
        action: 'blue-patch',
        vulnId: discoveredUnpatched.id,
        priority: 82 + sevBonus,
      });
    }
    const hidden = node.vulnerabilities.find((v) => !v.discoveredByBlue && !v.patched);
    if (hidden) {
      candidates.push({ nodeId: node.id, action: 'blue-hunt', priority: 64 + (node.lastAlertAt ? 10 : 0) });
    }
    if (node.idsLevel < 2) {
      candidates.push({ nodeId: node.id, action: 'blue-ids', priority: 50 - node.idsLevel * 12 });
    }
    candidates.push({ nodeId: node.id, action: 'blue-hunt', priority: 20 });
  }
  if (candidates.length === 0) return null;
  if (!optimal) {
    return candidates[Math.floor(randomFn() * candidates.length) % candidates.length];
  }
  candidates.sort((a, b) => b.priority - a.priority);
  const topSlice = candidates.slice(0, Math.min(2, candidates.length));
  return topSlice[Math.floor(randomFn() * topSlice.length) % topSlice.length];
}

function chooseRedBotMove(
  room: ServerCyberRangeRoom,
  optimal: boolean,
  randomFn: () => number
): BotCandidateMove | null {
  const candidates: BotCandidateMove[] = [];
  for (const node of room.nodes) {
    if (node.owner === 'blue') {
      const validated = node.vulnerabilities.find(
        (v) => v.discoveredByRed && !v.patched && v.redValidationProgress >= 100
      );
      if (validated) {
        candidates.push({ nodeId: node.id, action: 'red-capture', priority: 105 });
      }
      const discovered = node.vulnerabilities.find(
        (v) => v.discoveredByRed && !v.patched && v.redValidationProgress < 100
      );
      if (discovered) {
        candidates.push({
          nodeId: node.id,
          action: 'red-analyze',
          vulnId: discovered.id,
          priority: 80 + discovered.redValidationProgress * 0.2,
        });
      }
      const hidden = node.vulnerabilities.find((v) => !v.discoveredByRed && !v.patched);
      if (hidden) {
        candidates.push({ nodeId: node.id, action: 'red-recon', priority: 60 });
      }
    } else if (node.redPersistence < 80) {
      candidates.push({ nodeId: node.id, action: 'red-fortify', priority: 55 - node.redPersistence * 0.2 });
    }
  }
  if (candidates.length === 0) return null;
  if (!optimal) {
    return candidates[Math.floor(randomFn() * candidates.length) % candidates.length];
  }
  candidates.sort((a, b) => b.priority - a.priority);
  const topSlice = candidates.slice(0, Math.min(2, candidates.length));
  return topSlice[Math.floor(randomFn() * topSlice.length) % topSlice.length];
}

export interface BotTickResult {
  executed: Array<{
    botId: string;
    callsign: string;
    team: CyberTeam;
    nodeId: string;
    action: RangeActionType;
    summary: string;
  }>;
}

export function runAiBotTick(
  room: ServerCyberRangeRoom,
  difficulty: AiDifficulty,
  nowMs = Date.now(),
  randomFn: () => number = Math.random
): BotTickResult {
  if (room.phase !== 'active' || room.mode !== 'sandbox-range') {
    return { executed: [] };
  }
  const spec = AI_DIFFICULTIES[difficulty];
  const readyBots = room.players.filter(
    (p) =>
      p.connected &&
      isAiBotPlayerId(p.id) &&
      (p.lastActionAt === 0 || nowMs - p.lastActionAt >= spec.actionIntervalMs)
  );
  if (readyBots.length === 0) return { executed: [] };

  // Shuffle so different squad bots take turns
  const ordered = [...readyBots].sort(() => randomFn() - 0.5).slice(0, spec.maxMovesPerTick);
  const executed: BotTickResult['executed'] = [];

  for (const bot of ordered) {
    const optimal = randomFn() <= spec.optimalMoveChance;
    const move =
      bot.team === 'blue'
        ? chooseBlueBotMove(room, optimal, randomFn)
        : chooseRedBotMove(room, optimal, randomFn);
    if (!move) continue;
    const res = executeRangeAction(room, {
      playerId: bot.id,
      nodeId: move.nodeId,
      action: move.action,
      vulnId: move.vulnId,
      nowMs,
    });
    if (res.ok) {
      executed.push({
        botId: bot.id,
        callsign: bot.callsign,
        team: bot.team,
        nodeId: move.nodeId,
        action: move.action,
        summary: res.summary || '',
      });
    }
  }
  return { executed };
}

/**
 * Picks an option for an AI opponent or co-op partner in the 2-Player Practice Sandbox.
 */
export function pickAiTrainingOption(
  scenario: TrainingScenario,
  difficulty: AiDifficulty,
  randomFn: () => number = Math.random
): string {
  const spec = AI_DIFFICULTIES[difficulty];
  const correctOpt = scenario.options.find((o) => o.isCorrect);
  const wrongOpts = scenario.options.filter((o) => !o.isCorrect);
  if (correctOpt && (randomFn() <= spec.sandboxAccuracy || wrongOpts.length === 0)) {
    return correctOpt.id;
  }
  if (wrongOpts.length > 0) {
    return wrongOpts[Math.floor(randomFn() * wrongOpts.length) % wrongOpts.length].id;
  }
  return scenario.options[0]?.id ?? '';
}

function inferOwnershipFromEvent(ev: RangeFeedEvent): CyberTeam | null {
  if (ev.kind !== 'capture') return null;
  if (ev.team === 'red' || ev.team === 'blue') return ev.team;
  const msg = ev.message.toUpperCase();
  if (msg.includes('RED') || msg.includes('CAPTURED')) return 'red';
  if (msg.includes('BLUE') || msg.includes('RECLAIM')) return 'blue';
  return null;
}

function findNeighborLinkSource(
  nodes: Array<{ id: string; linksTo: string[] }>,
  targetId: string | undefined,
  nodeOwners: Record<string, CyberTeam>,
  actorTeam: CyberTeam | undefined
): string | undefined {
  if (!targetId) return undefined;
  const target = nodes.find((n) => n.id === targetId);
  if (!target) return undefined;
  const preferred = target.linksTo.find((lid) =>
    actorTeam ? nodeOwners[lid] === actorTeam : true
  );
  return preferred ?? target.linksTo[0];
}

/**
 * Builds deterministic chronological timeline snapshots reconstructing historical
 * node ownership, alert markers, patch markers, and link arcs at every event step.
 */
export function buildTimelineFrames(
  nodes: Array<Pick<ClientRangeNode, 'id' | 'linksTo'>>,
  events: RangeFeedEvent[],
  startedAtIso: string | null,
  filter: ReplayEventFilter = 'all'
): TimelineFrame[] {
  const ordered = [...events].reverse();
  const baseMs = startedAtIso ? Date.parse(startedAtIso) : ordered[0] ? Date.parse(ordered[0].timestamp) : 0;
  const safeBaseMs = Number.isFinite(baseMs) ? baseMs : 0;

  const nodeOwners: Record<string, CyberTeam> = {};
  for (const n of nodes) {
    nodeOwners[n.id] = 'blue';
  }
  const alertSet = new Set<string>();
  const patchedSet = new Set<string>();

  const frames: TimelineFrame[] = [];

  for (const ev of ordered) {
    const ownerChange = inferOwnershipFromEvent(ev);
    const sourceNodeId = findNeighborLinkSource(nodes, ev.nodeId, nodeOwners, ev.team);
    if (ev.nodeId && ownerChange && nodeOwners[ev.nodeId]) {
      nodeOwners[ev.nodeId] = ownerChange;
      if (ownerChange === 'blue') {
        alertSet.delete(ev.nodeId);
      }
    }
    if (ev.nodeId && ev.kind === 'alert') {
      alertSet.add(ev.nodeId);
    }
    if (ev.nodeId && ev.kind === 'patch') {
      patchedSet.add(ev.nodeId);
      alertSet.delete(ev.nodeId);
    }

    const evMs = Date.parse(ev.timestamp);
    const elapsedSec = Number.isFinite(evMs) ? Math.max(0, Math.round((evMs - safeBaseMs) / 1000)) : 0;

    const ownerValues = Object.values(nodeOwners);
    const blueOwnedCount = ownerValues.filter((t) => t === 'blue').length;
    const redOwnedCount = ownerValues.filter((t) => t === 'red').length;

    const matchesFilter = filter === 'all' || ev.kind === filter;
    if (!matchesFilter) continue;

    frames.push({
      index: frames.length,
      eventId: ev.id,
      timestampIso: ev.timestamp,
      elapsedSec,
      kind: ev.kind,
      team: ev.team,
      actorCallsign: ev.actorCallsign,
      nodeId: ev.nodeId,
      sourceNodeId,
      message: ev.message,
      nodeOwners: { ...nodeOwners },
      blueOwnedCount,
      redOwnedCount,
      totalNodes: nodes.length,
      alertNodeIds: Array.from(alertSet),
      patchedNodeIds: Array.from(patchedSet),
    });
  }

  return frames;
}

export interface ScenarioPreviewBundle {
  nodes: ClientRangeNode[];
  events: RangeFeedEvent[];
  startedAt: string;
}

/**
 * Generates an instant preview topology + deterministic simulated match timeline
 * for any scenario so users can inspect maps and replay skirmishes offline.
 */
export function buildScenarioPreviewBundle(
  scenarioId: RangeScenarioId,
  teamSize: TeamSize = 6
): ScenarioPreviewBundle {
  const startMs = Date.UTC(2026, 11, 18, 12, 0, 0);
  const startIso = new Date(startMs).toISOString();

  // Deterministic pseudo-random generator (LCG)
  let seed = 1337 + scenarioId.length * 97 + teamSize * 13;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const serverNodes = generateScenarioNodes(scenarioId, rng, teamSize);
  const first = serverNodes[0];
  const second = serverNodes[1] ?? serverNodes[0];
  const third = serverNodes[2] ?? serverNodes[0];

  const ts = (offsetSec: number) => new Date(startMs + offsetSec * 1000).toISOString();

  const events: RangeFeedEvent[] = [
    {
      id: 'sim-evt-8',
      timestamp: ts(140),
      visibility: 'all',
      kind: 'system',
      message: `Replay Complete — Blue holds ${Math.max(1, serverNodes.length - 1)}/${serverNodes.length} hosts after IR containment.`,
    },
    {
      id: 'sim-evt-7',
      timestamp: ts(118),
      visibility: 'all',
      kind: 'capture',
      team: 'blue',
      actorCallsign: 'AI-BlueGum',
      nodeId: first.id,
      message: `BLUE RECLAIM! AI-BlueGum isolated persistence and reclaimed ${first.name}.`,
    },
    {
      id: 'sim-evt-6',
      timestamp: ts(94),
      visibility: 'all',
      kind: 'patch',
      team: 'blue',
      actorCallsign: 'AI-Billabong',
      nodeId: second.id,
      message: `AI-Billabong patched critical service exposure on ${second.name}.`,
    },
    {
      id: 'sim-evt-5',
      timestamp: ts(72),
      visibility: 'all',
      kind: 'capture',
      team: 'red',
      actorCallsign: 'AI-Taipan',
      nodeId: third.id,
      message: `NODE CAPTURED! AI-Taipan captured ${third.name} (${third.ip}).`,
    },
    {
      id: 'sim-evt-4',
      timestamp: ts(52),
      visibility: 'all',
      kind: 'alert',
      team: 'blue',
      actorCallsign: 'AI-RedBack',
      nodeId: second.id,
      message: `IDS Tier 1 Alert: Validation probes detected against ${second.name} (${second.ip}).`,
    },
    {
      id: 'sim-evt-3',
      timestamp: ts(30),
      visibility: 'all',
      kind: 'capture',
      team: 'red',
      actorCallsign: 'AI-RedBack',
      nodeId: first.id,
      message: `NODE CAPTURED! AI-RedBack captured ${first.name} (${first.ip}).`,
    },
    {
      id: 'sim-evt-2',
      timestamp: ts(12),
      visibility: 'all',
      kind: 'alert',
      team: 'blue',
      nodeId: first.id,
      message: `IDS Tier 1 Alert: Active service enumeration on ${first.name} (${first.ip}).`,
    },
    {
      id: 'sim-evt-1',
      timestamp: ts(0),
      visibility: 'all',
      kind: 'system',
      message: `${teamSize}v${teamSize} tactical skirmish initialized on ${getScenarioById(scenarioId).name}.`,
    },
  ];

  const clientNodes: ClientRangeNode[] = serverNodes.map((n) => ({
    id: n.id,
    name: n.name,
    role: n.role,
    ip: n.ip,
    x: n.x,
    y: n.y,
    linksTo: n.linksTo,
    owner: n.id === third.id ? 'red' : 'blue',
    isRealMachine: false,
    hostPlayerId: null,
    hostOs: null,
    exposedPorts: n.exposedPorts,
    lastHeartbeatAt: null,
    serviceHealth: 'online',
    ownerFlagPreview: null,
    agentSecretPreview: null,
    idsLevel: n.idsLevel,
    hardeningScore: n.hardeningScore,
    redPersistence: n.id === third.id ? 35 : 0,
    blueReclaimProgress: 0,
    unknownVulnCount: n.vulnerabilities.length,
    patchedVulnCount: 0,
    totalVulnCount: n.vulnerabilities.length,
    lastAlertAt: n.id === second.id ? ts(52) : null,
    lastAlertMessage: n.id === second.id ? 'IDS alert recorded during timeline preview.' : null,
    knownVulnerabilities: [],
  }));

  return { nodes: clientNodes, events, startedAt: startIso };
}
