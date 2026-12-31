import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  GitBranch,
  HardDrive,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  Usb,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { GithubToolAgentPanel } from './GithubToolAgentPanel';
import { NetHunterAutonomousPanel } from './NetHunterAutonomousPanel';
import { StrykerBridgePanel } from './StrykerBridgePanel';
import { COMPANION_PROFILES, type CompanionId } from '../data/seedData';
import {
  buildOfflineToolsCatalogFallback,
  countToolsByWindowsSupport,
  evaluateToolPermissionReadiness,
  filterPlatyPiTools,
  formatToolOsRepoLabel,
  getToolOsRepo,
  getToolWindowsSupport,
  normalizePlatyPiToolsCatalogResponse,
  PLATYPI_TOOL_CATALOG,
  PLATYPI_TOOL_CATEGORIES,
  type PlatyPiOsRepoFilter,
  type PlatyPiToolCategory,
  type PlatyPiToolsCatalogResponse,
  type PlatyPiToolSpec,
  type PlatyPiWindowsFilter,
} from '../utils/platypiToolsAndA11y';
import type { PermissionPolicy } from '../utils/securityPermissionsLogic';
import {
  buildAllToolGotchiProfiles,
  buildGotchiAgentAssistBrief,
  createToolDeploymentReceipt,
  evaluateChosenDeployment,
  PLATYPI_TOOL_DEPLOYMENTS_STORAGE_KEY,
  type ToolDeploymentMode,
  type ToolDeploymentReceipt,
} from '../utils/gotchiToolDeploymentEngine';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';
import type { DetectedOsAdapter } from '../utils/sensorFusionEngine';
import {
  evaluateToolAdapterReadiness,
  resolveToolAdapterRequirement,
  type StrykerBridgeStatus,
  type ToolAdapterReadiness,
} from '../utils/strykerBridgeEngine';
import {
  evaluateCatalogToolNetHunterGate,
  isNetHunterPresent,
  normalizeNetHunterStatus,
  type NetHunterStatus,
} from '../utils/nethunterEngine';

export interface ToolsArsenalLabProps {
  activeCompanion: CompanionId;
  unlockedStages: Record<CompanionId, number>;
  companionXp: Record<CompanionId, number>;
  permissionPolicy: PermissionPolicy;
  safeMode: boolean;
  onSelectCompanion: (id: CompanionId) => void;
  onLaunchTool: (tool: PlatyPiToolSpec, openInTerminal?: boolean) => void;
  onEnableFullToolAccess: () => void;
  onRecordDeploymentReward: (payload: {
    toolName: string;
    mode: ToolDeploymentMode;
    deployedGotchis: CompanionId[];
    xpPerGotchi: number;
    bondDelta: number;
    summary: string;
  }) => void;
  onLaunchCliCommand?: (command: string, label?: string) => void;
  onNavigateTab?: (tabId: string) => void;
}

type SquadFilterMode = 'all' | 'multi' | 'solo';
type ProficiencyTierFilter = 'all' | 'apex' | 'specialist';

const DEPLOY_SESSION_KEY = 'platypi_kali_terminal_session_id';

