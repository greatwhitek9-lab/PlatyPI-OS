import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Cpu,
  Download,
  Flag,
  Globe,
  HardDrive,
  Lock,
  LogOut,
  Monitor,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Terminal,
  Trophy,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import {
  ACTION_COOLDOWN_MS,
  type ArenaMode,
  buildHostBeaconScript,
  type ClientCyberRangeRoomView,
  type ClientRangeNode,
  type CyberTeam,
  executeRangeAction,
  getScenarioById,
  getToolById,
  isPrivateLabIp,
  OS_PLATFORM_CATALOG,
  type PlayerOsPlatform,
  projectRoomForPlayer,
  RANGE_SCENARIOS,
  type RangeActionType,
  type RangeScenarioId,
  type RoomDirectorySummary,
  SECURITY_TOOL_CATALOG,
  type ServerCyberRangeRoom,
  startRangeMatch,
  TEAM_SIZE_OPTIONS,
  type TeamSize,
  tickRangeMatchSecond,
} from '../utils/cyberRangeEngine';
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  buildScenarioPreviewBundle,
  createAiArenaSession,
  runAiBotTick,
} from '../utils/rangeTopologyReplay';
import { DEFAULT_ANDROID_SHARED_URL } from '../utils/androidPackagingLogic';
import { normalizeOnlineServerOrigin } from '../utils/hybridConnectivityEngine';
import { RangeTopologyReplayPanel } from './RangeTopologyReplayPanel';

interface CyberRangeMultiplayerLabProps {
  operatorCallsign?: string;
}

interface PrivateIpEntry {
  iface: string;
  ip: string;
}

interface HostHintInfo {
  hostname: string;
  platform: string;
  privateIps: PrivateIpEntry[];
}

const MATCH_DURATIONS = [
  { sec: 120, label: '2 min' },
  { sec: 300, label: '5 min' },
  { sec: 600, label: '10 min' },
  { sec: 900, label: '15 min' },
  { sec: 1800, label: '30 min' },
];

const CLIENT_ID_STORAGE_KEY = 'platypi_arena_player_id_v1';

