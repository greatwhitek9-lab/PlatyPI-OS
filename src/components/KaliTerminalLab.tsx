import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FileCode2,
  FolderOpen,
  Monitor,
  Play,
  RefreshCw,
  Save,
  Search,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { HackersKeyboard } from './HackersKeyboard';
import { downloadTextFile } from '../utils/browserDownload';
import {
  SEC_LISTS_DATABASE,
  generateCustomWordlist,
  type WordlistMetadata,
} from '../utils/wordlistsDatabase';
import type { CompanionId } from '../data/seedData';
import {
  PLATYPI_TOOL_CATALOG,
  type PlatyPiToolSpec,
} from '../utils/platypiToolsAndA11y';
import {
  buildAllToolGotchiProfiles,
  buildGotchiAgentAssistBrief,
  createToolDeploymentReceipt,
  evaluateChosenDeployment,
  type ToolDeploymentMode,
  type ToolGotchiProfile,
} from '../utils/gotchiToolDeploymentEngine';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';
import {
  CODE_LANGUAGE_SPECS,
  type CodeLanguageId,
  type CrossOsToolSpec,
  formatKaliPromptLines,
  KALI_AUTOCOMPLETE_COMMANDS,
  KALI_STARTER_SCRIPTS,
  type SecurityToolCategory,
  type SecurityToolOsScope,
} from '../utils/kaliTerminalEngine';
import type {
  CrossOsToolsProbeResult,
  KaliCliExecResult,
  SandboxFileEntry,
} from '../utils/kaliSandboxServer';
import { validateNaturalLanguageDefensiveGoal } from '../utils/nlSandboxCommandLogic';