function getTerminalSessionId(): string {
  try {
    const existing = window.localStorage.getItem(DEPLOY_SESSION_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `kali-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEPLOY_SESSION_KEY, generated);
    return generated;
  } catch {
    return 'kali-tools-deploy';
  }
}

function loadDeploymentHistory(): ToolDeploymentReceipt[] {
  try {
    const raw = window.localStorage.getItem(PLATYPI_TOOL_DEPLOYMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ToolDeploymentReceipt[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

function formatModeLabel(mode: ToolDeploymentMode): string {
  if (mode === 'manual') return 'Manual Run';
  if (mode === 'assisted') return 'Gotchi Assist';
  return 'Fully Gotchi Run';
}

export const ToolsArsenalLab: React.FC<ToolsArsenalLabProps> = ({
  activeCompanion,
  unlockedStages,
  companionXp,
  permissionPolicy,
  safeMode,
  onSelectCompanion,
  onLaunchTool,
  onEnableFullToolAccess,
  onRecordDeploymentReward,
  onLaunchCliCommand,
  onNavigateTab,
}) => {
  const [arsenalMode, setArsenalMode] = useState<'suites' | 'github'>('suites');
  const [query, setQuery] = useState<string>('');
  const [category, setCategory] = useState<'All' | PlatyPiToolCategory>('All');
  const [osRepoFilter, setOsRepoFilter] = useState<PlatyPiOsRepoFilter>('all');
  const [windowsFilter, setWindowsFilter] = useState<PlatyPiWindowsFilter>('all');
  const [gotchiFilter, setGotchiFilter] = useState<'all' | CompanionId>('all');
  const [squadFilter, setSquadFilter] = useState<SquadFilterMode>('all');
  const [tierFilter, setTierFilter] = useState<ProficiencyTierFilter>('all');

  const [selectedToolId, setSelectedToolId] = useState<string>(PLATYPI_TOOL_CATALOG[0]?.id ?? 'rf-radar-skymap');
  const [deployMode, setDeployMode] = useState<ToolDeploymentMode>('assisted');
  const [chosenGotchis, setChosenGotchis] = useState<CompanionId[]>([activeCompanion]);
  const [isDeploying, setIsDeploying] = useState<boolean>(false);
  const [activeReceipt, setActiveReceipt] = useState<ToolDeploymentReceipt | null>(null);
  const [history, setHistory] = useState<ToolDeploymentReceipt[]>(loadDeploymentHistory);

  const [probeData, setProbeData] = useState<PlatyPiToolsCatalogResponse | null>(null);
  const [probing, setProbing] = useState<boolean>(false);
  const [strykerStatus, setStrykerStatus] = useState<StrykerBridgeStatus | null>(null);
  const [strykerLoading, setStrykerLoading] = useState<boolean>(false);
  const [netHunterStatus, setNetHunterStatus] = useState<NetHunterStatus | null>(null);
  const [netHunterLoading, setNetHunterLoading] = useState<boolean>(false);
  const [rescanningAdapters, setRescanningAdapters] = useState<boolean>(false);
  const [pendingAdapterAlert, setPendingAdapterAlert] = useState<{
    tool: PlatyPiToolSpec;
    mode: ToolDeploymentMode;
    supportIds: CompanionId[];
    options?: { launchWorkspaceImmediately?: boolean; openInTerminal?: boolean };
    readiness: ToolAdapterReadiness;
  } | null>(null);

  const consoleRef = useRef<HTMLDivElement | null>(null);

  const fetchProbe = useCallback(async () => {
    setProbing(true);
    try {
      const res = await fetch('/api/tools/catalog', { cache: 'no-store' });
      if (res.ok) {
        const raw = (await res.json()) as unknown;
        const normalized = normalizePlatyPiToolsCatalogResponse(raw);
        if (normalized) {
          setProbeData(normalized);
          return;
        }
      }
      setProbeData((prev) => prev ?? buildOfflineToolsCatalogFallback());
    } catch {
      setProbeData((prev) => prev ?? buildOfflineToolsCatalogFallback());
    } finally {
      setProbing(false);
    }
  }, []);

  const fetchStrykerStatus = useCallback(
    async (opts?: { announceToMonitor?: boolean }): Promise<StrykerBridgeStatus | null> => {
      setStrykerLoading(true);
      const announce = Boolean(opts?.announceToMonitor);
      const runId = announce
        ? startGotchiRun({
            title: 'StrykerOSS & External Adapter Check',
            mode: 'assisted',
            gotchiName: 'Gotchi Preflight',
            toolName: 'StrykerOSS Bridge',
            command: 'adb devices -l && lsusb / adapter probe',
            plainEnglishStep:
              'Checking Android ADB devices, installed StrykerOSS package, and external USB Wi-Fi / BLE / SDR adapters.',
            input: { endpoint: '/api/live/stryker/status' },
            progressTotal: 2,
            autoOpen: true,
          })
        : null;

      try {
        const res = await fetch('/api/live/stryker/status', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as StrykerBridgeStatus & { ok?: boolean };
          const statusObj: StrykerBridgeStatus = {
            checkedAtIso: data.checkedAtIso ?? new Date().toISOString(),
            platform: data.platform ?? 'unknown',
            adbAvailable: Boolean(data.adbAvailable),
            adbDevices: Array.isArray(data.adbDevices) ? data.adbDevices : [],
            authorizedAndroidSerial: data.authorizedAndroidSerial ?? null,
            strykerPackage: data.strykerPackage ?? {
              installed: false,
              packageName: null,
              versionName: null,
            },
            bridgeConnected: Boolean(data.bridgeConnected),
            adapters: Array.isArray(data.adapters) ? data.adapters : [],
            externalAdapterCount: Number(data.externalAdapterCount ?? 0),
            hostBinaries: data.hostBinaries ?? {},
            note: data.note ?? 'Stryker status probe completed.',
          };
          setStrykerStatus(statusObj);
          if (runId) {
            finishGotchiRun(runId, {
              status: 'completed',
              toolName: 'StrykerOSS Bridge',
              command: 'GET /api/live/stryker/status',
              summary: statusObj.bridgeConnected
                ? `Connected to ${statusObj.strykerPackage.packageName ?? 'StrykerOSS'} via ADB (${statusObj.authorizedAndroidSerial}) with ${statusObj.externalAdapterCount} external USB adapter(s).`
                : `Host checked: ${statusObj.adbDevices.length} ADB device(s), ${statusObj.externalAdapterCount} external USB adapter(s). ${statusObj.note}`,
              output: JSON.stringify(
                {
                  adbAvailable: statusObj.adbAvailable,
                  adbDevices: statusObj.adbDevices.length,
                  strykerInstalled: statusObj.strykerPackage.installed,
                  externalAdapterCount: statusObj.externalAdapterCount,
                  totalAdapters: statusObj.adapters.length,
                },
                null,
                2
              ),
            });
          }
          return statusObj;
        }
        if (runId) {
          finishGotchiRun(runId, {
            status: 'error',
            toolName: 'StrykerOSS Bridge',
            summary: 'Could not reach the Stryker status endpoint.',
            output: `HTTP ${res.status}`,
          });
        }
        return null;
      } catch (err) {
        if (runId) {
          finishGotchiRun(runId, {
            status: 'error',
            toolName: 'StrykerOSS Bridge',
            summary: 'Stryker connection probe failed (offline or server busy).',
            output: err instanceof Error ? err.message : String(err),
          });
        }
        return null;
      } finally {
        setStrykerLoading(false);
      }
    },
    []
  );

  const fetchNetHunterStatus = useCallback(async (opts?: { announceToMonitor?: boolean }) => {
    setNetHunterLoading(true);
    const announce = Boolean(opts?.announceToMonitor);
    const runId = announce
      ? startGotchiRun({
          title: 'NetHunter Android Capability Probe',
          mode: 'multi-tool',
          gotchiName: 'Platygotchi + Gatorgotchi',
          toolName: 'NetHunter Bridge',
          command: 'GET /api/live/nethunter/status',
          plainEnglishStep: formatPlainEnglishStep(
            'Platygotchi',
            'NetHunter Bridge',
            'detecting Kali NetHunter packages, chroot, HID gadgets, and verified tool binaries'
          ),
          progressTotal: 1,
          autoOpen: true,
        })
      : null;
    try {
      const res = await fetch('/api/live/nethunter/status', { cache: 'no-store' });
      if (res.ok) {
        const raw = (await res.json()) as unknown;
        const normalized = normalizeNetHunterStatus(raw);
        if (normalized) {
          setNetHunterStatus(normalized);
          if (runId) {
            finishGotchiRun(runId, {
              status: normalized.gotchiAutoReady ? 'completed' : 'warning',
              summary: normalized.note,
              output: {
                mode: normalized.mode,
                netHunterPresent: normalized.netHunterPresent,
                chroot: normalized.chroot.chrootPath,
                availableCount: normalized.availableBinaries.length,
                missingCount: normalized.missingBinaries.length,
              },
            });
          }
        } else {
          setNetHunterStatus(null);
          if (runId) {
            finishGotchiRun(runId, {
              status: 'warning',
              summary: 'NetHunter status endpoint returned an incomplete response; keeping NetHunter tools locked.',
            });
          }
        }
      } else if (runId) {
        finishGotchiRun(runId, {
          status: 'error',
          summary: `NetHunter probe returned HTTP ${res.status}.`,
        });
      }
    } catch {
      if (runId) {
        finishGotchiRun(runId, {
          status: 'error',
          summary: 'Could not reach /api/live/nethunter/status on host backend.',
        });
      }
    } finally {
      setNetHunterLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProbe();
    void fetchStrykerStatus();
    void fetchNetHunterStatus();
  }, [fetchProbe, fetchStrykerStatus, fetchNetHunterStatus]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLATYPI_TOOL_DEPLOYMENTS_STORAGE_KEY,
        JSON.stringify(history.slice(0, 20))
      );
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  const allProfiles = useMemo(
    () => buildAllToolGotchiProfiles({ unlockedStages, companionXp }),
    [unlockedStages, companionXp]
  );

  const summaryCounts = useMemo(() => {
    let multi = 0;
    let solo = 0;
    let kaliCount = 0;
    let parrotCount = 0;
    let windowsCount = 0;
    let strykerCount = 0;
    let androidCount = 0;
    for (const tool of PLATYPI_TOOL_CATALOG) {
      if (allProfiles[tool.id]?.bestWithMultiGotchi) multi += 1;
      else solo += 1;
      const repo = getToolOsRepo(tool);
      if (repo === 'kali' || repo === 'kali-parrot') kaliCount += 1;
      if (repo === 'parrot' || repo === 'kali-parrot') parrotCount += 1;
      if (repo === 'windows') windowsCount += 1;
      if (repo === 'stryker-oss') strykerCount += 1;
      if (repo === 'android') androidCount += 1;
    }
    return {
      total: PLATYPI_TOOL_CATALOG.length,
      multi,
      solo,
      kaliCount,
      parrotCount,
      windowsCount,
      strykerCount,
      androidCount,
    };
  }, [allProfiles]);

  const winCounts = useMemo(() => countToolsByWindowsSupport(PLATYPI_TOOL_CATALOG), []);

  const filteredTools = useMemo(() => {
    const base = filterPlatyPiTools(
      PLATYPI_TOOL_CATALOG,
      query,
      category,
      osRepoFilter,
      windowsFilter
    );
    const bySquadAndTier = base.filter((tool) => {
      const prof = allProfiles[tool.id];
      if (!prof) return true;
      if (squadFilter === 'multi' && !prof.bestWithMultiGotchi) return false;
      if (squadFilter === 'solo' && prof.bestWithMultiGotchi) return false;

      if (tierFilter !== 'all') {
        const refScore =
          gotchiFilter !== 'all'
            ? prof.ratingsById[gotchiFilter]?.score ?? 0
            : prof.leadGotchi.score;
        if (tierFilter === 'apex' && refScore < 90) return false;
        if (tierFilter === 'specialist' && refScore < 78) return false;
      }
      return true;
    });

    if (gotchiFilter === 'all') {
      return bySquadAndTier;
    }

    return [...bySquadAndTier].sort((a, b) => {
      const scoreA = allProfiles[a.id]?.ratingsById[gotchiFilter]?.score ?? 0;
      const scoreB = allProfiles[b.id]?.ratingsById[gotchiFilter]?.score ?? 0;
      return scoreB - scoreA;
    });
  }, [query, category, osRepoFilter, windowsFilter, squadFilter, tierFilter, gotchiFilter, allProfiles]);

  const selectedTool: PlatyPiToolSpec = useMemo(() => {
    return (
      PLATYPI_TOOL_CATALOG.find((t) => t.id === selectedToolId) ??
      filteredTools[0] ??
      PLATYPI_TOOL_CATALOG[0]
    );
  }, [selectedToolId, filteredTools]);

  const selectedProfile = allProfiles[selectedTool.id];

  const handleSelectTool = useCallback(
    (
      tool: PlatyPiToolSpec,
      options?: { scrollOnSmall?: boolean; preferredMode?: ToolDeploymentMode }
    ) => {
      setSelectedToolId(tool.id);
      const prof = allProfiles[tool.id];
      if (prof) {
        setChosenGotchis([...prof.recommendedSquadIds]);
      }
      if (options?.preferredMode) {
        setDeployMode(options.preferredMode);
      }
      setActiveReceipt(null);
      if (options?.scrollOnSmall && typeof window !== 'undefined' && window.innerWidth < 1280) {
        consoleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [allProfiles]
  );

  // Sync initial chosenGotchis for the first tool once
  useEffect(() => {
    if (selectedProfile && chosenGotchis.length === 1 && chosenGotchis[0] === activeCompanion) {
      setChosenGotchis([...selectedProfile.recommendedSquadIds]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleChosenGotchi = (id: CompanionId) => {
    setChosenGotchis((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const liveDeploymentEval = useMemo(
    () => evaluateChosenDeployment(selectedProfile, deployMode, chosenGotchis),
    [selectedProfile, deployMode, chosenGotchis]
  );

  const liveAssistBrief = useMemo(
    () => buildGotchiAgentAssistBrief(selectedTool, selectedProfile, chosenGotchis),
    [selectedTool, selectedProfile, chosenGotchis]
  );

  const selectedPermState = useMemo(
    () => evaluateToolPermissionReadiness(selectedTool, permissionPolicy, safeMode),
    [selectedTool, permissionPolicy, safeMode]
  );

  const selectedHostProbe = probeData?.toolStatus?.[selectedTool.id];
  const selectedWinSupport = useMemo(
    () => getToolWindowsSupport(selectedTool),
    [selectedTool]
  );

  const selectedAdapterReq = useMemo(
    () => resolveToolAdapterRequirement(selectedTool),
    [selectedTool]
  );

  const selectedAdapterReadiness = useMemo(
    () =>
      evaluateToolAdapterReadiness(selectedTool, strykerStatus?.adapters ?? [], {
        bridgeConnected: Boolean(strykerStatus?.bridgeConnected),
      }),
    [selectedTool, strykerStatus]
  );

  const fetchFreshAdapters = useCallback(async (): Promise<DetectedOsAdapter[]> => {
    try {
      const res = await fetch('/api/live/adapters', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { adapters?: DetectedOsAdapter[] };
        if (Array.isArray(data.adapters)) {
          return data.adapters;
        }
      }
    } catch {
      // fall back to last known adapters from Stryker status
    }
    return strykerStatus?.adapters ?? [];
  }, [strykerStatus]);

  const executeDeployment = useCallback(
    async (
      targetTool: PlatyPiToolSpec,
      mode: ToolDeploymentMode,
      supportIds: CompanionId[],
      options?: {
        launchWorkspaceImmediately?: boolean;
        openInTerminal?: boolean;
        skipAdapterCheck?: boolean;
      }
    ) => {
      const profile = allProfiles[targetTool.id];
      if (!profile) return;

      setSelectedToolId(targetTool.id);
      setDeployMode(mode);
      if (mode === 'assisted' && supportIds.length > 0) {
        setChosenGotchis(supportIds);
      }

      const nhGate = evaluateCatalogToolNetHunterGate(targetTool.id, netHunterStatus);
      if (nhGate.gated && !nhGate.usable) {
        const lockRunId = startGotchiRun({
          title: `NetHunter Locked: ${targetTool.name}`,
          mode: mode === 'full-gotchi' ? 'full-auto' : 'assisted',
          gotchiName: 'NetHunter Preflight',
          toolName: targetTool.name,
          command: 'GET /api/live/nethunter/status',
          plainEnglishStep: nhGate.detail,
          input: { toolId: targetTool.id, reason: nhGate.reason },
          progressTotal: 1,
          autoOpen: true,
        });
        finishGotchiRun(lockRunId, {
          status: 'warning',
          toolName: targetTool.name,
          summary: `${nhGate.badgeLabel}: ${nhGate.detail}`,
        });
        return;
      }

      if (!options?.skipAdapterCheck) {
        const req = resolveToolAdapterRequirement(targetTool);
        if (req.level === 'required' || (req.level === 'recommended' && targetTool.osRepo === 'stryker-oss')) {
          const liveAdapters = await fetchFreshAdapters();
          const readiness = evaluateToolAdapterReadiness(targetTool, liveAdapters, {
            bridgeConnected: Boolean(strykerStatus?.bridgeConnected),
          });
          if (readiness.severity === 'blocked') {
            const alertRunId = startGotchiRun({
              title: `Adapter Required: ${targetTool.name}`,
              mode: mode === 'full-gotchi' ? 'full-auto' : 'assisted',
              gotchiName: 'Hardware Preflight',
              toolName: targetTool.name,
              command: 'GET /api/live/adapters',
              plainEnglishStep: readiness.alertMessage,
              input: { toolId: targetTool.id, requiredAdapter: req.kind },
              progressTotal: 1,
              autoOpen: false,
            });
            finishGotchiRun(alertRunId, {
              status: 'warning',
              toolName: targetTool.name,
              summary: `Paused ${targetTool.name}: ${readiness.alertTitle}. Plug in a compatible external USB adapter or continue in software/bridge mode.`,
              output: readiness.recommendedAction,
            });
            setPendingAdapterAlert({
              tool: targetTool,
              mode,
              supportIds,
              options: {
                launchWorkspaceImmediately: options?.launchWorkspaceImmediately,
                openInTerminal: options?.openInTerminal,
              },
              readiness,
            });
            return;
          }
          if (readiness.severity === 'warning') {
            const warnRunId = startGotchiRun({
              title: `Adapter Notice: ${targetTool.name}`,
              mode: mode === 'full-gotchi' ? 'full-auto' : 'assisted',
              gotchiName: 'Hardware Preflight',
              toolName: targetTool.name,
              command: 'GET /api/live/adapters',
              plainEnglishStep: readiness.alertMessage,
              input: { toolId: targetTool.id, recommendedAdapter: req.kind },
              progressTotal: 1,
              autoOpen: false,
            });
            finishGotchiRun(warnRunId, {
              status: 'warning',
              toolName: targetTool.name,
              summary: `${targetTool.name} continuing in built-in/software mode (${readiness.alertTitle}).`,
              output: readiness.recommendedAction,
            });
          }
        }
      }

      setPendingAdapterAlert(null);
      setIsDeploying(true);
      let cliCommandExecuted: string | undefined;
      let cliOutputPreview: string | undefined;
      let liveRunId: string | null = null;
      const isAutomated = mode === 'assisted' || mode === 'full-gotchi';
      const deployedNames = (
        mode === 'full-gotchi'
          ? profile.recommendedSquadIds
          : supportIds.length > 0
            ? supportIds
            : [profile.leadGotchi.companionId]
      )
        .map((id) => profile.ratingsById[id]?.companionName || id)
        .join(' + ');
      const osRepoLabel = formatToolOsRepoLabel(getToolOsRepo(targetTool));

      if (isAutomated) {
        liveRunId = startGotchiRun({
          title: `${targetTool.name} (${mode === 'full-gotchi' ? 'Auto' : 'Assisted'})`,
          mode: mode === 'full-gotchi' ? 'full-auto' : 'assisted',
          gotchiName: deployedNames,
          toolName: targetTool.name,
          command: targetTool.cliStarterCommand ?? `launch ${targetTool.id}`,
          plainEnglishStep: formatPlainEnglishStep(
            deployedNames,
            targetTool.name,
            mode === 'full-gotchi'
              ? 'launching an autonomous command'
              : 'preparing an assisted preflight brief',
            osRepoLabel
          ),
          input: {
            toolId: targetTool.id,
            osRepo: osRepoLabel,
            category: targetTool.category,
            command: targetTool.cliStarterCommand ?? '(workspace launcher)',
          },
          progressTotal: 2,
          autoOpen: true,
        });
      }

      try {
        if (mode === 'full-gotchi' && targetTool.cliStarterCommand) {
          cliCommandExecuted = targetTool.cliStarterCommand;
          try {
            const res = await fetch('/api/terminal/exec', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId: getTerminalSessionId(),
                command: targetTool.cliStarterCommand,
              }),
            });
            const data = (await res.json()) as {
              stdout?: string;
              stderr?: string;
              exitCode?: number;
            };
            const combined = [data.stdout, data.stderr].filter(Boolean).join('\n').trim();
            cliOutputPreview =
              combined.slice(0, 750) || `Command completed cleanly (exit ${data.exitCode ?? 0}).`;
            if (liveRunId) {
              logGotchiEvent(liveRunId, {
                kind: 'output',
                command: targetTool.cliStarterCommand,
                summary: formatPlainEnglishStep(
                  deployedNames,
                  targetTool.name,
                  `received live command output (exit ${data.exitCode ?? 0})`
                ),
                payload: cliOutputPreview,
                progressDone: 1,
                progressTotal: 2,
              });
            }
          } catch {
            cliOutputPreview = `Safe check queued: ${targetTool.cliStarterCommand}`;
            if (liveRunId) {
              logGotchiEvent(liveRunId, {
                kind: 'output',
                command: targetTool.cliStarterCommand,
                summary: formatPlainEnglishStep(
                  deployedNames,
                  targetTool.name,
                  'queued the safe command for local execution'
                ),
                payload: cliOutputPreview,
                progressDone: 1,
                progressTotal: 2,
              });
            }
          }
        } else if (mode === 'full-gotchi') {
          const hostInfo = probeData?.toolStatus?.[targetTool.id];
          cliOutputPreview =
            hostInfo?.hostStatus === 'host-ready'
              ? `Verified host binaries ready (${hostInfo.installedBinaries.join(', ')}) and pre-staged ${targetTool.name} workspace.`
              : `Pre-staged built-in ${targetTool.name} workspace with ${profile.recommendedSquadIds.map((id) => profile.ratingsById[id].companionName).join(' + ')} telemetry hooks.`;
        } else if (mode === 'assisted') {
          const assistBrief = buildGotchiAgentAssistBrief(targetTool, profile, supportIds);
          cliCommandExecuted = assistBrief.recommendedCommand;
          cliOutputPreview = `${assistBrief.agentCoachNote}\nPreflight: ${assistBrief.preflightChecklist.join(' | ')}`;
        }

        const receipt = createToolDeploymentReceipt({
          tool: targetTool,
          profile,
          mode,
          chosenGotchiIds: supportIds,
          cliCommandExecuted,
          cliOutputPreview,
        });

        setActiveReceipt(receipt);
        setHistory((prev) => [receipt, ...prev].slice(0, 20));

        if (liveRunId) {
          finishGotchiRun(liveRunId, {
            status: 'completed',
            toolName: targetTool.name,
            command: cliCommandExecuted,
            summary: receipt.summary,
            output: cliOutputPreview ?? receipt.summary,
          });
        }

        if (receipt.deployedGotchis.length > 0) {
          onSelectCompanion(receipt.deployedGotchis[0]);
        }

        onRecordDeploymentReward({
          toolName: targetTool.name,
          mode,
          deployedGotchis: receipt.deployedGotchis,
          xpPerGotchi: receipt.xpAwardedPerGotchi,
          bondDelta: receipt.bondDelta,
          summary: receipt.summary,
        });

        if (options?.launchWorkspaceImmediately) {
          onLaunchTool(targetTool, Boolean(options.openInTerminal));
        }
      } catch (err) {
        if (liveRunId) {
          finishGotchiRun(liveRunId, {
            status: 'error',
            toolName: targetTool.name,
            command: cliCommandExecuted,
            summary: `${deployedNames} hit an error while running ${targetTool.name}.`,
            output: err instanceof Error ? err.message : String(err),
          });
        }
      } finally {
        setIsDeploying(false);
      }
    },
    [
      allProfiles,
      fetchFreshAdapters,
      onLaunchTool,
      onRecordDeploymentReward,
      onSelectCompanion,
      probeData,
      strykerStatus,
    ]
  );

  const handleLaunchStrykerFromMatrix = useCallback(
    (toolId: string) => {
      const tool = PLATYPI_TOOL_CATALOG.find((t) => t.id === toolId);
      if (!tool) return;
      const prof = allProfiles[tool.id];
      void executeDeployment(tool, 'assisted', prof?.recommendedSquadIds ?? [activeCompanion], {
        launchWorkspaceImmediately: false,
      });
    },
    [activeCompanion, allProfiles, executeDeployment]
  );

  const handleRescanPendingAlert = useCallback(async () => {
    if (!pendingAdapterAlert) return;
    setRescanningAdapters(true);
    try {
      const updated = await fetchStrykerStatus({ announceToMonitor: true });
      const liveAdapters = updated?.adapters ?? (await fetchFreshAdapters());
      const readiness = evaluateToolAdapterReadiness(pendingAdapterAlert.tool, liveAdapters, {
        bridgeConnected: Boolean(updated?.bridgeConnected),
      });
      if (readiness.ready && readiness.severity !== 'blocked') {
        const current = pendingAdapterAlert;
        setPendingAdapterAlert(null);
        await executeDeployment(current.tool, current.mode, current.supportIds, {
          ...current.options,
          skipAdapterCheck: true,
        });
      } else {
        setPendingAdapterAlert((prev) => (prev ? { ...prev, readiness } : null));
      }
    } finally {
      setRescanningAdapters(false);
    }
  }, [executeDeployment, fetchFreshAdapters, fetchStrykerStatus, pendingAdapterAlert]);

  const hasActiveFilters =
    Boolean(query) ||
    category !== 'All' ||
    osRepoFilter !== 'all' ||
    windowsFilter !== 'all' ||
    squadFilter !== 'all' ||
    gotchiFilter !== 'all' ||
    tierFilter !== 'all';

  const resetAllFilters = () => {
    setQuery('');
    setCategory('All');
    setOsRepoFilter('all');
    setWindowsFilter('all');
    setSquadFilter('all');
    setGotchiFilter('all');
    setTierFilter('all');
  };

  return (
    <div className="space-y-6 pb-12" data-testid="tools-arsenal-lab">
      {/* TOP WORKSPACE HEADER & SUMMARY */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span>PlatyPiOS Tool Arsenal</span>
              <span aria-hidden="true">·</span>
              <span>Kali Linux, Parrot OS &amp; StrykerOSS (Android)</span>
              <span aria-hidden="true">·</span>
              <span>8-Gotchi Proficiency Levels</span>
            </div>
            <h1 className="text-xl md:text-2xl font-display font-bold tracking-tight text-[#F8FAFC]">
              Tools &amp; Gotchi Proficiency Matrix
            </h1>
            <p className="text-xs md:text-sm text-[var(--cp-muted)] max-w-3xl leading-relaxed">
              Every Kali Linux, Parrot OS, Windows OS, and StrykerOSS (Android) security suite
              appears with full Gotchi proficiency levels. Launch manually yourself, manually
              with live Gotchi agent assistance, or as a fully Gotchi autonomous run.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Tools arsenal mode"
              className="inline-flex items-center gap-1 p-1 rounded-lg border border-[#2A3748] bg-[#0B0F14]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={arsenalMode === 'suites'}
                data-testid="tools-mode-suites"
                onClick={() => setArsenalMode('suites')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  arsenalMode === 'suites'
                    ? 'bg-[#14B8A6] text-[#041412]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                Kali &amp; Parrot Suites
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={arsenalMode === 'github'}
                data-testid="tools-mode-github"
                onClick={() => setArsenalMode('github')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  arsenalMode === 'github'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                GitHub Tool Discovery
              </button>
            </div>

            {arsenalMode === 'suites' && (
              <button
                type="button"
                onClick={() => void fetchProbe()}
                disabled={probing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2A3748] bg-[#0B0F14] hover:border-[#14B8A6] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#5EEAD4] ${probing ? 'animate-spin' : ''}`} />
                <span>{probing ? 'Scanning PATH…' : 'Re-Probe Binaries'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean 4-Column Unboxed Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[var(--cp-border)] text-xs">
          <div>
            <div className="text-slate-400">Wrapped Catalog</div>
            <div
              className="text-base font-mono font-bold text-[#F8FAFC] tabular-nums mt-0.5"
              data-testid="tools-tab-total-count"
            >
              {summaryCounts.total} Tools
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
              {probeData?.summary
                ? `${probeData.summary.binariesDetected ?? 0} / ${probeData.summary.binariesChecked ?? 0} host binaries ready`
                : 'Checking host binaries…'}
            </div>
          </div>

          <div>
            <div className="text-slate-400">OS Repos &amp; Drivers</div>
            <div className="text-xs xl:text-[13px] font-mono font-bold text-[#5EEAD4] tabular-nums mt-0.5 leading-snug">
              {summaryCounts.kaliCount} Kali · {summaryCounts.parrotCount} Parrot · {summaryCounts.strykerCount} Stryker · {summaryCounts.androidCount} Android · {summaryCounts.windowsCount} Win
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Linux, Parrot, Android OS, Stryker &amp; Windows
            </div>
          </div>

          <div>
            <div className="text-slate-400">Squad vs Solo Fit</div>
            <div
              className="text-base font-mono font-bold text-[#F8FAFC] tabular-nums mt-0.5"
              data-testid="tools-tab-multi-count"
            >
              {summaryCounts.multi} Multi · {summaryCounts.solo} Solo
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Up to +22% Gotchi synergy bonus
            </div>
          </div>

          <div>
            <div className="text-slate-400">Logged Runs</div>
            <div
              className="text-base font-mono font-bold text-[#F8FAFC] tabular-nums mt-0.5"
              data-testid="tools-tab-deploy-count"
            >
              {history.length} Runs
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Manual, Gotchi Assist &amp; Full Run
            </div>
          </div>
        </div>

        {/* FILTER & SEARCH CONTROLS (SUITES MODE) */}
        {arsenalMode === 'suites' && (
        <div className="pt-4 border-t border-[var(--cp-border)] space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="tools-arsenal-search" className="sr-only">
                Search tools by PlatyPi title, Kali suite, Parrot package, binary, or Gotchi name
              </label>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="tools-arsenal-search"
                data-testid="tools-tab-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search PlatyPi titles, Kali or Parrot suites (e.g. firejail, onionshare, airgeddon, sqlmap, ghidra)…"
                className="w-full pl-9 pr-4 py-2 rounded-lg bg-[#0B0F14] border border-[#24303D] text-xs sm:text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#14B8A6]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by Solo or Multi-Gotchi recommendation"
              className="inline-flex items-center gap-1 p-1 bg-[#0B0F14] border border-[#24303D] rounded-lg self-start shrink-0"
            >
              {(
                [
                  ['all', 'All Fit'],
                  ['multi', 'Multi-Gotchi Best'],
                  ['solo', 'Solo Best'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`tools-squad-filter-${id}`}
                  aria-pressed={squadFilter === id}
                  onClick={() => setSquadFilter(id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    squadFilter === id
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* OS Repository & Proficiency Tier Filter Row */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter tools by OS repository"
            >
              <span className="text-[11px] font-medium text-slate-400 mr-1">OS Repo:</span>
              {(
                [
                  ['all', 'All Repos'],
                  ['kali-or-parrot', 'Kali + Parrot'],
                  ['kali', 'Kali Linux'],
                  ['parrot', 'Parrot OS'],
                  ['windows', 'Windows OS'],
                  ['stryker-oss', 'StrykerOSS'],
                  ['android', 'Android OS'],
                  ['platypios', 'PlatyPiOS Core'],
                ] as const
              ).map(([id, label]) => {
                const active = osRepoFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`tools-repo-filter-${id}`}
                    aria-pressed={active}
                    onClick={() => setOsRepoFilter(id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0F2429] border-[#14B8A6] text-[#5EEAD4]'
                        : 'bg-[#0B0F14] border-[#222D3A] text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter by Gotchi proficiency level"
            >
              <span className="text-[11px] font-medium text-slate-400 mr-1">Proficiency:</span>
              {(
                [
                  ['all', 'All Levels'],
                  ['apex', 'Apex Master (90%+)'],
                  ['specialist', 'Specialist+ (78%+)'],
                ] as const
              ).map(([id, label]) => {
                const active = tierFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`tools-tier-filter-${id}`}
                    aria-pressed={active}
                    onClick={() => setTierFilter(id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1D2B3A] border-[#38BDF8] text-[#F8FAFC]'
                        : 'bg-[#0B0F14] border-[#222D3A] text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {osRepoFilter === 'stryker-oss' && (
            <StrykerBridgePanel
              status={strykerStatus}
              loading={strykerLoading}
              tools={PLATYPI_TOOL_CATALOG}
              onRefresh={() => void fetchStrykerStatus({ announceToMonitor: true })}
              onLaunchTool={handleLaunchStrykerFromMatrix}
              onOpenDrivers={onNavigateTab ? () => onNavigateTab('drivers') : undefined}
              onOpenHardware={onNavigateTab ? () => onNavigateTab('hardware') : undefined}
            />
          )}

          {osRepoFilter === 'android' && (
            <div className="space-y-3">
              <div
                data-testid="android-os-repo-banner"
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-[#1E3A3F] bg-[#0B171B] px-4 py-3 text-xs text-slate-300"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-[#5EEAD4]">
                    <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Android OS Mobile Toolkit ({summaryCounts.androidCount} Tools + NetHunter Suite)</span>
                    <span
                      data-testid="android-banner-nh-pill"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono ${
                        isNetHunterPresent(netHunterStatus)
                          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                          : 'border-amber-500/45 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      {!isNetHunterPresent(netHunterStatus) && (
                        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      {isNetHunterPresent(netHunterStatus)
                        ? `NetHunter Ready (${netHunterStatus?.availableBinaries?.length ?? 0} tools)`
                        : 'NetHunter Locked'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Termux, Termux:API, Termux:USB (OTG passthrough), Wireless ADB, Shizuku, Kali
                    NetHunter (strictly gated until NetHunter and the specific tool are detected),
                    nRF Connect, WiGLE, PCAPdroid, and USB Serial OTG tools for Android phones and
                    tablets.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="android-banner-open-stryker"
                    onClick={() => setOsRepoFilter('stryker-oss')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14B8A6]/50 bg-[#0F2429] hover:border-[#14B8A6] text-[11px] font-semibold text-[#5EEAD4] transition-colors whitespace-nowrap"
                  >
                    <span>View {summaryCounts.strykerCount} StrykerOSS Android tools</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <NetHunterAutonomousPanel
                status={netHunterStatus}
                loading={netHunterLoading}
                externalSearchQuery={query}
                onRefresh={() => void fetchNetHunterStatus({ announceToMonitor: true })}
                onLaunchCliCommand={onLaunchCliCommand}
                onEarnAutonomousReward={(summary) =>
                  onRecordDeploymentReward({
                    toolName: 'NetHunter Autonomous Squad',
                    mode: 'full-gotchi',
                    deployedGotchis: ['platygotchi', 'gatorgotchi'],
                    xpPerGotchi: 18,
                    bondDelta: 4,
                    summary,
                  })
                }
              />
            </div>
          )}

          {/* Windows Compatibility Filter Row */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter tools by Windows compatibility"
          >
            <span className="text-[11px] font-medium text-slate-400 mr-1">Windows:</span>
            {(
              [
                ['all', `All OS (${winCounts.all})`],
                ['native', `Works on Windows (${winCounts.worksOnWindows})`],
                ['windows-only', `Windows Only (${winCounts.windowsOnly})`],
                ['wsl-or-pi5', `WSL2 / Pi 5 (${winCounts.wslOrPi5})`],
                ['linux-only', `Linux Only (${winCounts.linuxOnly})`],
              ] as const
            ).map(([id, label]) => {
              const active = windowsFilter === id;
              const activeClass =
                id === 'windows-only'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : id === 'native'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : id === 'wsl-or-pi5'
                      ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                      : id === 'linux-only'
                        ? 'bg-rose-500/15 border-rose-400/70 text-rose-200'
                        : 'bg-[#0F2429] border-[#14B8A6] text-[#5EEAD4]';
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`tools-windows-filter-${id}`}
                  aria-pressed={active}
                  onClick={() => setWindowsFilter(id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? activeClass
                      : 'bg-[#0B0F14] border-[#222D3A] text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Gotchi Focus Row */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort and focus by Gotchi proficiency">
            <span className="text-[11px] font-medium text-slate-400 mr-1">Sort by Gotchi:</span>
            <button
              type="button"
              aria-pressed={gotchiFilter === 'all'}
              onClick={() => setGotchiFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                gotchiFilter === 'all'
                  ? 'bg-[#1D2B3A] border-[#38BDF8] text-[#F8FAFC]'
                  : 'bg-[#0B0F14] border-[#222D3A] text-slate-400 hover:text-white'
              }`}
            >
              All Gotchis
            </button>
            {COMPANION_PROFILES.map((comp) => {
              const active = gotchiFilter === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  data-testid={`tools-gotchi-filter-${comp.id}`}
                  aria-pressed={active}
                  onClick={() => setGotchiFilter(comp.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#182430] border-[#14B8A6] text-[#F8FAFC]'
                      : 'bg-[#0B0F14] border-[#222D3A] text-slate-300 hover:text-white'
                  }`}
                >
                  {comp.name}
                </button>
              );
            })}
          </div>

          {/* Category Filter Row */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tools by category">
            {(['All', ...PLATYPI_TOOL_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E65C2E] border-[#E65C2E] text-white'
                      : 'bg-[#0B0F14] border-[#222D3A] text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
        )}
      </section>

      {arsenalMode === 'github' ? (
        <GithubToolAgentPanel
          activeCompanion={activeCompanion}
          onSelectCompanion={onSelectCompanion}
          onLaunchCliCommand={onLaunchCliCommand}
          onNavigateTab={onNavigateTab}
          onRewardAgentMastery={(payload) =>
            onRecordDeploymentReward({
              toolName: payload.toolName,
              mode: 'assisted',
              deployedGotchis: [payload.companionId],
              xpPerGotchi: payload.xpEarned,
              bondDelta: payload.bondDelta,
              summary: payload.summary,
            })
          }
        />
      ) : (
      /* MAIN 12-COLUMN SPLIT: TOOL DIRECTORY (LEFT) + DEPLOYMENT CONSOLE (RIGHT) */
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: ALL TOOLS LIST WITH 6-GOTCHI PROFICIENCY BARS */}
        <section className="xl:col-span-7 space-y-3" aria-label="Available PlatyPiOS tools">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>
              Showing <strong className="text-slate-200">{filteredTools.length}</strong> of{' '}
              {PLATYPI_TOOL_CATALOG.length} tools
              {gotchiFilter !== 'all'
                ? ` · sorted by ${COMPANION_PROFILES.find((c) => c.id === gotchiFilter)?.name} proficiency`
                : ''}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[#5EEAD4] hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          {filteredTools.length === 0 ? (
            <div className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-200">
                No tools match the active search or filters.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-medium text-[#5EEAD4] hover:underline"
              >
                Show all {PLATYPI_TOOL_CATALOG.length} tools
              </button>
            </div>
          ) : (
            <div className="space-y-3" data-testid="tools-tab-list">
              {filteredTools.map((tool) => {
                const profile = allProfiles[tool.id];
                const isSelected = selectedTool.id === tool.id;
                const hostProbe = probeData?.toolStatus?.[tool.id];
                const repo = getToolOsRepo(tool);
                const repoLabel = formatToolOsRepoLabel(repo);
                const winSupport = getToolWindowsSupport(tool);
                const nhGate = evaluateCatalogToolNetHunterGate(tool.id, netHunterStatus);
                const nhLocked = nhGate.gated && !nhGate.usable;
                const hostText = nhGate.gated
                  ? nhGate.usable
                    ? 'NetHunter Verified'
                    : 'Requires NetHunter'
                  : hostProbe?.hostStatus === 'host-ready'
                    ? `Host Ready (${hostProbe.installedBinaries.slice(0, 2).join(', ')})`
                    : hostProbe?.hostStatus === 'web-ready'
                      ? 'Built-In Web Tool'
                      : winSupport.tier === 'windows-only'
                        ? 'Windows Native Installer'
                        : 'Web Ready · Pi 5 Apt';

                return (
                  <article
                    key={tool.id}
                    data-testid={`tools-card-${tool.id}`}
                    data-windows-support={winSupport.tier}
                    data-nethunter-locked={nhLocked ? 'true' : 'false'}
                    className={`rounded-xl border p-4 transition-colors space-y-3 ${
                      nhLocked
                        ? 'bg-[#0C1016] border-[#242E3B] opacity-85'
                        : isSelected
                          ? 'bg-[#121D26] border-[#14B8A6] ring-1 ring-[#14B8A6]/35'
                          : 'bg-[#11161D] border-[#222D3A] hover:border-[#334457]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                            {nhLocked && (
                              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                            )}
                            <span>{tool.name}</span>
                          </h2>
                          <span className="text-[11px] font-mono text-slate-400">
                            · {repoLabel} · {tool.category} · {hostText}
                          </span>
                        </div>
                        {nhGate.gated && (
                          <p
                            data-testid={`tools-card-nh-status-${tool.id}`}
                            className={`text-[11px] font-mono leading-snug ${
                              nhGate.usable ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {nhGate.badgeLabel} · {nhGate.detail}
                          </p>
                        )}
                        <p className="text-[11px] font-mono leading-snug">
                          <span
                            className={
                              winSupport.tier === 'windows-only'
                                ? 'text-emerald-300'
                                : winSupport.tier === 'native'
                                  ? 'text-sky-300'
                                  : winSupport.tier === 'wsl-or-pi5'
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                            }
                          >
                            {winSupport.label}
                          </span>
                          <span className="text-slate-400"> · {winSupport.note}</span>
                        </p>
                        {tool.kaliEquivalent && (
                          <p className="text-[11px] font-mono text-[#5EEAD4]">
                            Kali: {tool.kaliEquivalent}
                            {tool.kaliDomain ? ` · ${tool.kaliDomain}` : ''}
                          </p>
                        )}
                        {tool.parrotEquivalent && (
                          <p className="text-[11px] font-mono text-sky-300">
                            Parrot: {tool.parrotEquivalent}
                            {tool.parrotDomain ? ` · ${tool.parrotDomain}` : ''}
                          </p>
                        )}
                        {(() => {
                          const req = resolveToolAdapterRequirement(tool);
                          if (req.level === 'none') return null;
                          return (
                            <p
                              className={`inline-flex items-center gap-1 text-[10px] font-mono leading-snug ${
                                req.level === 'required' ? 'text-amber-300' : 'text-cyan-300'
                              }`}
                            >
                              <Usb className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                {req.level === 'required'
                                  ? req.title
                                  : req.title}
                              </span>
                            </p>
                          );
                        })()}
                      </div>

                      {/* 3-Mode Quick Launch Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid={`tools-card-manual-${tool.id}`}
                          disabled={nhLocked}
                          title={nhLocked ? nhGate.detail : `Launch ${tool.name} manually`}
                          onClick={() =>
                            void executeDeployment(tool, 'manual', [], {
                              launchWorkspaceImmediately: true,
                              openInTerminal: tool.tabId === 'terminal',
                            })
                          }
                          aria-label={`Launch ${tool.name} manually`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0B0F14] border border-[#24303D] text-slate-200 hover:text-white hover:border-[#E65C2E] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[#24303D] transition-colors whitespace-nowrap"
                        >
                          {nhLocked ? (
                            <Lock className="w-3 h-3" aria-hidden="true" />
                          ) : null}
                          <span>Manual</span>
                          {!nhLocked && <ArrowUpRight className="w-3 h-3" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          data-testid={`tools-card-assist-${tool.id}`}
                          disabled={nhLocked}
                          title={nhLocked ? nhGate.detail : `Assist ${tool.name} with Gotchis`}
                          onClick={() =>
                            handleSelectTool(tool, {
                              scrollOnSmall: true,
                              preferredMode: 'assisted',
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                            isSelected && deployMode === 'assisted' && !nhLocked
                              ? 'bg-[#14B8A6] text-[#042F2E]'
                              : 'bg-[#0F1E22] border border-[#14B8A6]/45 text-[#5EEAD4] hover:border-[#14B8A6]'
                          }`}
                        >
                          Gotchi Assist
                        </button>
                        <button
                          type="button"
                          data-testid={`tools-card-full-${tool.id}`}
                          disabled={isDeploying || nhLocked}
                          title={nhLocked ? nhGate.detail : `Run ${tool.name} autonomously`}
                          onClick={() =>
                            void executeDeployment(tool, 'full-gotchi', profile.recommendedSquadIds, {
                              launchWorkspaceImmediately: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#E65C2E] text-white hover:bg-[#D14D20] disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          Fully Gotchi Run
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{tool.summary}</p>

                    {/* Multi-Gotchi vs Solo Recommendation Strip */}
                    <div
                      className={`rounded-lg px-3 py-2 text-xs border ${
                        profile.bestWithMultiGotchi
                          ? 'bg-[#0B171A] border-[#14B8A6]/30 text-slate-200'
                          : 'bg-[#0B0F14] border-[#1E293B] text-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                        {profile.bestWithMultiGotchi ? (
                          <Users className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                        ) : (
                          <Bot className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        )}
                        <span
                          className={
                            profile.bestWithMultiGotchi ? 'text-[#5EEAD4]' : 'text-[#F8FAFC]'
                          }
                        >
                          {profile.synergyHeadline}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {profile.synergyReason}
                      </p>
                    </div>

                    {/* All 7 Gotchi Proficiency Ratings */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                      {profile.ratings.map((r) => {
                        const isFocused = gotchiFilter === r.companionId;
                        return (
                          <div
                            key={r.companionId}
                            className={`rounded-lg px-2.5 py-1.5 border ${
                              isFocused
                                ? 'bg-[#162230] border-[#38BDF8]'
                                : r.isInOptimalSquad
                                  ? 'bg-[#0D151E] border-[#2A3B4D]'
                                  : 'bg-[#0B0F14] border-[#1B2430]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px]">
                              <span className="font-semibold text-slate-100 truncate">
                                {r.companionName}
                              </span>
                              <span className="font-mono font-bold tabular-nums text-[#F8FAFC]">
                                {r.score}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[#1C2532] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${r.score}%`,
                                  backgroundColor: r.accentColor,
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-slate-400">
                              <span className="whitespace-nowrap">{r.tier}</span>
                              {r.isRecommendedLead ? (
                                <span className="font-mono text-[#5EEAD4] shrink-0">Lead</span>
                              ) : r.isInOptimalSquad ? (
                                <span className="font-mono text-sky-300 shrink-0">Squad</span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: STICKY DEPLOYMENT COMMAND CONSOLE */}
        <aside
          ref={consoleRef}
          aria-label="Tool Deployment Console"
          data-testid="tools-deployment-console"
          className="xl:col-span-5 xl:sticky xl:top-20 space-y-4"
        >
          <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-4">
            {/* Selected Tool Title */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-mono text-[#5EEAD4]">
                  <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Launch Console</span>
                </span>
                <span className="font-mono">
                  {formatToolOsRepoLabel(getToolOsRepo(selectedTool))} · {selectedTool.category}
                </span>
              </div>
              <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
                {selectedTool.name}
              </h2>
              {selectedTool.kaliEquivalent && (
                <p className="text-xs font-mono text-[#5EEAD4]">
                  Kali Suite: {selectedTool.kaliEquivalent}
                </p>
              )}
              {selectedTool.parrotEquivalent && (
                <p className="text-xs font-mono text-sky-300">
                  Parrot Suite: {selectedTool.parrotEquivalent}
                </p>
              )}
              <p className="text-xs text-slate-300 leading-relaxed">{selectedTool.summary}</p>
              <p className="text-[11px] font-mono leading-relaxed pt-0.5">
                <span
                  className={
                    selectedWinSupport.tier === 'windows-only'
                      ? 'text-emerald-300'
                      : selectedWinSupport.tier === 'native'
                        ? 'text-sky-300'
                        : selectedWinSupport.tier === 'wsl-or-pi5'
                          ? 'text-amber-300'
                          : 'text-rose-300'
                  }
                >
                  {selectedWinSupport.label}
                </span>
                <span className="text-slate-400"> — {selectedWinSupport.note}</span>
              </p>
              {selectedAdapterReq.level !== 'none' && (
                <div
                  className={`mt-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] flex items-start gap-1.5 ${
                    selectedAdapterReadiness.severity === 'blocked'
                      ? 'border-amber-500/45 bg-amber-500/10 text-amber-100'
                      : selectedAdapterReadiness.severity === 'warning'
                        ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-100'
                        : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                  }`}
                >
                  <Usb className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">{selectedAdapterReadiness.alertTitle}:</strong>{' '}
                    {selectedAdapterReadiness.matchedAdapters.length > 0
                      ? selectedAdapterReadiness.alertMessage
                      : selectedAdapterReq.plainEnglishReason}
                  </span>
                </div>
              )}
            </div>

            {/* Permission / Host Status Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-y border-[#1E293B] text-xs font-mono">
              <span
                className={
                  selectedHostProbe?.hostStatus === 'host-ready' ||
                  selectedHostProbe?.hostStatus === 'web-ready'
                    ? 'text-emerald-300'
                    : 'text-sky-300'
                }
              >
                {selectedHostProbe?.hostStatus === 'host-ready'
                  ? `Host Ready (${selectedHostProbe.installedBinaries.join(', ')})`
                  : selectedHostProbe?.hostStatus === 'web-ready'
                    ? 'Built-In Web Tool Ready'
                    : selectedWinSupport.tier === 'windows-only'
                      ? 'Windows Native Installer / Driver'
                      : 'Web Bridge Ready · Pi 5 Apt'}
              </span>

              {selectedPermState.ready ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Permissions Ready</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onEnableFullToolAccess}
                  className="text-amber-300 hover:text-amber-200 underline"
                >
                  Unlock Permissions
                </button>
              )}
            </div>

            {/* 3-MODE DEPLOYMENT SELECTOR */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-200">Choose Launch Mode</div>
              <div
                role="tablist"
                aria-label="Tool launch mode"
                className="grid grid-cols-3 gap-1 p-1 bg-[#0B0F14] border border-[#24303D] rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={deployMode === 'manual'}
                  data-testid="deploy-mode-manual"
                  onClick={() => setDeployMode('manual')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    deployMode === 'manual'
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Manual</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deployMode === 'assisted'}
                  data-testid="deploy-mode-assisted"
                  onClick={() => setDeployMode('assisted')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    deployMode === 'assisted'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Gotchi Assist</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deployMode === 'full-gotchi'}
                  data-testid="deploy-mode-full-gotchi"
                  onClick={() => setDeployMode('full-gotchi')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    deployMode === 'full-gotchi'
                      ? 'bg-[#14B8A6] text-[#042F2E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Fully Gotchi</span>
                </button>
              </div>

              {/* MODE 1: MANUAL */}
              {deployMode === 'manual' && (
                <div className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-3.5 space-y-3 text-xs">
                  <p className="text-slate-300 leading-relaxed">
                    Launch <strong className="text-slate-100">{selectedTool.name}</strong> directly
                    yourself with full manual control and zero Gotchi automation.
                  </p>
                  {selectedTool.cliStarterCommand && (
                    <div className="font-mono text-[11px] text-[#5EEAD4] bg-[#090D12] border border-[#1E293B] rounded px-2.5 py-1.5">
                      CLI Check: {selectedTool.cliStarterCommand}
                    </div>
                  )}
                  {(() => {
                    const selNhGate = evaluateCatalogToolNetHunterGate(selectedTool.id, netHunterStatus);
                    const selNhLocked = selNhGate.gated && !selNhGate.usable;
                    return (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          data-testid="execute-deploy-btn"
                          disabled={isDeploying || selNhLocked}
                          title={selNhLocked ? selNhGate.detail : undefined}
                          onClick={() =>
                            void executeDeployment(selectedTool, 'manual', [], {
                              launchWorkspaceImmediately: true,
                              openInTerminal: selectedTool.tabId === 'terminal',
                            })
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-bold disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          {selNhLocked && <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          <span>{selNhLocked ? 'Locked · NetHunter Missing' : 'Launch Tool Manually'}</span>
                          {!selNhLocked && <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />}
                        </button>
                        {selectedTool.cliStarterCommand && selectedTool.tabId !== 'terminal' && (
                          <button
                            type="button"
                            disabled={selNhLocked}
                            title={selNhLocked ? selNhGate.detail : undefined}
                            onClick={() =>
                              void executeDeployment(selectedTool, 'manual', [], {
                                launchWorkspaceImmediately: true,
                                openInTerminal: true,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#2A3748] bg-[#11161D] hover:border-[#38BDF8] text-[#5EEAD4] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                          >
                            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Manual Kali CLI</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* MODE 2: MANUAL WITH GOTCHI AGENT ASSISTANCE */}
              {deployMode === 'assisted' && (
                <div className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-200 font-medium">
                      Pick Gotchi agent(s) to assist your manual run:
                    </span>
                    <button
                      type="button"
                      data-testid="select-optimal-squad-btn"
                      onClick={() => setChosenGotchis([...selectedProfile.recommendedSquadIds])}
                      className="text-[11px] font-semibold text-[#5EEAD4] hover:underline"
                    >
                      Select Optimal {selectedProfile.bestWithMultiGotchi ? 'Squad' : 'Lead'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedProfile.ratings.map((r) => {
                      const checked = chosenGotchis.includes(r.companionId);
                      return (
                        <button
                          key={r.companionId}
                          type="button"
                          data-testid={`pick-gotchi-${r.companionId}`}
                          aria-pressed={checked}
                          onClick={() => toggleChosenGotchi(r.companionId)}
                          className={`text-left p-2.5 rounded-lg border transition-colors ${
                            checked
                              ? 'bg-[#0F1E22] border-[#14B8A6] text-white'
                              : 'bg-[#090D12] border-[#1E293B] text-slate-300 hover:border-[#334155]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-semibold truncate">{r.companionName}</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                              <span>{r.score}%</span>
                              {checked && <Check className="w-3.5 h-3.5 text-[#14B8A6]" />}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {r.tier} · {r.toolRole}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Gotchi Agent Assist Brief */}
                  <div
                    data-testid="gotchi-agent-assist-brief"
                    className="rounded-lg bg-[#090D12] border border-[#1E293B] px-3 py-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-slate-300 font-semibold">Gotchi Agent Assist Brief</span>
                      <span className="text-[#5EEAD4] font-bold tabular-nums">
                        {liveAssistBrief.combinedProficiency}%
                        {liveAssistBrief.synergyBonusPercent > 0
                          ? ` (+${liveAssistBrief.synergyBonusPercent}% synergy)`
                          : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {liveAssistBrief.agentCoachNote}
                    </p>
                    {liveAssistBrief.assistingGotchis.length > 0 && (
                      <ul className="space-y-1 border-t border-[#18222E] pt-1.5">
                        {liveAssistBrief.assistingGotchis.map((g) => (
                          <li key={g.companionId} className="text-[11px] text-slate-400 leading-relaxed">
                            <span className="text-slate-200 font-semibold">
                              {g.companionName} ({g.tier} · {g.score}%):
                            </span>{' '}
                            {g.guidance}
                          </li>
                        ))}
                      </ul>
                    )}
                    <ul className="space-y-1 border-t border-[#18222E] pt-1.5 text-[11px] text-slate-400">
                      {liveAssistBrief.preflightChecklist.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))}
                    </ul>
                    <div className="font-mono text-[11px] text-[#5EEAD4] bg-[#06090E] border border-[#1B2634] rounded px-2 py-1 truncate">
                      {liveAssistBrief.recommendedCommand}
                    </div>
                  </div>

                  {(() => {
                    const selNhGate = evaluateCatalogToolNetHunterGate(selectedTool.id, netHunterStatus);
                    const selNhLocked = selNhGate.gated && !selNhGate.usable;
                    return (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          data-testid="execute-deploy-btn"
                          disabled={isDeploying || chosenGotchis.length === 0 || selNhLocked}
                          title={selNhLocked ? selNhGate.detail : undefined}
                          onClick={() =>
                            void executeDeployment(selectedTool, 'assisted', chosenGotchis, {
                              launchWorkspaceImmediately: false,
                            })
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity whitespace-nowrap"
                        >
                          {isDeploying ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : selNhLocked ? (
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {selNhLocked
                              ? 'Locked · NetHunter Missing'
                              : `Manual Run + ${chosenGotchis.length || 1} Gotchi Assist`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={chosenGotchis.length === 0 || selNhLocked}
                          title={selNhLocked ? selNhGate.detail : undefined}
                          onClick={() =>
                            void executeDeployment(selectedTool, 'assisted', chosenGotchis, {
                              launchWorkspaceImmediately: true,
                              openInTerminal: selectedTool.tabId === 'terminal',
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg border border-[#2A3748] bg-[#11161D] hover:border-[#14B8A6] text-slate-200 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          <span>Assist &amp; Open</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* MODE 3: FULLY GOTCHI AUTONOMOUS RUN */}
              {deployMode === 'full-gotchi' && (
                <div className="rounded-lg bg-[#0B0F14] border border-[#1E293B] p-3.5 space-y-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-[#5EEAD4]">
                      Autonomous Squad: {selectedProfile.recommendedSquadIds.map((id) => selectedProfile.ratingsById[id].companionName).join(' + ')}
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      Dispatches the optimal Gotchi lead
                      {selectedProfile.bestWithMultiGotchi ? ' and multi-Gotchi squad' : ''} to
                      run live safe diagnostics, verify host readiness, and stage the tool for you.
                    </p>
                  </div>

                  <ol className="space-y-1.5 border-t border-[#1E293B] pt-2.5">
                    {selectedProfile.deploymentPhases.map((phase) => (
                      <li key={phase.step} className="text-[11px] leading-relaxed text-slate-300">
                        <span className="font-mono font-bold text-[#5EEAD4]">
                          0{phase.step}. {phase.phaseTitle}:
                        </span>{' '}
                        {phase.detail}
                      </li>
                    ))}
                  </ol>

                  {(() => {
                    const selNhGate = evaluateCatalogToolNetHunterGate(selectedTool.id, netHunterStatus);
                    const selNhLocked = selNhGate.gated && !selNhGate.usable;
                    return (
                      <button
                        type="button"
                        data-testid="execute-deploy-btn"
                        disabled={isDeploying || selNhLocked}
                        title={selNhLocked ? selNhGate.detail : undefined}
                        onClick={() =>
                          void executeDeployment(
                            selectedTool,
                            'full-gotchi',
                            selectedProfile.recommendedSquadIds,
                            { launchWorkspaceImmediately: false }
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed transition-opacity whitespace-nowrap"
                      >
                        {isDeploying ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : selNhLocked ? (
                          <Lock className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Bot className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>
                          {isDeploying
                            ? 'Executing Fully Gotchi Run…'
                            : selNhLocked
                              ? 'Locked · NetHunter Missing'
                              : `Launch Fully Gotchi Run (${liveDeploymentEval.combinedProficiency}% Rating)`}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* LIVE DEPLOYMENT RECEIPT & OUTPUT */}
            {activeReceipt && activeReceipt.toolId === selectedTool.id && (
              <div
                data-testid="tools-deployment-receipt"
                className="rounded-xl bg-[#091517] border border-[#14B8A6]/45 p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Run Logged</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#5EEAD4] uppercase">
                    {formatModeLabel(activeReceipt.mode)}
                  </span>
                </div>
                <p className="text-slate-200 leading-relaxed">{activeReceipt.summary}</p>
                {activeReceipt.xpAwardedPerGotchi > 0 && (
                  <div className="font-mono text-[11px] text-emerald-300">
                    +{activeReceipt.xpAwardedPerGotchi} XP · +{activeReceipt.bondDelta} Bond awarded
                    to{' '}
                    {activeReceipt.deployedGotchis
                      .map((id) => selectedProfile.ratingsById[id]?.companionName ?? id)
                      .join(', ')}
                  </div>
                )}
                {activeReceipt.cliOutputPreview && (
                  <pre className="p-2.5 rounded-lg bg-[#070B10] border border-[#1E293B] text-[11px] font-mono text-slate-300 overflow-x-auto max-h-44 whitespace-pre-wrap break-words">
                    <code>{activeReceipt.cliOutputPreview}</code>
                  </pre>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchTool(selectedTool, selectedTool.tabId === 'terminal')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>
                      {selectedTool.tabId === 'terminal' ? 'Open in Kali CLI' : 'Open Tool Workspace'}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RECENT DEPLOYMENTS LOG */}
          {history.length > 0 && (
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold text-[#F8FAFC]">Recent Tool Runs</h3>
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="divide-y divide-[#1E293B]">
                {history.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2 first:pt-0 last:pb-0 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100 truncate">{item.toolName}</span>
                      <span className="font-mono text-[10px] text-[#5EEAD4] uppercase shrink-0">
                        {formatModeLabel(item.mode)}
                        {item.combinedProficiency > 0 ? ` · ${item.combinedProficiency}%` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{item.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
      )}

      {/* EXTERNAL HARDWARE ADAPTER REQUIRED ALERT DIALOG */}
      {pendingAdapterAlert && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="external-adapter-alert-title"
          data-testid="external-adapter-alert"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-xl rounded-2xl border border-amber-500/60 bg-[#0D131A] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="rounded-lg border border-amber-500/50 bg-amber-500/15 p-2 shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-300" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h2
                    id="external-adapter-alert-title"
                    className="text-base font-bold text-amber-200"
                  >
                    {pendingAdapterAlert.readiness.alertTitle}
                  </h2>
                  <p className="text-xs font-mono text-slate-300 truncate">
                    Tool paused: {pendingAdapterAlert.tool.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss adapter alert"
                onClick={() => setPendingAdapterAlert(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-[#1A2430] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed">
              {pendingAdapterAlert.readiness.alertMessage}
            </p>

            {pendingAdapterAlert.readiness.requirement.recommendedHardware.length > 0 && (
              <div className="rounded-xl border border-[#22303D] bg-[#090E14] p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-[#5EEAD4]">
                  Compatible External Hardware Examples
                </div>
                <ul className="space-y-1 text-[11px] font-mono text-slate-300">
                  {pendingAdapterAlert.readiness.requirement.recommendedHardware.map((hw) => (
                    <li key={hw} className="flex items-start gap-1.5">
                      <Usb className="w-3 h-3 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{hw}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {pendingAdapterAlert.readiness.recommendedAction}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="adapter-alert-rescan-btn"
                disabled={rescanningAdapters}
                onClick={() => void handleRescanPendingAlert()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] hover:bg-[#2DD4BF] disabled:opacity-60 text-xs font-bold transition-colors whitespace-nowrap"
              >
                {rescanningAdapters ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Re-Scan Adapters</span>
              </button>

              {onNavigateTab && (
                <>
                  <button
                    type="button"
                    data-testid="adapter-alert-drivers-btn"
                    onClick={() => {
                      setPendingAdapterAlert(null);
                      onNavigateTab('drivers');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2B3B4C] bg-[#121A24] hover:border-[#14B8A6] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Cpu className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                    <span>Open Drivers &amp; USB Setup</span>
                  </button>
                  <button
                    type="button"
                    data-testid="adapter-alert-hardware-btn"
                    onClick={() => {
                      setPendingAdapterAlert(null);
                      onNavigateTab('hardware');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2B3B4C] bg-[#121A24] hover:border-[#14B8A6] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    <span>Open Hardware Inventory</span>
                  </button>
                </>
              )}

              <button
                type="button"
                data-testid="adapter-alert-continue-btn"
                onClick={() => {
                  const current = pendingAdapterAlert;
                  setPendingAdapterAlert(null);
                  void executeDeployment(current.tool, current.mode, current.supportIds, {
                    ...current.options,
                    skipAdapterCheck: true,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
              >
                Continue via Software / Bridge
              </button>

              <button
                type="button"
                data-testid="adapter-alert-dismiss-btn"
                onClick={() => setPendingAdapterAlert(null)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white transition-colors ml-auto"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