function getOrCreatePlayerId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const fresh = `op-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return `op-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function formatTimer(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function osShortLabel(osId: PlayerOsPlatform | null | undefined): string {
  if (!osId) return 'Lab OS';
  return OS_PLATFORM_CATALOG.find((o) => o.id === osId)?.shortLabel ?? osId;
}

function buildWsUrl(): string {
  if (typeof window !== 'undefined') {
    const winObj = window as unknown as {
      __PLATYPI_ONLINE_BASE_URL__?: string;
      __PLATYPI_ONLINE_BAKED_ORIGIN__?: string;
    };
    const configured = normalizeOnlineServerOrigin(winObj.__PLATYPI_ONLINE_BASE_URL__ || '');
    if (configured) {
      return `${configured.replace(/^http/i, 'ws')}/ws/cyber-range`;
    }
    if (String(window.location?.protocol || '').toLowerCase() === 'file:') {
      const baked = normalizeOnlineServerOrigin(
        winObj.__PLATYPI_ONLINE_BAKED_ORIGIN__ || DEFAULT_ANDROID_SHARED_URL
      );
      if (baked) {
        return `${baked.replace(/^http/i, 'ws')}/ws/cyber-range`;
      }
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/cyber-range`;
}

export const CyberRangeMultiplayerLab: React.FC<CyberRangeMultiplayerLabProps> = ({
  operatorCallsign,
}) => {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());

  // Operator & local machine profile
  const [callsign, setCallsign] = useState<string>(() => (operatorCallsign?.trim() || 'PlatyOp'));
  const [team, setTeam] = useState<CyberTeam>('blue');
  const [osPlatform, setOsPlatform] = useState<PlayerOsPlatform>('kali-linux');
  const [toolId, setToolId] = useState<string>('nmap-wireshark');
  const [machineHostname, setMachineHostname] = useState<string>('kali-field-01');
  const [labIp, setLabIp] = useState<string>('10.42.0.15');

  // Room creation settings
  const [createMode, setCreateMode] = useState<ArenaMode>('real-machines');
  const [createTeamSize, setCreateTeamSize] = useState<TeamSize>(6);
  const [createScenarioId, setCreateScenarioId] = useState<RangeScenarioId>('outback-enterprise');
  const [createDurationSec, setCreateDurationSec] = useState<number>(600);
  const [createRoomName, setCreateRoomName] = useState<string>('');
  const [createSubnetHint, setCreateSubnetHint] = useState<string>('10.42.0.0/24');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');

  // Directory & host hints
  const [rooms, setRooms] = useState<RoomDirectorySummary[]>([]);
  const [hostHint, setHostHint] = useState<HostHintInfo>({
    hostname: '',
    platform: '',
    privateIps: [],
  });
  const [loadingRooms, setLoadingRooms] = useState<boolean>(false);
  const [creatingRoom, setCreatingRoom] = useState<boolean>(false);

  // Live connected WebSocket room state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomView, setRoomView] = useState<ClientCyberRangeRoomView | null>(null);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Offline / Local AI Versus Arena state (zero WebSocket required)
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('analyst');
  const [isAiMatch, setIsAiMatch] = useState<boolean>(false);
  const aiRoomRef = useRef<ServerCyberRangeRoom | null>(null);
  const [previewSelectedNodeId, setPreviewSelectedNodeId] = useState<string | null>(null);

  // Selected node & interaction controls
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number>(0);
  const [cooldownLeftMs, setCooldownLeftMs] = useState<number>(0);

  // Real-machine Blue enrollment form
  const [enrollHostname, setEnrollHostname] = useState<string>('blue-lab-01');
  const [enrollIp, setEnrollIp] = useState<string>('10.42.0.10');
  const [enrollRole, setEnrollRole] = useState<string>('Defending Linux / Windows Lab Host');
  const [enrollPorts, setEnrollPorts] = useState<string>('22, 80, 443, 8080');
  const [enrollConsent, setEnrollConsent] = useState<boolean>(false);

  // Real-machine Flag submission & Host Beacon preview
  const [flagInput, setFlagInput] = useState<string>('');
  const [flagToolNote, setFlagToolNote] = useState<string>('');
  const [beaconOs, setBeaconOs] = useState<'linux' | 'windows'>('linux');
  const [showBeaconDrawer, setShowBeaconDrawer] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Chat controls
  const [chatChannel, setChatChannel] = useState<'team' | 'all'>('team');
  const [chatInput, setChatInput] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const intentionalCloseRef = useRef<boolean>(false);

  // Keep latest profile values in a ref for clean reconnect joins
  const joinProfileRef = useRef({
    playerId,
    callsign,
    team,
    osPlatform,
    toolId,
    machineHostname,
    labIp,
  });
  useEffect(() => {
    joinProfileRef.current = {
      playerId,
      callsign,
      team,
      osPlatform,
      toolId,
      machineHostname,
      labIp,
    };
  }, [playerId, callsign, team, osPlatform, toolId, machineHostname, labIp]);

  const selectedScenario = useMemo(() => getScenarioById(createScenarioId), [createScenarioId]);

  const fetchRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/multiplayer/rooms', { cache: 'no-store' });
      const data = await res.json();
      if (data?.ok) {
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
        if (data.hostHint) {
          const normalizedIps: PrivateIpEntry[] = Array.isArray(data.hostHint.privateIps)
            ? data.hostHint.privateIps
                .map((entry: unknown): PrivateIpEntry | null => {
                  if (typeof entry === 'string') return { iface: 'lan', ip: entry };
                  if (entry && typeof entry === 'object' && typeof (entry as { ip?: unknown }).ip === 'string') {
                    return {
                      iface: String((entry as { iface?: unknown }).iface || 'lan'),
                      ip: String((entry as { ip: string }).ip),
                    };
                  }
                  return null;
                })
                .filter((x: PrivateIpEntry | null): x is PrivateIpEntry => x !== null && isPrivateLabIp(x.ip).valid)
            : [];
          setHostHint({
            hostname: String(data.hostHint.hostname || ''),
            platform: String(data.hostHint.platform || ''),
            privateIps: normalizedIps,
          });
          if (normalizedIps.length > 0) {
            const firstIp = normalizedIps[0].ip;
            setLabIp((prev) => (prev === '10.42.0.15' ? firstIp : prev));
            setEnrollIp((prev) => (prev === '10.42.0.10' ? firstIp : prev));
          }
          if (data.hostHint.hostname) {
            setMachineHostname((prev) => (prev === 'kali-field-01' ? data.hostHint.hostname : prev));
            setEnrollHostname((prev) => (prev === 'blue-lab-01' ? data.hostHint.hostname : prev));
          }
        }
      }
    } catch {
      // Transient fetch error ignored; user can hit refresh
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
    const poll = window.setInterval(() => {
      if (!activeRoomCode) fetchRooms();
    }, 8000);
    return () => window.clearInterval(poll);
  }, [fetchRooms, activeRoomCode]);

  // Cooldown ticker
  useEffect(() => {
    if (cooldownUntilMs <= Date.now()) {
      setCooldownLeftMs(0);
      return;
    }
    const id = window.setInterval(() => {
      const rem = Math.max(0, cooldownUntilMs - Date.now());
      setCooldownLeftMs(rem);
      if (rem <= 0) window.clearInterval(id);
    }, 100);
    return () => window.clearInterval(id);
  }, [cooldownUntilMs]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setBannerError('Connection to match server is reconnecting — try again in a moment.');
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const disconnectSocket = useCallback(() => {
    intentionalCloseRef.current = true;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setWsStatus('disconnected');
  }, []);

  const connectToRoom = useCallback(
    (code: string, teamOverride?: CyberTeam) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        setBannerError('Enter a valid room code (e.g. KOTH-A1B2).');
        return;
      }
      if (teamOverride) {
        setTeam(teamOverride);
        joinProfileRef.current = { ...joinProfileRef.current, team: teamOverride };
      }
      setBannerError(null);
      setBannerSuccess(null);
      setActiveRoomCode(normalized);
      intentionalCloseRef.current = false;

      const openSocket = () => {
        if (wsRef.current) {
          try {
            wsRef.current.close();
          } catch {
            // ignore
          }
        }
        setWsStatus('connecting');
        const ws = new WebSocket(buildWsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          setWsStatus('connected');
          const p = joinProfileRef.current;
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomCode: normalized,
              playerId: p.playerId,
              callsign: p.callsign,
              team: p.team,
              osPlatform: p.osPlatform,
              toolId: p.toolId,
              machineHostname: p.machineHostname,
              labIp: p.labIp,
            })
          );
          if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 20000);
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'room:state' && msg.room) {
              const view = msg.room as ClientCyberRangeRoomView;
              setRoomView(view);
              setSelectedNodeId((prev) => {
                if (prev && view.nodes.some((n) => n.id === prev)) return prev;
                return view.nodes[0]?.id ?? null;
              });
            } else if (msg.type === 'action:ok' && msg.message) {
              setBannerError(null);
              setBannerSuccess(String(msg.message));
            } else if (msg.type === 'error' && msg.error) {
              setBannerError(String(msg.error));
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (pingTimerRef.current) {
            window.clearInterval(pingTimerRef.current);
            pingTimerRef.current = null;
          }
          setWsStatus('disconnected');
          if (!intentionalCloseRef.current) {
            reconnectTimerRef.current = window.setTimeout(openSocket, 2500);
          }
        };

        ws.onerror = () => {
          // Handled cleanly by onclose auto-reconnect
        };
      };

      openSocket();
    },
    []
  );

  useEffect(() => {
    return () => {
      disconnectSocket();
    };
  }, [disconnectSocket]);

  // Local AI Match 1s simulation tick (timer + autonomous bot moves)
  useEffect(() => {
    if (!isAiMatch) return;
    const id = window.setInterval(() => {
      const room = aiRoomRef.current;
      if (!room || room.phase !== 'active') return;
      tickRangeMatchSecond(room);
      runAiBotTick(room, aiDifficulty, Date.now());
      setRoomView(projectRoomForPlayer(room, team, playerId));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isAiMatch, aiDifficulty, team, playerId]);

  const handleLaunchAiMatch = () => {
    disconnectSocket();
    setBannerError(null);
    const room = createAiArenaSession({
      scenarioId: createScenarioId,
      teamSize: createTeamSize,
      durationSec: createDurationSec,
      humanPlayerId: playerId,
      humanCallsign: callsign.trim() || 'PlatyOp',
      humanTeam: team,
      humanOs: osPlatform,
      humanToolId: toolId,
      humanHostname: machineHostname.trim() || 'platypi-local',
      humanIp: labIp.trim() || '10.42.0.15',
      difficulty: aiDifficulty,
      autoStart: true,
    });
    aiRoomRef.current = room;
    setIsAiMatch(true);
    setActiveRoomCode(room.roomCode);
    const projected = projectRoomForPlayer(room, team, playerId);
    setRoomView(projected);
    setSelectedNodeId(projected.nodes[0]?.id ?? null);
    setBannerSuccess(
      `Offline AI match live: ${createTeamSize}v${createTeamSize} vs ${AI_DIFFICULTIES[aiDifficulty].label}.`
    );
  };

  const handleLeaveRoom = () => {
    disconnectSocket();
    aiRoomRef.current = null;
    setIsAiMatch(false);
    setActiveRoomCode(null);
    setRoomView(null);
    setSelectedNodeId(null);
    setBannerError(null);
    setBannerSuccess(null);
    fetchRooms();
  };

  const handleCreateRoom = async () => {
    setBannerError(null);
    setBannerSuccess(null);
    setCreatingRoom(true);
    try {
      const res = await fetch('/api/multiplayer/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createRoomName.trim() || `${selectedScenario.name} (${createTeamSize}v${createTeamSize})`,
          mode: createMode,
          teamSize: createTeamSize,
          scenarioId: createScenarioId,
          labSubnetHint: createSubnetHint.trim() || selectedScenario.defaultSubnet,
          durationSec: createDurationSec,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.room?.roomCode) {
        setBannerError(data?.error || 'Could not create multiplayer room.');
        return;
      }
      connectToRoom(data.room.roomCode);
    } catch {
      setBannerError('Network error while creating multiplayer room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSelectScenario = (scenarioId: RangeScenarioId) => {
    setCreateScenarioId(scenarioId);
    const tpl = getScenarioById(scenarioId);
    setCreateSubnetHint(tpl.defaultSubnet);
  };

  const handleRegisterMachine = (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    const ipCheck = isPrivateLabIp(enrollIp);
    if (!ipCheck.valid) {
      setBannerError(ipCheck.error || 'Enter a private LAN/VPN IPv4 address.');
      return;
    }
    if (!enrollConsent) {
      setBannerError('Confirm that this is your authorized private lab machine before enrolling.');
      return;
    }
    sendWs({
      type: 'room:register-machine',
      hostname: enrollHostname,
      labIp: ipCheck.ip,
      osPlatform,
      role: enrollRole,
      exposedPorts: enrollPorts,
      consentConfirmed: true,
    });
  };

  const handleRangeAction = (action: RangeActionType, vulnId?: string) => {
    if (!selectedNodeId) return;
    if (cooldownLeftMs > 0) return;
    if (isAiMatch && aiRoomRef.current) {
      const room = aiRoomRef.current;
      const res = executeRangeAction(room, {
        playerId,
        nodeId: selectedNodeId,
        action,
        vulnId,
        nowMs: Date.now(),
      });
      if (!res.ok) {
        setBannerError(res.error || 'Action could not be completed.');
        return;
      }
      setBannerError(null);
      if (res.summary) setBannerSuccess(res.summary);
      setRoomView(projectRoomForPlayer(room, team, playerId));
      setCooldownUntilMs(Date.now() + ACTION_COOLDOWN_MS);
      setCooldownLeftMs(ACTION_COOLDOWN_MS);
      return;
    }
    const sent = sendWs({
      type: 'match:action',
      nodeId: selectedNodeId,
      action,
      vulnId,
    });
    if (sent) {
      setCooldownUntilMs(Date.now() + ACTION_COOLDOWN_MS);
      setCooldownLeftMs(ACTION_COOLDOWN_MS);
    }
  };

  const handleSubmitFlag = (e: React.FormEvent, explicitFlag?: string) => {
    e.preventDefault();
    if (!selectedNodeId) return;
    const value = (explicitFlag ?? flagInput).trim();
    if (!value) {
      setBannerError('Enter the ownership proof flag found on the target lab machine.');
      return;
    }
    const sent = sendWs({
      type: 'match:submit-flag',
      nodeId: selectedNodeId,
      submittedFlag: value,
      toolNote: flagToolNote.trim() || getToolById(toolId).name,
    });
    if (sent && !explicitFlag) {
      setFlagInput('');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    if (isAiMatch && aiRoomRef.current) {
      const room = aiRoomRef.current;
      room.chat.push({
        id: `chat-${Date.now()}`,
        timestamp: new Date().toISOString(),
        channel: chatChannel === 'all' ? 'all' : team,
        team,
        callsign: callsign.trim() || 'PlatyOp',
        text: chatInput.trim(),
      });
      setRoomView(projectRoomForPlayer(room, team, playerId));
      setChatInput('');
      return;
    }
    const sent = sendWs({
      type: 'chat:send',
      channel: chatChannel === 'all' ? 'all' : team,
      text: chatInput.trim(),
    });
    if (sent) setChatInput('');
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
    } catch {
      // Clipboard fallback omitted in restricted iframe
    }
  };

  const handleDownloadBeacon = (node: ClientRangeNode, scriptText: string, osKind: 'linux' | 'windows') => {
    const ext = osKind === 'windows' ? 'ps1' : 'sh';
    const blob = new Blob([scriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platypi-koth-agent-${node.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const myPlayer = useMemo(
    () => roomView?.players.find((p) => p.id === playerId) ?? null,
    [roomView, playerId]
  );

  const selectedNode = useMemo(
    () => roomView?.nodes.find((n) => n.id === selectedNodeId) ?? roomView?.nodes[0] ?? null,
    [roomView, selectedNodeId]
  );

  const activeScenarioInfo = useMemo(
    () => (roomView ? getScenarioById(roomView.scenarioId) : selectedScenario),
    [roomView, selectedScenario]
  );

  const selectedNodeBeaconScript = useMemo(() => {
    if (!roomView || !selectedNode || !selectedNode.ownerFlagPreview || !selectedNode.agentSecretPreview) {
      return '';
    }
    return buildHostBeaconScript({
      os: beaconOs,
      serverOrigin: window.location.origin,
      roomCode: roomView.roomCode,
      nodeId: selectedNode.id,
      agentSecret: selectedNode.agentSecretPreview,
      initialFlag: selectedNode.ownerFlagPreview,
    });
  }, [roomView, selectedNode, beaconOs]);

  const bluePlayers = useMemo(
    () => (roomView ? roomView.players.filter((p) => p.team === 'blue') : []),
    [roomView]
  );
  const redPlayers = useMemo(
    () => (roomView ? roomView.players.filter((p) => p.team === 'red') : []),
    [roomView]
  );

  const ipValidation = useMemo(() => isPrivateLabIp(labIp), [labIp]);
  const enrollIpValidation = useMemo(() => isPrivateLabIp(enrollIp), [enrollIp]);

  const scenarioPreview = useMemo(
    () => buildScenarioPreviewBundle(createScenarioId, createTeamSize),
    [createScenarioId, createTeamSize]
  );

  // -------------------------------------------------------------------------
  // RENDER: LOBBY & MATCHMAKING VIEW
  // -------------------------------------------------------------------------
  if (!activeRoomCode || !roomView) {
    return (
      <div className="space-y-6">
        {/* Top Hero Strip */}
        <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 md:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sky-400">
                <Swords className="w-4 h-4" />
                <span>Real Online Multiplayer · 1v1 to 6v6 Network Takeover</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                PlatyPi PvP Cyber Arena
              </h1>
              <p className="text-sm text-[var(--cp-muted)] max-w-3xl">
                Connect real online players from <span className="text-slate-200 font-medium">1v1 duels up to 6v6 squad battles</span> across 6 tactical scenarios. Defend or capture actual player machines over your private LAN/WireGuard VPN using Kali, Parrot, Arch, Windows, or PlatyPiOS—or launch an instant sandboxed practice range. Whoever owns the network at <span className="font-mono text-amber-300">00:00</span> wins.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] px-3.5 py-2.5 text-xs">
                <div className="text-[var(--cp-muted)] uppercase tracking-wider text-[10px]">Match Formats</div>
                <div className="font-mono font-semibold text-white mt-0.5">1v1 · 2v2 · 3v3 · 4v4 · 5v5 · 6v6</div>
              </div>
              <div className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] px-3.5 py-2.5 text-xs">
                <div className="text-[var(--cp-muted)] uppercase tracking-wider text-[10px]">Active Scenarios</div>
                <div className="font-mono font-semibold text-emerald-400 mt-0.5">{RANGE_SCENARIOS.length} Network Maps</div>
              </div>
            </div>
          </div>

          {bannerError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-sm text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{bannerError}</span>
            </div>
          )}
        </section>

        {/* Main 2-Column Lobby Workbench */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Operator Loadout + Create Room */}
          <div className="xl:col-span-5 space-y-6">
            {/* 1. Operator & Machine Loadout */}
            <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-sky-400" />
                  Your Machine &amp; Operator Loadout
                </h2>
                <span className="text-xs font-mono text-[var(--cp-muted)]">Real OS Sync</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Operator Callsign</span>
                  <input
                    type="text"
                    value={callsign}
                    onChange={(e) => setCallsign(e.target.value)}
                    maxLength={24}
                    placeholder="e.g. GhostDingo"
                    className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs font-medium text-slate-300">Side</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTeam('blue')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                        team === 'blue'
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      Blue Defend
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeam('red')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                        team === 'red'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      Red Attack
                    </button>
                  </div>
                </div>
              </div>

              {/* OS Platform Selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Host Operating System</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {OS_PLATFORM_CATALOG.map((osItem) => {
                    const active = osPlatform === osItem.id;
                    return (
                      <button
                        key={osItem.id}
                        type="button"
                        onClick={() => setOsPlatform(osItem.id)}
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-teal-400 bg-teal-500/15 text-white font-semibold'
                            : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {osItem.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real-World Toolkit */}
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-300">
                  Equipped Security Suite (Metasploit, John, Ghidra, IDS...)
                </span>
                <select
                  value={toolId}
                  onChange={(e) => setToolId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                >
                  {SECURITY_TOOL_CATALOG.map((tool) => (
                    <option key={tool.id} value={tool.id}>
                      {tool.name} — {tool.bonusLabel}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--cp-muted)]">{getToolById(toolId).tagline}</p>
              </label>

              {/* Machine Hostname & Private Lab IP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[var(--cp-border)]">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Your Machine Hostname</span>
                  <input
                    type="text"
                    value={machineHostname}
                    onChange={(e) => setMachineHostname(e.target.value)}
                    placeholder="kali-laptop-01"
                    className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Private LAN / VPN IP</span>
                  <input
                    type="text"
                    value={labIp}
                    onChange={(e) => setLabIp(e.target.value)}
                    placeholder="10.42.0.15"
                    className={`w-full rounded-lg border bg-[#0B1016] px-3 py-2 text-xs font-mono text-white focus:outline-none ${
                      labIp && !ipValidation.valid
                        ? 'border-rose-500 focus:border-rose-400'
                        : 'border-[var(--cp-border)] focus:border-sky-500'
                    }`}
                  />
                </label>
              </div>
              {labIp && !ipValidation.valid && (
                <p className="text-[11px] text-rose-300">{ipValidation.error}</p>
              )}
              {hostHint.privateIps.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--cp-muted)]">
                  <span>Detected LAN IPs:</span>
                  {hostHint.privateIps.map((entry) => (
                    <button
                      key={`${entry.iface}-${entry.ip}`}
                      type="button"
                      onClick={() => {
                        setLabIp(entry.ip);
                        setEnrollIp(entry.ip);
                      }}
                      className="rounded border border-[var(--cp-border)] bg-[#0B1016] px-2 py-0.5 font-mono text-sky-300 hover:border-sky-400"
                    >
                      {entry.iface}: {entry.ip}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Create New Match Room */}
            <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Server className="w-4 h-4 text-emerald-400" />
                  Host a New Match Room
                </h2>
                <span className="text-xs font-mono text-emerald-300">
                  {createTeamSize}v{createTeamSize} · {Math.round(createDurationSec / 60)}m
                </span>
              </div>

              {/* Arena Mode Switch */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCreateMode('real-machines')}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    createMode === 'real-machines'
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                    Real-Machine Lab
                  </div>
                  <div className="text-[11px] text-[var(--cp-muted)] mt-1">
                    Actual player PCs on private LAN / WireGuard VPN + Host Beacon
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode('sandbox-range')}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    createMode === 'sandbox-range'
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-sky-400" />
                    Sandboxed Range
                  </div>
                  <div className="text-[11px] text-[var(--cp-muted)] mt-1">
                    Instant browser-ready network with hidden unknown flaws
                  </div>
                </button>
              </div>

              {/* Team Size Selector: 1v1 to 6v6 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Match Format (Players per Side)</span>
                  <span className="text-[11px] text-[var(--cp-muted)]">
                    {TEAM_SIZE_OPTIONS.find((t) => t.size === createTeamSize)?.title}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {TEAM_SIZE_OPTIONS.map((opt) => {
                    const active = createTeamSize === opt.size;
                    return (
                      <button
                        key={opt.size}
                        type="button"
                        data-testid={`team-size-${opt.label}`}
                        onClick={() => setCreateTeamSize(opt.size)}
                        className={`rounded-lg border py-2 text-xs font-mono font-bold transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[var(--cp-muted)]">
                  {TEAM_SIZE_OPTIONS.find((t) => t.size === createTeamSize)?.description}
                </p>
              </div>

              {/* Match Timer */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Match Countdown Timer</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {MATCH_DURATIONS.map((d) => (
                    <button
                      key={d.sec}
                      type="button"
                      onClick={() => setCreateDurationSec(d.sec)}
                      className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                        createDurationSec === d.sec
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-400 hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Room Name & Lab Subnet */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Room Name (Optional)</span>
                  <input
                    type="text"
                    value={createRoomName}
                    onChange={(e) => setCreateRoomName(e.target.value)}
                    placeholder={`${selectedScenario.name} (${createTeamSize}v${createTeamSize})`}
                    className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Private Lab Subnet</span>
                  <input
                    type="text"
                    value={createSubnetHint}
                    onChange={(e) => setCreateSubnetHint(e.target.value)}
                    placeholder={selectedScenario.defaultSubnet}
                    className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              {/* Instant Offline AI Versus Arena Launcher (Zero WebSocket / Second Device Needed) */}
              <div className="rounded-xl border border-teal-500/35 bg-[#081518] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-teal-200 flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
                      Solo / Squad vs AI Bots (Offline Ready)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {AI_DIFFICULTIES[aiDifficulty].description}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['rookie', 'analyst', 'operator'] as AiDifficulty[]).map((diffId) => {
                    const spec = AI_DIFFICULTIES[diffId];
                    const active = aiDifficulty === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        data-testid={`ai-diff-${diffId}`}
                        onClick={() => setAiDifficulty(diffId)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-teal-500/20 border-teal-400 text-teal-100'
                            : 'bg-[#0B1016] border-[var(--cp-border)] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {spec.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  data-testid="launch-ai-arena-btn"
                  onClick={handleLaunchAiMatch}
                  className="w-full min-h-[44px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm py-2.5 px-4 transition-colors flex items-center justify-center gap-2"
                >
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  Play {createTeamSize}v{createTeamSize} vs {AI_DIFFICULTIES[aiDifficulty].label}
                </button>
              </div>

              <button
                type="button"
                data-testid="create-arena-room-btn"
                onClick={handleCreateRoom}
                disabled={creatingRoom}
                className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm py-3 px-4 transition-colors flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" />
                {creatingRoom
                  ? 'Provisioning Room...'
                  : `Host Online ${createTeamSize}v${createTeamSize} ${createMode === 'real-machines' ? 'Real-Machine' : 'Sandbox'} Room`}
              </button>
            </section>
          </div>

          {/* RIGHT COLUMN: 6 Scenarios + Live Rooms Directory */}
          <div className="xl:col-span-7 space-y-6">
            {/* Scenario Picker Grid */}
            <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-amber-400" />
                    Choose Mission Scenario ({RANGE_SCENARIOS.length} Playable Maps)
                  </h2>
                  <p className="text-xs text-[var(--cp-muted)] mt-0.5">
                    Selects the network blueprint, private lab subnet, and seeded unknown flaws.
                  </p>
                </div>
                <span className="text-xs font-mono text-amber-300">{selectedScenario.defaultSubnet}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {RANGE_SCENARIOS.map((sc) => {
                  const active = sc.id === createScenarioId;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      data-testid={`scenario-card-${sc.id}`}
                      onClick={() => handleSelectScenario(sc.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/30'
                          : 'border-[var(--cp-border)] bg-[#0B1016] hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-white leading-snug">{sc.name}</span>
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                            sc.difficulty === 'Hardcore'
                              ? 'border-rose-500/40 text-rose-300 bg-rose-950/30'
                              : sc.difficulty === 'Advanced'
                              ? 'border-amber-500/40 text-amber-300 bg-amber-950/30'
                              : 'border-emerald-500/40 text-emerald-300 bg-emerald-950/30'
                          }`}
                        >
                          {sc.difficulty}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--cp-muted)] mt-1.5 line-clamp-2">{sc.subtitle}</p>
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                        <span className="shrink-0">{sc.defaultSubnet}</span>
                        <span className="truncate text-right">{sc.recommendedTools.slice(0, 2).join(' · ')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Scenario Briefing */}
              <div className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-slate-200 font-semibold">
                  <span>Mission Briefing · {selectedScenario.name}</span>
                  <span className="font-mono text-[11px] text-sky-400">
                    {createTeamSize === 1 && createMode === 'sandbox-range' ? '3-Node 1v1 Duel Map' : '5-Node Network Topology'}
                  </span>
                </div>
                <p className="text-[var(--cp-muted)] leading-relaxed">{selectedScenario.realLabBriefing}</p>
              </div>

              {/* Interactive Scenario Topology Preview & Simulated Skirmish Replay */}
              <RangeTopologyReplayPanel
                nodes={scenarioPreview.nodes}
                events={scenarioPreview.events}
                startedAt={scenarioPreview.startedAt}
                selectedNodeId={previewSelectedNodeId ?? scenarioPreview.nodes[0]?.id ?? null}
                onSelectNode={setPreviewSelectedNodeId}
                title={`Topology Preview · ${selectedScenario.name}`}
                subtitle={`${createTeamSize}v${createTeamSize} Skirmish Replay`}
                defaultView="replay"
                compact
              />
            </section>

            {/* Join by Code & Live Online Rooms Directory */}
            <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-sky-400" />
                  Live Online Rooms Directory
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="KOTH-XXXX"
                    className="w-32 rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-1.5 text-xs font-mono uppercase text-white focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => connectToRoom(joinCodeInput)}
                    className="rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs px-3 py-1.5 transition-colors"
                  >
                    Join Code
                  </button>
                  <button
                    type="button"
                    onClick={fetchRooms}
                    aria-label="Refresh rooms"
                    className="rounded-lg border border-[var(--cp-border)] bg-[#0B1016] p-1.5 text-slate-300 hover:text-white"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {rooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--cp-border)] bg-[#0B1016] p-6 text-center space-y-1.5">
                  <p className="text-sm font-medium text-slate-200">No active multiplayer rooms right now</p>
                  <p className="text-xs text-[var(--cp-muted)]">
                    Launch a 1v1–6v6 room on the left and share the generated room code with your friends on Kali, Parrot, Arch, Windows, or PlatyPiOS.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rooms.map((r) => {
                    const sc = getScenarioById(r.scenarioId);
                    const fmt = `${r.teamSize}v${r.teamSize}`;
                    return (
                      <div
                        key={r.roomCode}
                        className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-amber-300">{r.roomCode}</span>
                            <span className="text-sm font-semibold text-white truncate">{r.name}</span>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-[var(--cp-border)] text-slate-300">
                              {fmt}
                            </span>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-[var(--cp-border)] text-emerald-300">
                              {r.mode === 'real-machines' ? 'Real PCs' : 'Sandbox'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--cp-muted)]">
                            <span>{sc.name}</span>
                            <span className="font-mono text-sky-300">
                              Blue {r.bluePlayers}/{r.maxPerTeam}
                            </span>
                            <span className="font-mono text-rose-300">
                              Red {r.redPlayers}/{r.maxPerTeam}
                            </span>
                            <span className="font-mono">
                              {r.phase === 'active'
                                ? `LIVE ${formatTimer(r.remainingSec)}`
                                : r.phase === 'finished'
                                ? 'Finished'
                                : `Lobby (${Math.round(r.durationSec / 60)}m)`}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={r.bluePlayers >= r.maxPerTeam}
                            onClick={() => connectToRoom(r.roomCode, 'blue')}
                            className="rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 text-sky-200 text-xs font-semibold px-3 py-1.5"
                          >
                            Join Blue
                          </button>
                          <button
                            type="button"
                            disabled={r.redPlayers >= r.maxPerTeam}
                            onClick={() => connectToRoom(r.roomCode, 'red')}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-200 text-xs font-semibold px-3 py-1.5"
                          >
                            Join Red
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // RENDER: LIVE CONNECTED MULTIPLAYER ARENA
  // -------------------------------------------------------------------------
  const totalNodes = Math.max(1, roomView.totalNodeCount);
  const bluePct = Math.round((roomView.blueOwnedCount / totalNodes) * 100);
  const redPct = 100 - bluePct;
  const formatLabel = `${roomView.teamSize}v${roomView.teamSize}`;
  const isRealMode = roomView.mode === 'real-machines';
  const myTeam: CyberTeam = myPlayer?.team ?? team;

  return (
    <div className="space-y-5">
      {/* TOP SCOREBOARD HUD */}
      <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Room identity */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase px-2 py-0.5 rounded border ${
                  isAiMatch
                    ? 'border-teal-500/45 bg-teal-500/10 text-teal-200'
                    : wsStatus === 'connected'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                <Wifi className="w-3 h-3" />
                {isAiMatch
                  ? `Local AI · ${AI_DIFFICULTIES[aiDifficulty].label}`
                  : wsStatus === 'connected'
                  ? 'Live WS Sync'
                  : 'Reconnecting'}
              </span>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-200">
                {formatLabel}
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--cp-border)] text-slate-300">
                {isRealMode ? 'Real-Machine Lab' : 'Sandboxed Range'}
              </span>
              <button
                type="button"
                onClick={() => handleCopyText('roomCode', roomView.roomCode)}
                className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--cp-border)] bg-[#0B1016] text-sky-300 hover:border-sky-400"
              >
                {copiedKey === 'roomCode' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                {roomView.roomCode}
              </button>
            </div>
            <h1 className="text-xl font-bold text-white">{roomView.name}</h1>
            <p className="text-xs text-[var(--cp-muted)]">
              Scenario: <span className="text-slate-200">{activeScenarioInfo.name}</span> · Subnet:{' '}
              <span className="font-mono text-slate-300">{roomView.labSubnetHint}</span>
            </p>
          </div>

          {/* Center Big Timer + Ownership Score */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] px-4 py-2 text-center min-w-[120px]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--cp-muted)] flex items-center justify-center gap-1">
                <Clock className="w-3 h-3" />
                {roomView.phase === 'active'
                  ? 'Time Left'
                  : roomView.phase === 'finished'
                  ? 'Match Ended'
                  : 'Ready Timer'}
              </div>
              <div
                data-testid="arena-match-timer"
                className={`text-2xl font-mono font-bold tracking-wider ${
                  roomView.phase === 'active' && roomView.remainingSec <= 60
                    ? 'text-rose-400'
                    : 'text-white'
                }`}
              >
                {formatTimer(roomView.remainingSec)}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {roomView.phase !== 'active' && (
                <button
                  type="button"
                  data-testid="start-arena-match-btn"
                  onClick={() => {
                    if (isAiMatch && aiRoomRef.current) {
                      const room = aiRoomRef.current;
                      startRangeMatch(room, playerId);
                      setRoomView(projectRoomForPlayer(room, team, playerId));
                      setBannerSuccess('AI match started — bots are active!');
                    } else {
                      sendWs({ type: 'match:start' });
                    }
                  }}
                  className="min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 py-2.5 flex items-center gap-1.5 transition-colors"
                >
                  {roomView.phase === 'finished' ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      Start Rematch
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Start Match
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] hover:border-rose-400/60 text-slate-300 hover:text-rose-200 text-xs font-semibold px-3 py-2.5 flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Leave
              </button>
            </div>
          </div>
        </div>

        {/* Network Ownership Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-sky-300 font-semibold">
              BLUE TEAM: {roomView.blueOwnedCount}/{roomView.totalNodeCount} Machines ({roomView.blueControlSeconds}s held)
            </span>
            <span className="text-rose-300 font-semibold">
              RED TEAM: {roomView.redOwnedCount}/{roomView.totalNodeCount} Machines ({roomView.redControlSeconds}s held)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#0B1016] border border-[var(--cp-border)] flex">
            <div
              className="bg-sky-500 transition-all duration-300"
              style={{ width: `${roomView.totalNodeCount === 0 ? 50 : bluePct}%` }}
            />
            <div
              className="bg-rose-500 transition-all duration-300"
              style={{ width: `${roomView.totalNodeCount === 0 ? 50 : redPct}%` }}
            />
          </div>
        </div>

        {/* Match Winner Banner */}
        {roomView.phase === 'finished' && (
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              roomView.winner === 'blue'
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-100'
                : roomView.winner === 'red'
                ? 'border-rose-400/50 bg-rose-500/15 text-rose-100'
                : 'border-amber-400/50 bg-amber-500/15 text-amber-100'
            }`}
          >
            <div className="flex items-center gap-3">
              <Trophy className="w-6 h-6 shrink-0" />
              <div>
                <div className="text-sm font-bold uppercase tracking-wider">
                  {roomView.winner === 'blue'
                    ? 'Blue Team Victory — Network Defended'
                    : roomView.winner === 'red'
                    ? 'Red Team Victory — Network Taken Over'
                    : 'Match Draw'}
                </div>
                <div className="text-xs opacity-90">{roomView.winReason}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => sendWs({ type: 'match:start' })}
              className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold shrink-0"
            >
              Run Rematch
            </button>
          </div>
        )}

        {/* Action Feedback Banners */}
        {bannerError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{bannerError}</span>
          </div>
        )}
        {bannerSuccess && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{bannerSuccess}</span>
          </div>
        )}
      </section>

      {/* MAIN LIVE ARENA GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER (8 cols): Network Map + Target Inspector + Real-Machine Enrollment */}
        <div className="xl:col-span-8 space-y-5">
          {/* Interactive Network Topology SVG */}
          <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-sky-400" />
                Live Network Topology ({roomView.nodes.length}{' '}
                {isRealMode ? 'Enrolled Player Machine(s)' : 'Range Nodes'})
              </h2>
              <span className="text-[11px] text-[var(--cp-muted)]">
                Click any host to inspect, capture, or defend
              </span>
            </div>

            {roomView.nodes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-500/40 bg-[#0B1016] p-8 text-center space-y-2">
                <Server className="w-8 h-8 text-sky-400 mx-auto" />
                <h3 className="text-sm font-semibold text-white">
                  Waiting for Blue Team Defenders to Enroll Real Lab Machines
                </h3>
                <p className="text-xs text-[var(--cp-muted)] max-w-lg mx-auto">
                  In Real-Machine Lab Mode, up to {roomView.teamSize} defending Blue Team player(s) register their actual Kali, Parrot, Arch, Windows, or PlatyPiOS private LAN/VPN computers below. Once enrolled, click <span className="text-emerald-300 font-semibold">Start Match</span>!
                </p>
              </div>
            ) : (
              <RangeTopologyReplayPanel
                nodes={roomView.nodes}
                events={roomView.events}
                startedAt={roomView.startedAt}
                selectedNodeId={selectedNode?.id ?? null}
                onSelectNode={(id) => setSelectedNodeId(id)}
                title={`${activeScenarioInfo.name} · Network Topology`}
                subtitle={isAiMatch ? `vs ${AI_DIFFICULTIES[aiDifficulty].label}` : formatLabel}
                defaultView={roomView.phase === 'finished' ? 'replay' : 'live'}
              />
            )}
          </section>

          {/* Selected Node Inspector & Command Console */}
          {selectedNode && (
            <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--cp-border)] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                        selectedNode.owner === 'red'
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                          : 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      }`}
                    >
                      Owner: {selectedNode.owner === 'red' ? 'Red Team' : 'Blue Team'}
                    </span>
                    <h3 className="text-base font-bold text-white">{selectedNode.name}</h3>
                    <span className="font-mono text-xs text-slate-300">{selectedNode.ip}</span>
                    {selectedNode.hostOs && (
                      <span className="text-[11px] font-mono text-emerald-300">
                        {osShortLabel(selectedNode.hostOs)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--cp-muted)] mt-1">
                    {selectedNode.role} · Ports:{' '}
                    <span className="font-mono text-slate-300">{selectedNode.exposedPorts}</span> · Hardening:{' '}
                    <span className="font-mono text-emerald-300">{selectedNode.hardeningScore}%</span>
                    {selectedNode.idsLevel > 0 && myTeam === 'blue' && (
                      <>
                        {' '}
                        · IDS: <span className="font-mono text-sky-300">Tier {selectedNode.idsLevel}</span>
                      </>
                    )}
                  </p>
                </div>
                {cooldownLeftMs > 0 && (
                  <div className="text-xs font-mono text-amber-300">
                    Cooldown {(cooldownLeftMs / 1000).toFixed(1)}s
                  </div>
                )}
              </div>

              {/* Blue IDS Alert Notice */}
              {selectedNode.lastAlertMessage && myTeam === 'blue' && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{selectedNode.lastAlertMessage}</span>
                </div>
              )}

              {/* REAL-MACHINE MODE CONTROLS */}
              {isRealMode ? (
                <div className="space-y-4">
                  {/* Blue Machine Owner: Private Sandbox Flag & Host Beacon Script */}
                  {selectedNode.ownerFlagPreview && (
                    <div className="rounded-xl border border-sky-500/40 bg-sky-950/20 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-sky-400" />
                            Your Private Defending Machine Sandbox Flag (Hidden from Red Team)
                          </div>
                          <div className="font-mono text-sm font-bold text-white tracking-wider">
                            {selectedNode.ownerFlagPreview}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyText('flag', selectedNode.ownerFlagPreview || '')}
                            className="rounded-lg border border-sky-400/40 bg-[#0B1016] px-2.5 py-1.5 text-xs text-sky-200 hover:border-sky-300 flex items-center gap-1"
                          >
                            {copiedKey === 'flag' ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                            Copy Flag
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowBeaconDrawer((v) => !v)}
                            className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 flex items-center gap-1"
                          >
                            <Terminal className="w-3.5 h-3.5" />
                            {showBeaconDrawer ? 'Hide Host Beacon' : 'Host Beacon Script'}
                          </button>
                          {roomView.phase === 'active' && selectedNode.owner === 'red' && (
                            <button
                              type="button"
                              onClick={(e) => handleSubmitFlag(e, selectedNode.ownerFlagPreview || '')}
                              className="rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs px-3 py-1.5 flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Remediate, Rotate Flag &amp; Reclaim
                            </button>
                          )}
                        </div>
                      </div>

                      {showBeaconDrawer && selectedNodeBeaconScript && (
                        <div className="space-y-2.5 pt-2 border-t border-sky-500/25">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setBeaconOs('linux')}
                                className={`rounded-md px-2.5 py-1 text-xs font-mono ${
                                  beaconOs === 'linux'
                                    ? 'bg-emerald-500 text-slate-950 font-bold'
                                    : 'bg-[#0B1016] text-slate-300 border border-[var(--cp-border)]'
                                }`}
                              >
                                Kali / Parrot / Arch / PlatyPiOS (.sh)
                              </button>
                              <button
                                type="button"
                                onClick={() => setBeaconOs('windows')}
                                className={`rounded-md px-2.5 py-1 text-xs font-mono ${
                                  beaconOs === 'windows'
                                    ? 'bg-amber-400 text-slate-950 font-bold'
                                    : 'bg-[#0B1016] text-slate-300 border border-[var(--cp-border)]'
                                }`}
                              >
                                Windows PowerShell (.ps1)
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleCopyText('beacon', selectedNodeBeaconScript)}
                                className="rounded-md border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-1 text-xs text-slate-200 flex items-center gap-1"
                              >
                                {copiedKey === 'beacon' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                                Copy
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownloadBeacon(selectedNode, selectedNodeBeaconScript, beaconOs)
                                }
                                className="rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-2.5 py-1 text-xs flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                Download Script
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-300">
                            Run this on your enrolled defending machine. It writes <code className="text-sky-300">~/.platypi-koth/flag.txt</code> and monitors <code className="text-amber-300">~/.platypi-koth/king.txt</code> every 5s so live King-of-the-Hill ownership flips on this scoreboard automatically!
                          </p>
                          <pre className="rounded-lg bg-[#070B10] border border-[var(--cp-border)] p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-48">
                            {selectedNodeBeaconScript}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Flag Capture Submission Form (Red Team Capture or Blue Team Reclaim) */}
                  <form onSubmit={(e) => handleSubmitFlag(e)} className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5 text-amber-400" />
                        {myTeam === 'red'
                          ? `Submit Captured Ownership Flag for ${selectedNode.name} (${selectedNode.ip})`
                          : `Submit Flag to Rotate & Reclaim ${selectedNode.name}`}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--cp-muted)]">
                        {roomView.phase === 'active' ? 'Match Live' : 'Start match to submit'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={flagInput}
                        onChange={(e) => setFlagInput(e.target.value.toUpperCase())}
                        placeholder="PLATY-KOTH-XXXX-XXXX"
                        disabled={roomView.phase !== 'active'}
                        className="sm:col-span-5 rounded-lg border border-[var(--cp-border)] bg-[#0F151D] px-3 py-2 text-xs font-mono uppercase text-white focus:border-amber-400 focus:outline-none disabled:opacity-50"
                      />
                      <input
                        type="text"
                        value={flagToolNote}
                        onChange={(e) => setFlagToolNote(e.target.value)}
                        placeholder="Tool used (Metasploit, Ghidra, John...)"
                        disabled={roomView.phase !== 'active'}
                        className="sm:col-span-4 rounded-lg border border-[var(--cp-border)] bg-[#0F151D] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={roomView.phase !== 'active'}
                        className={`sm:col-span-3 rounded-lg font-bold text-xs px-3 py-2 transition-colors disabled:opacity-40 ${
                          myTeam === 'red'
                            ? 'bg-rose-500 hover:bg-rose-400 text-white'
                            : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                        }`}
                      >
                        {myTeam === 'red' ? 'Capture Host' : 'Reclaim Host'}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* SANDBOX RANGE MODE CONTROLS */
                <div className="space-y-4">
                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {myTeam === 'blue' ? (
                      <>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0}
                          onClick={() => handleRangeAction('blue-hunt')}
                          className="rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-sky-200">Audit &amp; Hunt</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Reveal hidden flaw</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0}
                          onClick={() => handleRangeAction('blue-patch')}
                          className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-emerald-200">Patch Flaw</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Close mapped vuln</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0 || selectedNode.idsLevel >= 2}
                          onClick={() => handleRangeAction('blue-ids')}
                          className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-indigo-200">Deploy IDS</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Alert on Red scans</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0 || selectedNode.owner === 'blue'}
                          onClick={() => handleRangeAction('blue-reclaim')}
                          className="rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-amber-200">IR Reclaim</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {selectedNode.blueReclaimProgress > 0
                              ? `Progress ${selectedNode.blueReclaimProgress}%`
                              : 'Evict Red control'}
                          </div>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0}
                          onClick={() => handleRangeAction('red-recon')}
                          className="rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-amber-200">Recon Scan</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Find unknown flaw</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0}
                          onClick={() => handleRangeAction('red-analyze')}
                          className="rounded-xl border border-orange-500/40 bg-orange-500/15 hover:bg-orange-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-orange-200">Analyze Flaw</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Advance to 100%</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0 || selectedNode.owner === 'red'}
                          onClick={() => handleRangeAction('red-capture')}
                          className="rounded-xl border border-rose-500/50 bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-rose-200">Capture Node</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Flip host to Red</div>
                        </button>
                        <button
                          type="button"
                          disabled={roomView.phase !== 'active' || cooldownLeftMs > 0 || selectedNode.owner !== 'red'}
                          onClick={() => handleRangeAction('red-fortify')}
                          className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 disabled:opacity-40 p-3 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-fuchsia-200">Fortify Hold</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            Persistence {selectedNode.redPersistence}%
                          </div>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Vulnerabilities Table / Fog of War */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        Mapped Vulnerabilities ({selectedNode.knownVulnerabilities.length}/{selectedNode.totalVulnCount})
                      </span>
                      {selectedNode.unknownVulnCount > 0 && (
                        <span className="font-mono text-amber-300">
                          {selectedNode.unknownVulnCount} unknown hidden flaw(s) remaining
                        </span>
                      )}
                    </div>

                    {selectedNode.knownVulnerabilities.length === 0 ? (
                      <div className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-3.5 text-xs text-[var(--cp-muted)]">
                        {myTeam === 'blue'
                          ? 'Run Audit & Threat Hunt to uncover unknown flaws on this host before Red Team validates them.'
                          : 'Run Recon Scan to enumerate exposed services and discover hidden vulnerabilities.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedNode.knownVulnerabilities.map((v) => (
                          <div
                            key={v.id}
                            className="rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-amber-300">{v.code}</span>
                                <span className="text-xs font-semibold text-white">{v.title}</span>
                                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-[var(--cp-border)] text-slate-300">
                                  {v.severity}
                                </span>
                                {v.patched && (
                                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                    Patched by {v.patchedBy}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--cp-muted)]">{v.summary}</p>
                              <div className="text-[11px] text-slate-400">
                                {myTeam === 'blue'
                                  ? `Fix: ${v.recommendedBlueFix}`
                                  : `Specialty Tool: ${v.recommendedRedTool}`}
                              </div>
                            </div>
                            <div className="shrink-0 flex items-center gap-2">
                              {myTeam === 'red' && !v.patched && (
                                <div className="text-right">
                                  <div className="text-[11px] font-mono text-rose-300">
                                    Validation: {v.redValidationProgress}%
                                  </div>
                                  <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1">
                                    <div
                                      className="h-full bg-rose-500 transition-all"
                                      style={{ width: `${v.redValidationProgress}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                              {myTeam === 'blue' && !v.patched && roomView.phase === 'active' && (
                                <button
                                  type="button"
                                  disabled={cooldownLeftMs > 0}
                                  onClick={() => handleRangeAction('blue-patch', v.id)}
                                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs px-3 py-1.5"
                                >
                                  Patch
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* BLUE TEAM REAL-MACHINE ENROLLMENT FORM */}
          {isRealMode && myTeam === 'blue' && (
            <section className="rounded-2xl border border-sky-500/35 bg-[#0F151D] p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-sky-400" />
                  Enroll Your Real Defending Machine ({roomView.nodes.length}/{roomView.teamSize})
                </h2>
                <span className="text-[11px] font-mono text-sky-300">Private LAN / WireGuard Only</span>
              </div>
              <form onSubmit={handleRegisterMachine} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-300">Hostname</span>
                    <input
                      type="text"
                      value={enrollHostname}
                      onChange={(e) => setEnrollHostname(e.target.value)}
                      placeholder="parrot-lab-01"
                      className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-2 text-xs font-mono text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-300">Private Lab / VPN IP</span>
                    <input
                      type="text"
                      value={enrollIp}
                      onChange={(e) => setEnrollIp(e.target.value)}
                      placeholder="10.42.0.10"
                      className={`w-full rounded-lg border bg-[#0B1016] px-2.5 py-2 text-xs font-mono text-white focus:outline-none ${
                        enrollIp && !enrollIpValidation.valid
                          ? 'border-rose-500'
                          : 'border-[var(--cp-border)] focus:border-sky-400'
                      }`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-300">Role / Service</span>
                    <input
                      type="text"
                      value={enrollRole}
                      onChange={(e) => setEnrollRole(e.target.value)}
                      placeholder="Web + SSH Server"
                      className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-300">Exposed Lab Ports</span>
                    <input
                      type="text"
                      value={enrollPorts}
                      onChange={(e) => setEnrollPorts(e.target.value)}
                      placeholder="22, 80, 443"
                      className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-2 text-xs font-mono text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enrollConsent}
                      onChange={(e) => setEnrollConsent(e.target.checked)}
                      className="mt-0.5 rounded border-slate-600 bg-[#0B1016] text-sky-500"
                    />
                    <span>
                      I own or have explicit authorization to enroll this private LAN/VPN machine for this friendly PlatyPi match.
                    </span>
                  </label>
                  <button
                    type="submit"
                    data-testid="enroll-real-machine-btn"
                    className="rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs px-4 py-2 shrink-0"
                  >
                    Enroll Defending Machine
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>

        {/* RIGHT RAIL (4 cols): Live 1v1-6v6 Roster + Tactical Feed + Team/All Chat */}
        <div className="xl:col-span-4 space-y-5">
          {/* Live Roster */}
          <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                Live {formatLabel} Roster
              </h2>
              <span className="text-[11px] font-mono text-[var(--cp-muted)]">
                {roomView.players.length}/{roomView.teamSize * 2} Online
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              {/* Blue Roster */}
              <div className="rounded-xl border border-sky-500/30 bg-[#0B1016] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-300">
                  <span>Blue Defenders</span>
                  <span className="font-mono">
                    {bluePlayers.length}/{roomView.teamSize}
                  </span>
                </div>
                {bluePlayers.length === 0 ? (
                  <p className="text-[11px] text-[var(--cp-muted)]">Open defender slots...</p>
                ) : (
                  <div className="space-y-1.5">
                    {bluePlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            {p.callsign} {p.id === playerId && <span className="text-sky-400">(You)</span>}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--cp-muted)] truncate">
                            {osShortLabel(p.osPlatform)} · {p.machineHostname}
                            {p.labIp ? ` (${p.labIp})` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-sky-300 shrink-0">
                          {p.capturesOrPatches} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Red Roster */}
              <div className="rounded-xl border border-rose-500/30 bg-[#0B1016] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-rose-300">
                  <span>Red Challengers</span>
                  <span className="font-mono">
                    {redPlayers.length}/{roomView.teamSize}
                  </span>
                </div>
                {redPlayers.length === 0 ? (
                  <p className="text-[11px] text-[var(--cp-muted)]">Open challenger slots...</p>
                ) : (
                  <div className="space-y-1.5">
                    {redPlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            {p.callsign} {p.id === playerId && <span className="text-rose-400">(You)</span>}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--cp-muted)] truncate">
                            {osShortLabel(p.osPlatform)} · {p.machineHostname}
                            {p.labIp ? ` (${p.labIp})` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-rose-300 shrink-0">
                          {p.capturesOrPatches} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* In-Room Quick Tool / Team Switcher */}
            <div className="pt-2 border-t border-[var(--cp-border)] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--cp-muted)]">
                <span className="flex items-center gap-1">
                  <Wrench className="w-3 h-3" /> Active Tool Suite
                </span>
                {roomView.phase !== 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextTeam: CyberTeam = myTeam === 'blue' ? 'red' : 'blue';
                      setTeam(nextTeam);
                      sendWs({ type: 'room:update-loadout', team: nextTeam, toolId, osPlatform });
                    }}
                    className="text-sky-300 hover:text-sky-200 underline"
                  >
                    Switch to {myTeam === 'blue' ? 'Red' : 'Blue'}
                  </button>
                )}
              </div>
              <select
                value={toolId}
                onChange={(e) => {
                  setToolId(e.target.value);
                  sendWs({ type: 'room:update-loadout', toolId: e.target.value, osPlatform });
                }}
                className="w-full rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
              >
                {SECURITY_TOOL_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Tactical Event Feed */}
          <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              Live Tactical Feed
            </h2>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {roomView.events.slice(0, 18).map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                    ev.kind === 'capture'
                      ? 'border-rose-500/40 bg-rose-950/25 text-rose-100'
                      : ev.kind === 'patch'
                      ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
                      : ev.kind === 'alert'
                      ? 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                      : 'border-[var(--cp-border)] bg-[#0B1016] text-slate-300'
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                    {new Date(ev.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  {ev.message}
                </div>
              ))}
            </div>
          </section>

          {/* Real-Time Chat */}
          <section className="rounded-2xl border border-[var(--cp-border)] bg-[#0F151D] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Squad Comms</h2>
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setChatChannel('team')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    chatChannel === 'team'
                      ? myTeam === 'blue'
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'bg-rose-500/25 text-rose-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Team Only
                </button>
                <button
                  type="button"
                  onClick={() => setChatChannel('all')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    chatChannel === 'all' ? 'bg-amber-500/25 text-amber-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All Match
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto rounded-xl border border-[var(--cp-border)] bg-[#0B1016] p-2.5">
              {roomView.chat.length === 0 ? (
                <p className="text-[11px] text-[var(--cp-muted)]">No messages yet. Coordinate your attack or defense.</p>
              ) : (
                roomView.chat.map((c) => (
                  <div key={c.id} className="text-xs leading-snug">
                    <span
                      className={`font-mono text-[10px] uppercase mr-1 ${
                        c.channel === 'all'
                          ? 'text-amber-400'
                          : c.team === 'blue'
                          ? 'text-sky-400'
                          : 'text-rose-400'
                      }`}
                    >
                      [{c.channel === 'all' ? 'ALL' : c.team}]
                    </span>
                    <span className="font-semibold text-slate-200 mr-1">{c.callsign}:</span>
                    <span className="text-slate-300">{c.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={220}
                placeholder={chatChannel === 'all' ? 'Message all players...' : 'Private team message...'}
                className="flex-1 rounded-lg border border-[var(--cp-border)] bg-[#0B1016] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 p-2 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};