interface TerminalLogEntry {
  id: string;
  cwd: string;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

const SESSION_STORAGE_KEY = 'platypi_kali_terminal_session_id';

function getOrCreateClientSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `kali-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'kali-default';
  }
}

export interface PendingKaliCliCommand {
  command: string;
  label?: string;
  nonce: number;
}

export interface KaliTerminalLabProps {
  pendingCliCommand?: PendingKaliCliCommand | null;
  onConsumePendingCliCommand?: () => void;
  activeCompanion?: CompanionId;
  unlockedStages?: Record<CompanionId, number>;
  companionXp?: Record<CompanionId, number>;
  onRecordDeploymentReward?: (payload: {
    toolName: string;
    mode: ToolDeploymentMode;
    deployedGotchis: CompanionId[];
    xpPerGotchi: number;
    bondDelta: number;
    summary: string;
  }) => void;
}

const DEFAULT_STAGE_MAP: Record<CompanionId, number> = {
  platygotchi: 1,
  koalagotchi: 1,
  gatorgotchi: 1,
  dingogotchi: 1,
  echidnagotchi: 1,
  wombatgotchi: 1,
  tassiegotchi: 1,
  cassogotchi: 1,
  netgotchi: 1,
};

const DEFAULT_XP_MAP: Record<CompanionId, number> = {
  platygotchi: 0,
  koalagotchi: 0,
  gatorgotchi: 0,
  dingogotchi: 0,
  echidnagotchi: 0,
  wombatgotchi: 0,
  tassiegotchi: 0,
  cassogotchi: 0,
  netgotchi: 0,
};

const SHORT_GOTCHI_NAME: Record<CompanionId, string> = {
  platygotchi: 'Platy',
  koalagotchi: 'Koala',
  gatorgotchi: 'Gator',
  dingogotchi: 'Dingo',
  echidnagotchi: 'Echidna',
  wombatgotchi: 'Wombat',
  tassiegotchi: 'Tassie',
  cassogotchi: 'Casso',
  netgotchi: 'Casso',
};

const ARSENAL_CATEGORY_FILTERS: Array<{ id: 'all' | SecurityToolCategory; label: string }> = [
  { id: 'all', label: 'All Domains' },
  { id: 'recon', label: 'Recon & OSINT' },
  { id: 'web', label: 'Web & Vuln' },
  { id: 'wireless', label: 'Wireless & RF' },
  { id: 'credentials', label: 'Passwords & AD' },
  { id: 'reverse', label: 'Reverse & Mobile' },
  { id: 'forensics', label: 'Forensics' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'reporting', label: 'Reporting' },
  { id: 'defense', label: 'Defense & Privacy' },
];

export const KaliTerminalLab: React.FC<KaliTerminalLabProps> = ({
  pendingCliCommand = null,
  onConsumePendingCliCommand,
  activeCompanion = 'platygotchi',
  unlockedStages = DEFAULT_STAGE_MAP,
  companionXp = DEFAULT_XP_MAP,
  onRecordDeploymentReward,
}) => {
  const [sessionId] = useState<string>(() => getOrCreateClientSessionId());
  const [displayCwd, setDisplayCwd] = useState<string>('~');
  const [files, setFiles] = useState<SandboxFileEntry[]>([]);
  const [toolsProbe, setToolsProbe] = useState<CrossOsToolsProbeResult | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [statusError, setStatusError] = useState<string>('');

  // Terminal State
  const [cliInput, setCliInput] = useState<string>('');
  const [cliRunning, setCliRunning] = useState<boolean>(false);
  const [cliHistory, setCliHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [transcript, setTranscript] = useState<TerminalLogEntry[]>([
    {
      id: 'boot-banner',
      cwd: '~',
      command: 'kali-tools',
      stdout:
        'PlatyPiOS v1.1 Kali & Parrot Security Workbench initialized.\n' +
        'Real runtimes active: bash (/usr/bin/bash) · python3 (/usr/bin/python3) · node (/usr/local/bin/node)\n' +
        'Type "help" for shell commands, "tools" for Kali/Parrot/Windows tools, or launch manually / Gotchi Assist / Fully Gotchi below.',
      stderr: '',
      exitCode: 0,
      durationMs: 0,
    },
  ]);

  // Multi-Language Code IDE State
  const [language, setLanguage] = useState<CodeLanguageId>('python');
  const initialScript = useMemo(
    () => KALI_STARTER_SCRIPTS.find((s) => s.language === 'python') ?? KALI_STARTER_SCRIPTS[0],
    []
  );
  const [filename, setFilename] = useState<string>(initialScript.filename);
  const [code, setCode] = useState<string>(initialScript.code);
  const [codeRunning, setCodeRunning] = useState<boolean>(false);
  const [codeSaving, setCodeSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [codeResult, setCodeResult] = useState<{
    ok: boolean;
    language: CodeLanguageId;
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  } | null>(null);

  // Natural Language Defensive Script Generator + Sandbox Runner State
  const [nlPrompt, setNlPrompt] = useState<string>('');
  const [nlLanguage, setNlLanguage] = useState<CodeLanguageId>('python');
  const [nlAutoRun, setNlAutoRun] = useState<boolean>(true);
  const [nlGenerating, setNlGenerating] = useState<boolean>(false);
  const [nlFeedback, setNlFeedback] = useState<{
    tone: 'ok' | 'blocked' | 'error';
    title: string;
    message: string;
    engineLabel?: string;
    checklist?: string[];
  } | null>(null);

  // Cross-OS Security Tool Bridge State
  const [osFilter, setOsFilter] = useState<'all' | SecurityToolOsScope>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SecurityToolCategory>('all');
  const [toolSearch, setToolSearch] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Gotchi Agent Assist State
  const [assistState, setAssistState] = useState<{
    tool: CrossOsToolSpec;
    platypiTool: PlatyPiToolSpec;
    profile: ToolGotchiProfile;
    chosenGotchis: CompanionId[];
  } | null>(null);

  // SecLists & Wordlists Vault State
  const [wlCategory, setWlCategory] = useState<'All' | WordlistMetadata['category']>('All');
  const [wlSearch, setWlSearch] = useState<string>('');
  const [stagingWlId, setStagingWlId] = useState<string | null>(null);
  const [wlNotice, setWlNotice] = useState<string>('');
  const [customSeeds, setCustomSeeds] = useState<string>('platypi, openwrt, wireless, biscuit');
  const [customNumbers, setCustomNumbers] = useState<boolean>(true);
  const [customSpecial, setCustomSpecial] = useState<boolean>(true);
  const [customLeet, setCustomLeet] = useState<boolean>(true);
  const [customPreview, setCustomPreview] = useState<string[]>([]);

  const terminalBottomRef = useRef<HTMLDivElement | null>(null);
  const cliInputRef = useRef<HTMLInputElement | null>(null);
  const assistBarRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedNonceRef = useRef<number | null>(null);

  const allProfiles = useMemo(
    () => buildAllToolGotchiProfiles({ unlockedStages, companionXp }),
    [unlockedStages, companionXp]
  );

  const catalogById = useMemo(
    () => new Map(PLATYPI_TOOL_CATALOG.map((item) => [item.id, item])),
    []
  );

  const resolveToolContext = useCallback(
    (tool: CrossOsToolSpec): { platypiTool: PlatyPiToolSpec; profile: ToolGotchiProfile } => {
      const platypiTool =
        (tool.platypiToolId ? catalogById.get(tool.platypiToolId) : undefined) ??
        catalogById.get('kali-cli-terminal') ??
        PLATYPI_TOOL_CATALOG[0];
      const profile = allProfiles[platypiTool.id];
      return { platypiTool, profile };
    },
    [catalogById, allProfiles]
  );

  const loadSnapshot = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError('');
    try {
      const res = await fetch(`/api/terminal/status?sessionId=${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to load Kali sandbox environment.');
      }
      setDisplayCwd(data.displayCwd || '~');
      setFiles(Array.isArray(data.files) ? data.files : []);
      setToolsProbe(data.toolsProbe ?? null);
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Unable to reach terminal sandbox.');
    } finally {
      setLoadingStatus(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    terminalBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript]);

  const runCliCommand = useCallback(
    async (rawCommand: string, options?: { modeBanner?: string }) => {
      const cmd = rawCommand.trim();
      if (!cmd || cliRunning) return;

      const prevCwd = displayCwd;
      setCliRunning(true);
      setCliHistory((prev) => [...prev.slice(-79), cmd]);
      setHistoryIndex(-1);
      setCliInput('');

      try {
        const res = await fetch('/api/terminal/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, command: cmd }),
        });
        const data: KaliCliExecResult = await res.json();
        if (data.displayCwd) setDisplayCwd(data.displayCwd);
        if (Array.isArray(data.files)) setFiles(data.files);

        if (data.clear) {
          setTranscript([]);
          return;
        }

        const bannerPrefix = options?.modeBanner ? `${options.modeBanner}\n` : '';
        setTranscript((prev) => [
          ...prev.slice(-80),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            cwd: prevCwd,
            command: cmd,
            stdout: `${bannerPrefix}${data.stdout || ''}`.trimEnd(),
            stderr: data.stderr || '',
            exitCode: typeof data.exitCode === 'number' ? data.exitCode : 0,
            durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
          },
        ]);
      } catch (err: unknown) {
        setTranscript((prev) => [
          ...prev.slice(-80),
          {
            id: `${Date.now()}-err`,
            cwd: prevCwd,
            command: cmd,
            stdout: options?.modeBanner ?? '',
            stderr: err instanceof Error ? err.message : 'Network error running Kali CLI command.',
            exitCode: 1,
            durationMs: 0,
          },
        ]);
      } finally {
        setCliRunning(false);
        cliInputRef.current?.focus();
      }
    },
    [cliRunning, displayCwd, sessionId]
  );

  const handleVirtualKeyInsert = useCallback((text: string) => {
    setCliInput((prev) => prev + text);
    cliInputRef.current?.focus();
  }, []);

  const handleVirtualSpecialKey = useCallback(
    (keyName: string) => {
      if (keyName === 'Backspace') {
        setCliInput((prev) => prev.slice(0, -1));
      } else if (keyName === 'Tab') {
        const matched = KALI_AUTOCOMPLETE_COMMANDS.find((c) => c.startsWith(cliInput.trim()));
        if (matched) setCliInput(matched);
      } else if (keyName === 'Esc') {
        setCliInput('');
      } else if (keyName === 'ArrowUp') {
        if (cliHistory.length === 0) return;
        const nextIdx = historyIndex < cliHistory.length - 1 ? historyIndex + 1 : historyIndex;
        setHistoryIndex(nextIdx);
        setCliInput(cliHistory[cliHistory.length - 1 - nextIdx] || '');
      } else if (keyName === 'ArrowDown') {
        if (historyIndex > 0) {
          const nextIdx = historyIndex - 1;
          setHistoryIndex(nextIdx);
          setCliInput(cliHistory[cliHistory.length - 1 - nextIdx] || '');
        } else {
          setHistoryIndex(-1);
          setCliInput('');
        }
      } else if (keyName.startsWith('ctrl+')) {
        const char = keyName.split('+')[1];
        if (char === 'c') {
          setTranscript((prev) => [
            ...prev,
            {
              id: `${Date.now()}-ctrlc`,
              cwd: displayCwd,
              command: `${cliInput}^C`,
              stdout: '',
              stderr: '^C',
              exitCode: 130,
              durationMs: 0,
            },
          ]);
          setCliInput('');
        } else if (char === 'z') {
          setCliInput('');
        }
      }
      cliInputRef.current?.focus();
    },
    [cliInput, cliHistory, historyIndex, displayCwd]
  );

  const [keyboardMinimized, setKeyboardMinimized] = useState(false);

  const handleManualLaunchTool = useCallback(
    async (tool: CrossOsToolSpec) => {
      const { platypiTool, profile } = resolveToolContext(tool);
      const receipt = createToolDeploymentReceipt({
        tool: platypiTool,
        profile,
        mode: 'manual',
        chosenGotchiIds: [],
        cliCommandExecuted: tool.safeCommandExample,
      });
      onRecordDeploymentReward?.({
        toolName: tool.name,
        mode: 'manual',
        deployedGotchis: [],
        xpPerGotchi: 0,
        bondDelta: 0,
        summary: receipt.summary,
      });
      await runCliCommand(tool.safeCommandExample, {
        modeBanner: `[MANUAL RUN · ${tool.name} (${tool.kaliEquivalent})]`,
      });
    },
    [resolveToolContext, onRecordDeploymentReward, runCliCommand]
  );

  const handleOpenAssistTool = useCallback(
    (tool: CrossOsToolSpec) => {
      const { platypiTool, profile } = resolveToolContext(tool);
      const initialIds =
        profile.recommendedSquadIds.length > 0
          ? [...profile.recommendedSquadIds]
          : [activeCompanion];
      setAssistState({
        tool,
        platypiTool,
        profile,
        chosenGotchis: initialIds,
      });
      window.setTimeout(() => {
        assistBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    },
    [resolveToolContext, activeCompanion]
  );

  const handleRunAssistedTool = useCallback(async () => {
    if (!assistState) return;
    const { tool, platypiTool, profile, chosenGotchis } = assistState;
    const evalResult = evaluateChosenDeployment(profile, 'assisted', chosenGotchis);
    const brief = buildGotchiAgentAssistBrief(platypiTool, profile, chosenGotchis);
    const names = evalResult.deployedGotchis
      .map((id) => profile.ratingsById[id]?.companionName ?? id)
      .join(' + ');

    const receipt = createToolDeploymentReceipt({
      tool: platypiTool,
      profile,
      mode: 'assisted',
      chosenGotchiIds: chosenGotchis,
      cliCommandExecuted: tool.safeCommandExample,
    });
    onRecordDeploymentReward?.({
      toolName: tool.name,
      mode: 'assisted',
      deployedGotchis: receipt.deployedGotchis,
      xpPerGotchi: receipt.xpAwardedPerGotchi,
      bondDelta: receipt.bondDelta,
      summary: receipt.summary,
    });

    const runId = startGotchiRun({
      title: `${tool.name} (Assisted Run)`,
      mode: 'assisted',
      gotchiName: names,
      toolName: tool.name,
      command: tool.safeCommandExample,
      plainEnglishStep: formatPlainEnglishStep(
        names,
        tool.name,
        'assisting you with a guided command',
        tool.safeCommandExample
      ),
      input: {
        command: tool.safeCommandExample,
        proficiency: `${evalResult.combinedProficiency}%`,
        coachNote: brief.agentCoachNote,
      },
      progressTotal: 2,
      autoOpen: true,
    });

    await runCliCommand(tool.safeCommandExample, {
      modeBanner:
        `[GOTCHI ASSIST · ${names} · ${evalResult.combinedProficiency}%` +
        `${evalResult.synergyBonusPercent > 0 ? ` (+${evalResult.synergyBonusPercent}% synergy)` : ''}]\n` +
        `Coach: ${brief.agentCoachNote}`,
    });

    finishGotchiRun(runId, {
      status: 'completed',
      summary: `${names} completed assisted run of ${tool.name}. Check the Kali terminal pane for raw stdout.`,
      output: { executedCommand: tool.safeCommandExample, coachNote: brief.agentCoachNote },
    });
  }, [assistState, onRecordDeploymentReward, runCliCommand]);

  const handleFullGotchiRun = useCallback(
    async (tool: CrossOsToolSpec) => {
      const { platypiTool, profile } = resolveToolContext(tool);
      const squadIds = [...profile.recommendedSquadIds];
      const evalResult = evaluateChosenDeployment(profile, 'full-gotchi', squadIds);
      const squadNames = evalResult.deployedGotchis
        .map((id) => profile.ratingsById[id]?.companionName ?? id)
        .join(' + ');

      const runId = startGotchiRun({
        title: `${tool.name} (Full Auto Squad)`,
        mode: 'full-auto',
        gotchiName: squadNames,
        toolName: tool.name,
        command: tool.safeCommandExample,
        plainEnglishStep: formatPlainEnglishStep(
          squadNames,
          tool.name,
          'running full autonomous command',
          tool.safeCommandExample
        ),
        input: {
          command: tool.safeCommandExample,
          squad: squadNames,
          synergyBonus: `+${evalResult.synergyBonusPercent}%`,
        },
        progressTotal: 2,
        autoOpen: true,
      });

      const receipt = createToolDeploymentReceipt({
        tool: platypiTool,
        profile,
        mode: 'full-gotchi',
        chosenGotchiIds: squadIds,
        cliCommandExecuted: tool.safeCommandExample,
      });
      onRecordDeploymentReward?.({
        toolName: tool.name,
        mode: 'full-gotchi',
        deployedGotchis: receipt.deployedGotchis,
        xpPerGotchi: receipt.xpAwardedPerGotchi,
        bondDelta: receipt.bondDelta,
        summary: receipt.summary,
      });

      logGotchiEvent(runId, {
        kind: 'step',
        toolName: tool.name,
        summary: `${squadNames} deployed at ${evalResult.combinedProficiency}% proficiency.`,
        progressDone: 1,
      });

      await runCliCommand(tool.safeCommandExample, {
        modeBanner:
          `[FULLY GOTCHI RUN · ${squadNames} · ${evalResult.combinedProficiency}%` +
          `${evalResult.synergyBonusPercent > 0 ? ` (+${evalResult.synergyBonusPercent}% synergy)` : ''}]`,
      });

      finishGotchiRun(runId, {
        status: 'completed',
        summary: `${squadNames} completed autonomous execution of ${tool.name}.`,
        output: { summary: receipt.summary, xpPerGotchi: receipt.xpAwardedPerGotchi },
      });
    },
    [resolveToolContext, onRecordDeploymentReward, runCliCommand]
  );

  const handleCliKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void runCliCommand(cliInput);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cliHistory.length === 0) return;
      const nextIdx = historyIndex < 0 ? cliHistory.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setCliInput(cliHistory[nextIdx] || '');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex < 0) return;
      if (historyIndex >= cliHistory.length - 1) {
        setHistoryIndex(-1);
        setCliInput('');
      } else {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setCliInput(cliHistory[nextIdx] || '');
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const parts = cliInput.split(/\s+/);
      const fragment = parts[parts.length - 1] || '';
      if (!fragment) return;

      const fileCandidates = files.map((f) => f.path.replace(/^~\//, ''));
      const pool =
        parts.length <= 1
          ? KALI_AUTOCOMPLETE_COMMANDS
          : [...fileCandidates, ...files.map((f) => f.name)];
      const match = pool.find((item) => item.startsWith(fragment));
      if (match) {
        parts[parts.length - 1] = match;
        setCliInput(parts.join(' '));
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      setTranscript([]);
    }
  };

  const handleSelectLanguage = (nextLang: CodeLanguageId) => {
    setLanguage(nextLang);
    setSaveMessage('');
    const starter = KALI_STARTER_SCRIPTS.find((s) => s.language === nextLang);
    if (starter) {
      setFilename(starter.filename);
      setCode(starter.code);
    }
  };

  const handleOpenWorkspaceFile = async (entry: SandboxFileEntry) => {
    if (entry.type === 'dir') {
      void runCliCommand(`cd ${entry.path}`);
      return;
    }
    try {
      const res = await fetch(
        `/api/terminal/file?sessionId=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(entry.path)}`
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSaveMessage(data?.error || 'Could not open file.');
        return;
      }
      const cleanRel = String(data.path || entry.path).replace(/^~\//, '');
      setFilename(cleanRel);
      setCode(String(data.content || ''));
      if (cleanRel.endsWith('.py')) setLanguage('python');
      else if (cleanRel.endsWith('.js')) setLanguage('javascript');
      else if (cleanRel.endsWith('.sh')) setLanguage('bash');
      setSaveMessage(`Loaded ${data.path}`);
    } catch {
      setSaveMessage('Failed to load file from sandbox.');
    }
  };

  const handleSaveCode = async () => {
    if (!filename.trim() || codeSaving) return;
    setCodeSaving(true);
    setSaveMessage('');
    try {
      const res = await fetch('/api/terminal/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          path: filename.trim(),
          content: code,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSaveMessage(data?.error || 'Failed to save file.');
      } else {
        if (Array.isArray(data.files)) setFiles(data.files);
        setSaveMessage(`Saved to ${data.path}`);
      }
    } catch {
      setSaveMessage('Network error saving script.');
    } finally {
      setCodeSaving(false);
    }
  };

  const filteredWordlists = useMemo(() => {
    const q = wlSearch.trim().toLowerCase();
    return SEC_LISTS_DATABASE.filter((wl) => {
      if (wlCategory !== 'All' && wl.category !== wlCategory) return false;
      if (!q) return true;
      return (
        wl.name.toLowerCase().includes(q) ||
        wl.filename.toLowerCase().includes(q) ||
        wl.description.toLowerCase().includes(q) ||
        wl.category.toLowerCase().includes(q)
      );
    });
  }, [wlCategory, wlSearch]);

  const handleStageWordlistToSandbox = async (
    filenameToWrite: string,
    lines: string[],
    sourceId: string
  ) => {
    setStagingWlId(sourceId);
    setWlNotice('');
    try {
      const targetPath = `wordlists/${filenameToWrite.replace(/^\/+/, '')}`;
      const res = await fetch('/api/terminal/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          path: targetPath,
          content: `${lines.join('\n')}\n`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setWlNotice(data?.error || `Failed to stage ${filenameToWrite}.`);
        return;
      }
      if (Array.isArray(data.files)) {
        setFiles(data.files);
      } else {
        await loadSnapshot();
      }
      setWlNotice(`Staged ~/${targetPath} (${lines.length} entries) in Kali Sandbox.`);
    } catch {
      setWlNotice(`Network error staging ${filenameToWrite}.`);
    } finally {
      setStagingWlId(null);
    }
  };

  const handleInsertWordlistCli = (wlFilename: string) => {
    const cmd = `wc -l ~/wordlists/${wlFilename} && head -n 10 ~/wordlists/${wlFilename}`;
    setCliInput(cmd);
    setWlNotice(`Inserted command for ~/wordlists/${wlFilename} into Kali CLI.`);
    cliInputRef.current?.focus();
  };

  const handleGenerateCustomWords = () => {
    const seeds = customSeeds
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const words = generateCustomWordlist({
      baseWords: seeds,
      appendNumbers: customNumbers,
      appendSpecial: customSpecial,
      leetSpeak: customLeet,
      minLen: 3,
    });
    setCustomPreview(words);
    setWlNotice(`Generated ${words.length} custom candidates from ${seeds.length} seed word(s).`);
  };

  const handleRunCode = async () => {
    if (codeRunning) return;
    setCodeRunning(true);
    setSaveMessage('');
    try {
      const res = await fetch('/api/terminal/run-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          language,
          code,
          filename: filename.trim() || undefined,
        }),
      });
      const data = await res.json();
      setCodeResult({
        ok: Boolean(data.ok),
        language: data.language || language,
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        exitCode: typeof data.exitCode === 'number' ? data.exitCode : 1,
        durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
      });
      if (data.savedFilePath) {
        setSaveMessage(`Saved & executed ${data.savedFilePath}`);
      }

      const cliInv =
        language === 'python' ? 'python3' : language === 'javascript' ? 'node' : 'bash';
      setTranscript((prev) => [
        ...prev.slice(-80),
        {
          id: `${Date.now()}-ide`,
          cwd: displayCwd,
          command: `${cliInv} ${data.savedFilePath || filename}`,
          stdout: data.stdout || '',
          stderr: data.stderr || '',
          exitCode: typeof data.exitCode === 'number' ? data.exitCode : 0,
          durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
        },
      ]);
      void loadSnapshot();
    } catch (err: unknown) {
      setCodeResult({
        ok: false,
        language,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Execution request failed.',
        exitCode: 1,
        durationMs: 0,
      });
    } finally {
      setCodeRunning(false);
    }
  };

  const handleSubmitNlScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nlGenerating) return;
    const check = validateNaturalLanguageDefensiveGoal(nlPrompt, nlLanguage);
    if (!check.allowed) {
      setNlFeedback({
        tone: 'blocked',
        title: 'Defensive Sandbox Policy',
        message:
          check.reason ||
          'Offensive pentesting, exploitation, and password cracking requests are disabled.',
      });
      return;
    }

    setNlGenerating(true);
    setNlFeedback(null);
    setSaveMessage('');
    try {
      const res = await fetch('/api/terminal/nl-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: check.cleanedPrompt,
          language: nlLanguage,
          sessionId,
          autoRun: nlAutoRun,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.script) {
        setNlFeedback({
          tone: data?.blocked ? 'blocked' : 'error',
          title: data?.blocked ? 'Defensive Sandbox Policy' : 'Generation Error',
          message: data?.error || 'Could not generate defensive sandbox script.',
        });
        return;
      }

      const generated = data.script as {
        title: string;
        language: CodeLanguageId;
        filename: string;
        summary: string;
        code: string;
        safetyChecklist?: string[];
        engineLabel?: string;
      };

      setLanguage(generated.language);
      setFilename(generated.filename);
      setCode(generated.code);
      if (Array.isArray(data.files)) {
        setFiles(data.files);
      }
      setSaveMessage(`Generated & saved ${data.savedPath || generated.filename}`);

      if (data.execution) {
        setCodeResult({
          ok: Boolean(data.execution.ok),
          language: data.execution.language || generated.language,
          stdout: data.execution.stdout || '',
          stderr: data.execution.stderr || '',
          exitCode: typeof data.execution.exitCode === 'number' ? data.execution.exitCode : 0,
          durationMs: typeof data.execution.durationMs === 'number' ? data.execution.durationMs : 0,
        });
        const cliInv =
          generated.language === 'python'
            ? 'python3'
            : generated.language === 'javascript'
            ? 'node'
            : 'bash';
        setTranscript((prev) => [
          ...prev.slice(-80),
          {
            id: `${Date.now()}-nl`,
            cwd: displayCwd,
            command: `${cliInv} ~/${generated.filename}  # AI: ${generated.title}`,
            stdout: data.execution.stdout || '',
            stderr: data.execution.stderr || '',
            exitCode: typeof data.execution.exitCode === 'number' ? data.execution.exitCode : 0,
            durationMs: typeof data.execution.durationMs === 'number' ? data.execution.durationMs : 0,
          },
        ]);
      }

      setNlFeedback({
        tone: 'ok',
        title: generated.title,
        message: generated.summary,
        engineLabel: generated.engineLabel,
        checklist: generated.safetyChecklist,
      });
    } catch (err: unknown) {
      setNlFeedback({
        tone: 'error',
        title: 'Network Error',
        message: err instanceof Error ? err.message : 'Unable to reach PlatyPi script service.',
      });
    } finally {
      setNlGenerating(false);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  // Auto-run a safe Kali CLI starter command when launched from the PlatyPiOS Tool Hub
  useEffect(() => {
    if (!pendingCliCommand?.command) return;
    if (lastConsumedNonceRef.current === pendingCliCommand.nonce) return;
    if (cliRunning) return;
    lastConsumedNonceRef.current = pendingCliCommand.nonce;
    void runCliCommand(pendingCliCommand.command);
    onConsumePendingCliCommand?.();
  }, [pendingCliCommand, cliRunning, runCliCommand, onConsumePendingCliCommand]);

  const filteredTools = useMemo(() => {
    const list = toolsProbe?.tools ?? [];
    const q = toolSearch.trim().toLowerCase();
    return list.filter((t) => {
      if (osFilter !== 'all' && !t.osAvailability.includes(osFilter)) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = [
        t.name,
        t.kaliEquivalent,
        t.parrotEquivalent ?? '',
        t.linuxBin,
        t.windowsBin,
        t.category,
        t.summary,
        t.kaliPackage,
        t.parrotPackage,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [toolsProbe, osFilter, categoryFilter, toolSearch]);

  const assistBrief = useMemo(() => {
    if (!assistState) return null;
    return buildGotchiAgentAssistBrief(
      assistState.platypiTool,
      assistState.profile,
      assistState.chosenGotchis
    );
  }, [assistState]);

  const templatesForLang = useMemo(
    () => KALI_STARTER_SCRIPTS.filter((s) => s.language === language),
    [language]
  );

  const activePrompt = formatKaliPromptLines(displayCwd);

  return (
    <div className="space-y-6" data-testid="kali-terminal-lab">
      {/* Top Status & Runtime Strip */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Terminal className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC]">
                Kali Linux Terminal &amp; Multi-Language Code Workbench
              </h1>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded border border-sky-500/40 bg-sky-950/60 text-sky-300">
                platypi㉿kali
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Isolated shell executing <strong className="text-slate-200">Bash</strong>,{' '}
              <strong className="text-slate-200">Python 3</strong>, and{' '}
              <strong className="text-slate-200">JavaScript</strong> plus host-aware access to{' '}
              <strong className="text-emerald-300">Kali Linux</strong>,{' '}
              <strong className="text-cyan-300">Parrot OS</strong>, and{' '}
              <strong className="text-amber-300">Windows</strong> security suites under PlatyPiOS
              titles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(toolsProbe?.runtimes ?? [
              { id: 'bash', label: 'Bash', path: '/usr/bin/bash', available: true },
              { id: 'python', label: 'Python 3', path: '/usr/bin/python3', available: true },
              { id: 'javascript', label: 'JavaScript (Node)', path: '/usr/local/bin/node', available: true },
            ]).map((rt) => (
              <span
                key={rt.id}
                title={rt.path}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono rounded-lg border ${
                  rt.available
                    ? 'border-emerald-500/35 bg-emerald-950/40 text-emerald-300'
                    : 'border-rose-500/35 bg-rose-950/40 text-rose-300'
                }`}
              >
                {rt.label}
              </span>
            ))}

            <button
              type="button"
              onClick={() => void loadSnapshot()}
              disabled={loadingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2A3544] bg-[#121923] text-slate-200 hover:bg-[#192331] transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              Refresh Probe
            </button>
          </div>
        </div>

        {statusError && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {statusError}
          </div>
        )}
      </section>

      {/* Natural Language AI Defensive Script & Jailed Sandbox Runner */}
      <section
        data-testid="nl-command-box"
        aria-label="Natural language defensive script builder"
        className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-[#F8FAFC]">
              Plain-English AI Script Builder (Defensive Sandbox)
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            Jailed to ~/scripts · Offensive/Cracking Disabled
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmitNlScript(e)} className="space-y-3">
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="flex-1">
              <label htmlFor="nl-defensive-prompt" className="sr-only">
                Plain-English defensive diagnostic instruction
              </label>
              <input
                id="nl-defensive-prompt"
                data-testid="nl-command-input"
                type="text"
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                placeholder="Describe a defensive audit in plain English (e.g., Audit ~/captures/sample_beacons.json and list weak encryption)..."
                className="w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border border-[#2A3748] bg-[#070B10] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={nlLanguage}
                onChange={(e) => setNlLanguage(e.target.value as CodeLanguageId)}
                aria-label="Target sandbox scripting language"
                data-testid="nl-language-select"
                className="px-3 py-2.5 text-xs font-mono rounded-lg border border-[#2A3748] bg-[#0F151E] text-[#E2E8F0] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="python">Python 3 (.py)</option>
                <option value="bash">Bash (.sh)</option>
                <option value="javascript">Node.js (.js)</option>
              </select>

              <button
                type="submit"
                disabled={nlGenerating}
                data-testid="nl-command-submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {nlGenerating
                  ? 'Building...'
                  : nlAutoRun
                  ? 'Generate & Run in Sandbox'
                  : 'Generate Script'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={nlAutoRun}
                onChange={(e) => setNlAutoRun(e.target.checked)}
                data-testid="nl-autorun-checkbox"
                className="rounded border-[#334155] accent-[#14B8A6]"
              />
              <span>Auto-execute validated diagnostic script inside jailed Kali sandbox (~)</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                'Audit ~/captures beacons for weak Wi-Fi security',
                'Check passphrase length hygiene in ~/wordlists',
                'Compute SHA-256 hashes of files in ~/captures',
              ].map((sampleGoal) => (
                <button
                  key={sampleGoal}
                  type="button"
                  onClick={() => setNlPrompt(sampleGoal)}
                  className="px-2 py-1 text-[11px] font-mono rounded border border-[#243140] bg-[#111822] text-[#94A3B8] hover:text-white hover:border-[#14B8A6]/50 transition-colors"
                >
                  {sampleGoal}
                </button>
              ))}
            </div>
          </div>
        </form>

        {nlFeedback && (
          <div
            data-testid="nl-command-status"
            role="status"
            className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-1 ${
              nlFeedback.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                : nlFeedback.tone === 'blocked'
                ? 'border-amber-500/45 bg-amber-950/35 text-amber-200'
                : 'border-rose-500/45 bg-rose-950/35 text-rose-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span>{nlFeedback.title}</span>
              {nlFeedback.engineLabel && (
                <span className="font-mono text-[11px] opacity-80">{nlFeedback.engineLabel}</span>
              )}
            </div>
            <p className="opacity-95 leading-relaxed">{nlFeedback.message}</p>
          </div>
        )}
      </section>

      {/* Main Split Workspace: Kali Terminal (Left) + Code IDE (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Authentic Kali Terminal + Jailed File Tree */}
        <section className="xl:col-span-6 rounded-xl border border-[#1E2631] bg-[#070B10] overflow-hidden flex flex-col">
          {/* Konsole Chrome Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#0F151E] border-b border-[#1E2631]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
              <span className="ml-2 font-mono text-xs font-semibold text-sky-300">
                platypi@kali: {displayCwd} (zsh/bash)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTranscript([])}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#243040] bg-[#131B26] text-slate-300 hover:text-white"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </div>
          </div>

          {/* Quick Kali Command Bar */}
          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-[#0B1017] border-b border-[#18202B]">
            {[
              'ls -la ~/scripts',
              'tools kali',
              'tools parrot',
              'bash ~/scripts/net_audit.sh',
              'python3 ~/scripts/beacon_analyzer.py',
              'ip a',
              'help',
            ].map((quickCmd) => (
              <button
                key={quickCmd}
                type="button"
                onClick={() => void runCliCommand(quickCmd)}
                className="px-2 py-1 text-[11px] font-mono rounded border border-[#233040] bg-[#111822] text-sky-300 hover:bg-[#182332] hover:border-sky-500/40 transition-colors"
              >
                {quickCmd}
              </button>
            ))}
          </div>

          {/* Scrollable Kali Transcript */}
          <div
            onClick={() => cliInputRef.current?.focus()}
            className="h-[420px] overflow-y-auto p-4 font-mono text-xs leading-relaxed space-y-3 cursor-text select-text"
            data-testid="kali-terminal-output"
          >
            {transcript.map((entry) => {
              return (
                <div key={entry.id} className="space-y-1">
                  <div className="flex flex-wrap items-center">
                    <span className="text-sky-400">┌──(</span>
                    <span className="text-emerald-400 font-bold">platypi</span>
                    <span className="inline-block mx-0.5 text-sky-300 font-bold" aria-hidden="true">㉿</span>
                    <span className="text-emerald-400 font-bold">kali</span>
                    <span className="text-sky-400">)-[</span>
                    <span className="text-slate-100 font-semibold">{entry.cwd}</span>
                    <span className="text-sky-400">]</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-sky-400 shrink-0">└─$</span>
                    <span className="text-white font-semibold break-all">{entry.command}</span>
                    {entry.durationMs > 0 && (
                      <span className="ml-auto text-[10px] text-slate-500 shrink-0">
                        exit {entry.exitCode} · {entry.durationMs}ms
                      </span>
                    )}
                  </div>
                  {entry.stdout && (
                    <pre className="whitespace-pre-wrap break-words text-slate-200 pl-2 border-l border-slate-800">
                      {entry.stdout}
                    </pre>
                  )}
                  {entry.stderr && (
                    <pre className="whitespace-pre-wrap break-words text-rose-300 pl-2 border-l border-rose-800/70">
                      {entry.stderr}
                    </pre>
                  )}
                </div>
              );
            })}

            {/* Live Prompt Input Line */}
            <div className="pt-1 space-y-1">
              <div className="flex flex-wrap items-center">
                <span className="text-sky-400">┌──(</span>
                <span className="text-emerald-400 font-bold">platypi</span>
                <span className="inline-block mx-0.5 text-sky-300 font-bold" aria-hidden="true">㉿</span>
                <span className="text-emerald-400 font-bold">kali</span>
                <span className="text-sky-400">)-[</span>
                <span className="text-slate-100 font-semibold">{displayCwd}</span>
                <span className="text-sky-400">]</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-sky-400 shrink-0 font-bold">{activePrompt.bottomLine}</span>
                <input
                  ref={cliInputRef}
                  type="text"
                  data-testid="kali-cli-input"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  onKeyDown={handleCliKeyDown}
                  placeholder={cliRunning ? 'Executing...' : 'Type command (Tab completes, ↑/↓ history)...'}
                  disabled={cliRunning}
                  aria-label="Kali Linux terminal command input"
                  className="flex-1 bg-transparent text-white placeholder-slate-600 focus:outline-none font-mono text-xs"
                />
              </div>
            </div>
            <div ref={terminalBottomRef} />
          </div>

          {/* Hacker's Keyboard Specialized On-Screen Terminal Keypad */}
          <HackersKeyboard
            onInsertText={handleVirtualKeyInsert}
            onSendSpecialKey={handleVirtualSpecialKey}
            isMinimized={keyboardMinimized}
            onToggleMinimize={() => setKeyboardMinimized(!keyboardMinimized)}
          />

          {/* Jailed Workspace File Explorer Strip */}
          <div className="border-t border-[#1E2631] bg-[#0B1017] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                Kali Sandbox Files (~) — Click to Open in Editor
              </span>
              <span className="text-[11px] font-mono text-slate-500">{files.length} items</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => void handleOpenWorkspaceFile(f)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded border transition-colors ${
                    f.type === 'dir'
                      ? 'border-sky-500/30 bg-sky-950/30 text-sky-300 hover:bg-sky-950/60'
                      : 'border-[#253140] bg-[#121923] text-slate-300 hover:border-emerald-500/40 hover:text-white'
                  }`}
                >
                  <FileCode2 className="w-3 h-3 shrink-0" />
                  {f.path.replace(/^~\//, '')}
                  {f.type === 'dir' ? '/' : ''}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Multi-Language Code IDE (Bash, Python 3, JavaScript) */}
        <section className="xl:col-span-6 rounded-xl border border-[#1E2631] bg-[#0B1017] overflow-hidden flex flex-col">
          {/* Language Switcher Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#0F151E] border-b border-[#1E2631]">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span className="font-semibold text-sm text-[#F8FAFC]">Code Language Runner</span>
            </div>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="Select scripting language">
              {CODE_LANGUAGE_SPECS.map((spec) => {
                const active = language === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`lang-tab-${spec.id}`}
                    onClick={() => handleSelectLanguage(spec.id)}
                    className={`px-3 py-1 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                        : 'border-[#263242] bg-[#131B25] text-slate-400 hover:text-white'
                    }`}
                  >
                    {spec.label} ({spec.extension})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Starter Templates & Save Bar */}
          <div className="p-3 bg-[#0D131C] border-b border-[#18202B] space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                Starters:
              </span>
              {templatesForLang.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setFilename(tpl.filename);
                    setCode(tpl.code);
                    setSaveMessage(`Loaded starter: ${tpl.title}`);
                  }}
                  title={tpl.summary}
                  className="px-2.5 py-1 text-[11px] rounded border border-[#243140] bg-[#121A24] text-slate-300 hover:border-sky-400/50 hover:text-white transition-colors"
                >
                  {tpl.title}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1 min-w-[180px] flex items-center gap-2 rounded-lg border border-[#253140] bg-[#080C12] px-2.5 py-1.5 text-xs font-mono text-slate-200">
                <span className="text-slate-500">~/</span>
                <input
                  type="text"
                  value={filename.replace(/^~\//, '')}
                  onChange={(e) => setFilename(e.target.value)}
                  aria-label="Script file path inside Kali home"
                  className="w-full bg-transparent focus:outline-none text-slate-100"
                />
              </label>

              <button
                type="button"
                onClick={() => void handleSaveCode()}
                disabled={codeSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#2B394B] bg-[#141D28] text-slate-200 hover:bg-[#1B2736] transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {codeSaving ? 'Saving...' : 'Save to ~'}
              </button>

              <button
                type="button"
                data-testid="run-code-btn"
                onClick={() => void handleRunCode()}
                disabled={codeRunning}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {codeRunning ? 'Running...' : 'Run Script'}
              </button>
            </div>

            {saveMessage && (
              <p className="text-[11px] font-mono text-emerald-300">{saveMessage}</p>
            )}
          </div>

          {/* Code Editor Textarea */}
          <div className="p-3 bg-[#070B10]">
            <textarea
              data-testid="kali-code-editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleRunCode();
                }
              }}
              spellCheck={false}
              aria-label="Kali sandbox script editor"
              className="w-full h-[250px] rounded-lg border border-[#1E2631] bg-[#0B1017] p-3 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none focus:border-sky-500/60 resize-y"
            />
          </div>

          {/* Live Script Output Pane */}
          <div className="border-t border-[#1E2631] bg-[#090E14] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-slate-300">
                Execution Output {codeResult ? `(${codeResult.language})` : ''}
              </span>
              {codeResult && (
                <span
                  className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
                    codeResult.ok
                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                  }`}
                >
                  exit {codeResult.exitCode} · {codeResult.durationMs}ms
                </span>
              )}
            </div>
            <div
              data-testid="code-run-output"
              className="h-[130px] overflow-y-auto rounded-lg border border-[#1A222D] bg-[#06090D] p-2.5 font-mono text-xs"
            >
              {!codeResult ? (
                <p className="text-slate-500">
                  Press Run Script (or Ctrl+Enter) to execute real {language} code inside the Kali sandbox.
                </p>
              ) : (
                <>
                  {codeResult.stdout && (
                    <pre className="whitespace-pre-wrap break-words text-emerald-200">
                      {codeResult.stdout}
                    </pre>
                  )}
                  {codeResult.stderr && (
                    <pre className="whitespace-pre-wrap break-words text-rose-300 mt-1">
                      {codeResult.stderr}
                    </pre>
                  )}
                  {!codeResult.stdout && !codeResult.stderr && (
                    <p className="text-slate-500">(Process exited cleanly with no stdout)</p>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* SecLists & Wordlists Vault + Custom Wordlist Forge */}
      <section
        data-testid="kali-wordlists-vault"
        className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="w-5 h-5 text-[#14B8A6]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                SecLists &amp; Kali Wordlists Vault (rockyou.txt + Forge)
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-mono rounded border border-[#293545] bg-[#121923] text-teal-300 tabular-nums">
                {filteredWordlists.length} / {SEC_LISTS_DATABASE.length} Dictionaries
              </span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Stage classic SecLists dictionaries (including <span className="font-mono text-teal-300">rockyou.txt</span> and <span className="font-mono text-teal-300">wifipass.txt</span>) directly into <span className="font-mono text-slate-200">~/wordlists/</span> or forge custom audit lists for Hydra, Aircrack-ng, ffuf, and John the Ripper.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter wordlists by category">
            {(['All', 'Passwords', 'Web Dirs', 'Subdomains', 'WPA/Wireless', 'Tokens & API'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={wlCategory === cat}
                onClick={() => setWlCategory(cat)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap transition-colors ${
                  wlCategory === cat
                    ? 'border-[#14B8A6] bg-[#10262B] text-[#5EEAD4]'
                    : 'border-[#243140] bg-[#111822] text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor="kali-wordlist-search" className="sr-only">
              Search SecLists dictionaries
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="kali-wordlist-search"
              data-testid="kali-wordlist-search"
              type="search"
              value={wlSearch}
              onChange={(e) => setWlSearch(e.target.value)}
              placeholder="Search rockyou.txt, wifipass, subdomains, jwt-secrets…"
              className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#080C12] border border-[#243140] text-xs text-[#F8FAFC] placeholder:text-slate-500"
            />
          </div>
          {wlNotice && (
            <div
              role="status"
              data-testid="kali-wordlist-status"
              className="px-3 py-1.5 rounded-lg border border-[#14B8A6]/40 bg-[#0A181B] text-[11px] font-mono text-[#5EEAD4]"
            >
              {wlNotice}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {filteredWordlists.map((wl) => (
            <article
              key={wl.id}
              data-testid={`kali-wordlist-card-${wl.id}`}
              className="rounded-lg border border-[#1D2733] bg-[#0F151D] p-3 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-[#F8FAFC] truncate" title={wl.name}>
                      {wl.name}
                    </h3>
                    <span className="text-[10px] font-mono text-[#5EEAD4]">
                      {wl.category} · {wl.entryCount.toLocaleString()} entries · {wl.sizeKb} KB
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{wl.description}</p>
                <div className="rounded bg-[#070B10] border border-[#1B2532] px-2 py-1 font-mono text-[10px] text-slate-300 truncate">
                  {wl.sampleEntries.slice(0, 5).join(', ')}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  data-testid={`stage-wordlist-${wl.id}`}
                  disabled={stagingWlId === wl.id}
                  onClick={() => void handleStageWordlistToSandbox(wl.filename, wl.fullContent, wl.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#14B8A6] text-[#042F2E] text-[11px] font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{stagingWlId === wl.id ? 'Staging…' : 'Stage ~/wordlists/'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertWordlistCli(wl.filename)}
                  className="px-2 py-1 rounded border border-[#2A3748] bg-[#121A24] text-[11px] font-semibold text-slate-200 hover:border-sky-400"
                >
                  CLI Inspect
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${wl.fullContent.join('\n')}\n`, wl.filename)}
                  aria-label={`Download ${wl.filename}`}
                  className="p-1 rounded border border-[#2A3748] bg-[#121A24] text-slate-300 hover:text-white"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Inline Custom Wordlist Forge */}
        <div className="rounded-lg border border-[#1E2A37] bg-[#080C12] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
              <Sparkles className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
              <span>Custom Target Wordlist Forge (Mutations &amp; Leet Rules)</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customNumbers}
                  onChange={(e) => setCustomNumbers(e.target.checked)}
                />
                <span>+Numbers</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSpecial}
                  onChange={(e) => setCustomSpecial(e.target.checked)}
                />
                <span>+Symbols</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customLeet}
                  onChange={(e) => setCustomLeet(e.target.checked)}
                />
                <span>L33t</span>
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              data-testid="custom-wordlist-seeds"
              aria-label="Custom wordlist seed tokens"
              value={customSeeds}
              onChange={(e) => setCustomSeeds(e.target.value)}
              placeholder="Comma-separated target tokens (e.g. campus, guest, openwrt)"
              className="flex-1 px-3 py-1.5 rounded-md bg-[#0F151D] border border-[#243140] font-mono text-xs text-slate-100"
            />
            <button
              type="button"
              data-testid="forge-custom-wordlist-btn"
              onClick={handleGenerateCustomWords}
              className="px-3 py-1.5 rounded-md bg-[#E65C2E] hover:bg-[#D14D20] text-white text-xs font-semibold whitespace-nowrap"
            >
              Generate Candidates
            </button>
            {customPreview.length > 0 && (
              <button
                type="button"
                data-testid="stage-custom-wordlist-btn"
                onClick={() => void handleStageWordlistToSandbox('custom_audit.txt', customPreview, 'custom')}
                className="px-3 py-1.5 rounded-md bg-[#14B8A6] text-[#042F2E] text-xs font-bold whitespace-nowrap"
              >
                Stage custom_audit.txt ({customPreview.length})
              </button>
            )}
          </div>

          {customPreview.length > 0 && (
            <div
              data-testid="custom-wordlist-preview"
              className="rounded border border-[#1B2532] bg-[#0B1017] p-2 font-mono text-[11px] text-teal-200 max-h-20 overflow-y-auto"
            >
              {customPreview.join(' · ')}
            </div>
          )}
        </div>
      </section>

      {/* Cross-OS Pentesting & Security Tool Bridge: Kali Linux, Parrot OS, and Windows */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                PlatyPi Kali Linux, Parrot OS &amp; Windows Arsenal
              </h2>
              <span
                className="px-2 py-0.5 text-[11px] font-mono rounded border border-[#293545] bg-[#121923] text-teal-300 tabular-nums"
                data-testid="kali-arsenal-count"
              >
                {filteredTools.length} / {toolsProbe?.tools.length ?? 0} Tools
              </span>
              {toolsProbe && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded border border-[#293545] bg-[#121923] text-slate-300">
                  <Monitor className="w-3 h-3 text-sky-400" />
                  Host: {toolsProbe.distroPrettyName}
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8]">
              Every Kali Linux and Parrot OS suite wrapped in PlatyPi titles with 7-Gotchi
              proficiency ratings. Launch manually, with live Gotchi agent assistance, or as a
              fully Gotchi run.
            </p>
          </div>

          <div
            className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0"
            role="group"
            aria-label="Filter tools by OS"
          >
            {(
              [
                { id: 'all', label: 'All OS Tools' },
                { id: 'kali', label: 'Kali Linux' },
                { id: 'parrot', label: 'Parrot OS' },
                { id: 'windows', label: 'Windows SecOps' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`tool-os-filter-${opt.id}`}
                onClick={() => setOsFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                  osFilter === opt.id
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-[#243140] bg-[#111822] text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Kali Domain Filter Row */}
        <div className="space-y-2.5">
          <div className="relative">
            <label htmlFor="kali-arsenal-search" className="sr-only">
              Search PlatyPi Kali and Parrot arsenal by PlatyPi title or OS binary
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="kali-arsenal-search"
              data-testid="kali-arsenal-search"
              type="search"
              value={toolSearch}
              onChange={(e) => setToolSearch(e.target.value)}
              placeholder="Search PlatyPi titles, Kali, or Parrot tools (e.g. firejail, onionshare, airgeddon, sqlmap, ghidra)…"
              className="w-full pl-9 pr-4 py-2 rounded-lg bg-[#080C12] border border-[#243140] text-xs text-[#F8FAFC] placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter Kali arsenal by domain"
            className="flex flex-wrap gap-1.5"
          >
            {ARSENAL_CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'border-teal-400 bg-teal-950/50 text-teal-200'
                      : 'border-[#243140] bg-[#111822] text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Gotchi Agent Assist Drawer */}
        {assistState && assistBrief && (
          <div
            ref={assistBarRef}
            data-testid="kali-gotchi-assist-bar"
            className="rounded-xl border border-[#14B8A6]/50 bg-[#0A161A] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-mono font-semibold text-[#5EEAD4]">
                  GOTCHI AGENT ASSIST · {assistState.tool.name}
                </div>
                <p className="text-xs text-slate-300">
                  {assistState.tool.kaliEquivalent}
                  {assistState.tool.parrotEquivalent
                    ? ` · ${assistState.tool.parrotEquivalent}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssistState(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded border border-[#263544]"
              >
                Close Assist
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {assistState.profile.ratings.map((r) => {
                const selected = assistState.chosenGotchis.includes(r.companionId);
                return (
                  <button
                    key={r.companionId}
                    type="button"
                    data-testid={`kali-assist-gotchi-${r.companionId}`}
                    aria-pressed={selected}
                    onClick={() =>
                      setAssistState((prev) => {
                        if (!prev) return prev;
                        const exists = prev.chosenGotchis.includes(r.companionId);
                        const next = exists
                          ? prev.chosenGotchis.filter((c) => c !== r.companionId)
                          : [...prev.chosenGotchis, r.companionId];
                        return { ...prev, chosenGotchis: next };
                      })
                    }
                    className={`text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors ${
                      selected
                        ? 'border-[#14B8A6] bg-[#10262B] text-white'
                        : 'border-[#1F2C39] bg-[#0B1118] text-slate-300 hover:border-[#364B60]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-semibold">
                      <span className="truncate">{r.companionName}</span>
                      <span className="font-mono tabular-nums">{r.score}%</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{r.tier}</div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-[#1B2B33] bg-[#070E12] p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="text-slate-300">{assistBrief.agentCoachNote}</span>
                <span className="text-[#5EEAD4] font-bold tabular-nums">
                  {assistBrief.combinedProficiency}%
                  {assistBrief.synergyBonusPercent > 0
                    ? ` (+${assistBrief.synergyBonusPercent}% synergy)`
                    : ''}
                </span>
              </div>
              <ul className="text-[11px] text-slate-400 space-y-0.5">
                {assistBrief.preflightChecklist.map((step, i) => (
                  <li key={i}>• {step}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="text-[11px] font-mono text-sky-300 bg-[#070B10] border border-[#1E2A37] rounded px-2.5 py-1.5">
                {assistState.tool.safeCommandExample}
              </code>
              <button
                type="button"
                data-testid="kali-assist-run-btn"
                disabled={cliRunning || assistState.chosenGotchis.length === 0}
                onClick={() => void handleRunAssistedTool()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] text-[#042F2E] text-xs font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Run Assisted Command</span>
              </button>
            </div>
          </div>
        )}

        {filteredTools.length === 0 ? (
          <div className="rounded-xl border border-[#1D2733] bg-[#0F151D] p-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-200">
              No PlatyPi Kali or Parrot tools match “{toolSearch}”.
            </p>
            <button
              type="button"
              onClick={() => {
                setToolSearch('');
                setCategoryFilter('all');
                setOsFilter('all');
              }}
              className="text-xs font-medium text-teal-300 hover:underline"
            >
              Reset arsenal filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredTools.map((tool) => {
              const { profile } = resolveToolContext(tool);
              const lead = profile.leadGotchi;
              const installCmd =
                osFilter === 'windows'
                  ? tool.windowsPackage
                  : osFilter === 'parrot'
                  ? tool.parrotPackage
                  : tool.kaliPackage;

              return (
                <article
                  key={tool.id}
                  data-testid={`kali-arsenal-card-${tool.id}`}
                  className="rounded-xl border border-[#1D2733] bg-[#0F151D] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#F8FAFC]">{tool.name}</h3>
                        <p className="text-[11px] font-mono text-teal-300 truncate" title={tool.kaliEquivalent}>
                          Kali: {tool.kaliEquivalent}
                        </p>
                        {tool.parrotEquivalent && (
                          <p className="text-[11px] font-mono text-sky-300 truncate" title={tool.parrotEquivalent}>
                            Parrot: {tool.parrotEquivalent}
                          </p>
                        )}
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          {tool.category} · {tool.osAvailability.map((o) => o.toUpperCase()).join(' / ')}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border shrink-0 ${
                          tool.installedOnHost
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                            : 'border-amber-500/35 bg-amber-950/40 text-amber-300'
                        }`}
                      >
                        {tool.installedOnHost ? 'HOST READY' : 'HOST-SIDE'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{tool.summary}</p>

                    {/* 7-Gotchi Proficiency Panel (non-truncating lead + tier row) */}
                    <div
                      data-testid={`kali-card-proficiency-${tool.id}`}
                      className="rounded-lg border border-[#1E2B38] bg-[#0A1017] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-100 tabular-nums">
                          Lead: {lead.companionName} · {lead.score}%
                        </span>
                        <span className="font-mono font-semibold text-[#5EEAD4] shrink-0 whitespace-nowrap">
                          {lead.tier}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {profile.bestWithMultiGotchi
                          ? `Multi-Gotchi Best (${profile.recommendedSquadSize} Gotchis · +${profile.synergyBonusPercent}% synergy)`
                          : 'Solo Specialist Peak'}
                      </div>
                      <div className="grid grid-cols-3 gap-1 pt-0.5 text-[10px] font-mono">
                        {profile.ratings.map((r) => (
                          <div
                            key={r.companionId}
                            className={`flex items-center justify-between px-1.5 py-0.5 rounded border ${
                              r.isInOptimalSquad
                                ? 'border-[#14B8A6]/40 bg-[#0D1E22] text-slate-100'
                                : 'border-[#18222D] bg-[#070B10] text-slate-400'
                            }`}
                          >
                            <span>{SHORT_GOTCHI_NAME[r.companionId]}</span>
                            <span className="tabular-nums font-bold">{r.score}%</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1 rounded-lg border border-[#1C2532] bg-[#090E14] p-2 text-[11px] font-mono">
                      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#16202C] text-[10px] text-slate-400">
                        <span>Install Commands</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(tool.id, installCmd)}
                          aria-label={`Copy install command for ${tool.name}`}
                          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                        >
                          {copiedId === tool.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-300">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Cmd</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="text-sky-300 truncate" title={tool.kaliPackage}>
                        Kali: {tool.kaliPackage}
                      </div>
                      <div className="text-cyan-300 truncate" title={tool.parrotPackage}>
                        Parrot: {tool.parrotPackage}
                      </div>
                      <div className="text-amber-300 truncate" title={tool.windowsPackage}>
                        Win: {tool.windowsPackage}
                      </div>
                    </div>
                  </div>

                  {/* Balanced 3-Mode Launch Row */}
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      data-testid={`kali-card-manual-${tool.id}`}
                      onClick={() => void handleManualLaunchTool(tool)}
                      disabled={cliRunning}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-[#2A3748] bg-[#121A24] text-slate-200 hover:border-[#E65C2E] hover:text-white transition-colors whitespace-nowrap"
                    >
                      <User className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Manual</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`kali-card-assist-${tool.id}`}
                      onClick={() => handleOpenAssistTool(tool)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-lg bg-[#0F2429] border border-[#14B8A6]/50 text-[#5EEAD4] hover:border-[#14B8A6] transition-colors whitespace-nowrap"
                    >
                      <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Gotchi Assist</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`kali-card-full-${tool.id}`}
                      onClick={() => void handleFullGotchiRun(tool)}
                      disabled={cliRunning}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-lg bg-[#E65C2E] text-white hover:bg-[#D14D20] transition-colors whitespace-nowrap"
                    >
                      <Bot className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Fully Gotchi</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
