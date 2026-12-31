export type GotchiRunMode = 'assisted' | 'full-auto' | 'multi-tool' | 'continuous';

export type GotchiRunStatus = 'running' | 'completed' | 'warning' | 'error';

export type GotchiFeedEntryKind = 'step' | 'command' | 'input' | 'output' | 'summary' | 'error';

export interface GotchiFeedEntry {
  id: string;
  runId: string;
  timestampIso: string;
  elapsedMs: number;
  kind: GotchiFeedEntryKind;
  gotchiName: string;
  toolName: string;
  command?: string;
  summary: string;
  payload?: string;
  status?: GotchiRunStatus;
}

export interface GotchiLiveRun {
  id: string;
  title: string;
  mode: GotchiRunMode;
  gotchiName: string;
  tools: string[];
  startedAtIso: string;
  completedAtIso?: string;
  status: GotchiRunStatus;
  currentStep: string;
  currentTool: string;
  currentCommand: string;
  progressDone: number;
  progressTotal: number;
  lastInput: string;
  lastOutput: string;
  entries: GotchiFeedEntry[];
}

export interface GotchiFeedSnapshot {
  runs: GotchiLiveRun[];
  activeRunId: string | null;
  isOpen: boolean;
  isMinimized: boolean;
}

export interface StartGotchiRunOptions {
  title: string;
  mode: GotchiRunMode;
  gotchiName: string;
  toolName: string;
  tools?: string[];
  command?: string;
  plainEnglishStep?: string;
  input?: unknown;
  progressTotal?: number;
  autoOpen?: boolean;
}

export interface LogGotchiEventOptions {
  gotchiName?: string;
  toolName?: string;
  command?: string;
  summary: string;
  payload?: unknown;
  kind?: GotchiFeedEntryKind;
  progressDone?: number;
  progressTotal?: number;
  status?: GotchiRunStatus;
}

export interface FinishGotchiRunOptions {
  status: Exclude<GotchiRunStatus, 'running'>;
  summary: string;
  output?: unknown;
  toolName?: string;
  command?: string;
}

const MAX_RETAINED_RUNS = 24;
const MAX_ENTRIES_PER_RUN = 120;
const SENSITIVE_KEY_PATTERN = /(api[-_]?key|token|secret|password|passphrase|authorization|cookie|credential)/i;

let seqCounter = 0;
function makeId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}-${Date.now()}-${seqCounter}`;
}

export const GOTCHI_RUN_MODE_LABELS: Record<GotchiRunMode, string> = {
  assisted: 'Gotchi Assisted',
  'full-auto': 'Full Auto',
  'multi-tool': 'Multi-Tool',
  continuous: 'Continuous Loop',
};

export function formatPlainEnglishStep(
  gotchiName: string,
  toolName: string,
  action: string,
  inputSummary?: string
): string {
  const actor = gotchiName.trim() || 'Gotchi';
  const tool = toolName.trim() || 'tool';
  const cleanAction = action.trim().replace(/\.+$/, '') || 'running check';
  const cleanInput = inputSummary?.trim();
  if (cleanInput) {
    return `${actor} is ${cleanAction} on ${tool} using ${cleanInput}.`;
  }
  return `${actor} is ${cleanAction} on ${tool}.`;
}

function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.replace(
      /(Bearer\s+)[A-Za-z0-9._\-~+/]+=*/gi,
      '$1[REDACTED]'
    );
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveFields(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function formatLivePayloadPreview(value: unknown, maxChars = 640): string {
  if (value === undefined || value === null) return '';
  let text = '';
  if (typeof value === 'string') {
    text = redactSensitiveFields(value) as string;
  } else {
    try {
      text = JSON.stringify(redactSensitiveFields(value), null, 2);
    } catch {
      text = String(value);
    }
  }
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n… (+${trimmed.length - maxChars} chars truncated)`;
}

export function createGotchiLiveRun(
  options: StartGotchiRunOptions,
  nowIso = new Date().toISOString()
): GotchiLiveRun {
  const id = makeId('grun');
  const tools = Array.from(
    new Set([options.toolName, ...(options.tools ?? [])].map((t) => t.trim()).filter(Boolean))
  );
  const inputText = formatLivePayloadPreview(options.input);
  const initialStep =
    options.plainEnglishStep?.trim() ||
    formatPlainEnglishStep(options.gotchiName, options.toolName, `starting ${options.title.toLowerCase()}`);

  const entries: GotchiFeedEntry[] = [
    {
      id: makeId('gent'),
      runId: id,
      timestampIso: nowIso,
      elapsedMs: 0,
      kind: 'step',
      gotchiName: options.gotchiName,
      toolName: options.toolName,
      command: options.command,
      summary: initialStep,
      status: 'running',
    },
  ];

  if (options.command) {
    entries.push({
      id: makeId('gent'),
      runId: id,
      timestampIso: nowIso,
      elapsedMs: 0,
      kind: 'command',
      gotchiName: options.gotchiName,
      toolName: options.toolName,
      command: options.command,
      summary: `${options.gotchiName} dispatched command on ${options.toolName}.`,
      payload: options.command,
      status: 'running',
    });
  }

  if (inputText) {
    entries.push({
      id: makeId('gent'),
      runId: id,
      timestampIso: nowIso,
      elapsedMs: 0,
      kind: 'input',
      gotchiName: options.gotchiName,
      toolName: options.toolName,
      command: options.command,
      summary: `Input sent to ${options.toolName}.`,
      payload: inputText,
      status: 'running',
    });
  }

  return {
    id,
    title: options.title,
    mode: options.mode,
    gotchiName: options.gotchiName,
    tools,
    startedAtIso: nowIso,
    status: 'running',
    currentStep: initialStep,
    currentTool: options.toolName,
    currentCommand: options.command ?? '',
    progressDone: 0,
    progressTotal: Math.max(1, options.progressTotal ?? tools.length),
    lastInput: inputText,
    lastOutput: '',
    entries,
  };
}

export function appendGotchiFeedEntry(
  run: GotchiLiveRun,
  options: LogGotchiEventOptions,
  nowIso = new Date().toISOString()
): GotchiLiveRun {
  const startMs = Date.parse(run.startedAtIso);
  const nowMs = Date.parse(nowIso);
  const elapsedMs = Number.isFinite(startMs) && Number.isFinite(nowMs) ? Math.max(0, nowMs - startMs) : 0;
  const kind: GotchiFeedEntryKind = options.kind ?? 'step';
  const toolName = options.toolName?.trim() || run.currentTool;
  const gotchiName = options.gotchiName?.trim() || run.gotchiName;
  const payload = formatLivePayloadPreview(options.payload);
  const command = options.command ?? (kind === 'command' ? payload : run.currentCommand || undefined);

  const entry: GotchiFeedEntry = {
    id: makeId('gent'),
    runId: run.id,
    timestampIso: nowIso,
    elapsedMs,
    kind,
    gotchiName,
    toolName,
    command,
    summary: options.summary,
    payload: payload || undefined,
    status: options.status ?? run.status,
  };

  const nextTools = run.tools.includes(toolName) ? run.tools : [...run.tools, toolName];
  const nextEntries = [...run.entries, entry].slice(-MAX_ENTRIES_PER_RUN);

  return {
    ...run,
    tools: nextTools,
    currentTool: toolName,
    currentCommand: options.command ?? run.currentCommand,
    currentStep: kind === 'step' || kind === 'summary' || kind === 'error' ? options.summary : run.currentStep,
    progressDone:
      typeof options.progressDone === 'number'
        ? Math.max(0, options.progressDone)
        : run.progressDone,
    progressTotal:
      typeof options.progressTotal === 'number'
        ? Math.max(1, options.progressTotal)
        : run.progressTotal,
    lastInput: kind === 'input' && payload ? payload : run.lastInput,
    lastOutput: kind === 'output' && payload ? payload : run.lastOutput,
    status: options.status ?? run.status,
    entries: nextEntries,
  };
}

export function completeGotchiLiveRun(
  run: GotchiLiveRun,
  options: FinishGotchiRunOptions,
  nowIso = new Date().toISOString()
): GotchiLiveRun {
  const withOutput =
    options.output !== undefined
      ? appendGotchiFeedEntry(
          run,
          {
            kind: 'output',
            toolName: options.toolName ?? run.currentTool,
            command: options.command ?? run.currentCommand,
            summary: `Output received from ${options.toolName ?? run.currentTool}.`,
            payload: options.output,
            status: options.status,
          },
          nowIso
        )
      : run;

  const finished = appendGotchiFeedEntry(
    withOutput,
    {
      kind: options.status === 'error' ? 'error' : 'summary',
      toolName: options.toolName ?? run.currentTool,
      command: options.command ?? run.currentCommand,
      summary: options.summary,
      status: options.status,
      progressDone: withOutput.progressTotal,
    },
    nowIso
  );

  return {
    ...finished,
    completedAtIso: nowIso,
    status: options.status,
  };
}

export function buildLiveRunTranscript(run: GotchiLiveRun): string {
  const lines = [
    `PlatyPi OS · Gotchi Live Execution Transcript`,
    `Run: ${run.title} [${GOTCHI_RUN_MODE_LABELS[run.mode]}]`,
    `Gotchi: ${run.gotchiName}`,
    `Tools: ${run.tools.join(', ')}`,
    `Status: ${run.status.toUpperCase()}`,
    `Started: ${run.startedAtIso}`,
    run.completedAtIso ? `Completed: ${run.completedAtIso}` : `Completed: (still running)`,
    `---`,
  ];
  for (const e of run.entries) {
    const secs = (e.elapsedMs / 1000).toFixed(2);
    lines.push(`[+${secs}s] [${e.kind.toUpperCase()}] [${e.gotchiName} -> ${e.toolName}] ${e.summary}`);
    if (e.command && e.kind === 'command') {
      lines.push(`  $ ${e.command}`);
    } else if (e.payload) {
      for (const pLine of e.payload.split('\n')) {
        lines.push(`  ${pLine}`);
      }
    }
  }
  return lines.join('\n');
}

export function summarizeActiveRuns(runs: GotchiLiveRun[]): {
  runningCount: number;
  totalCount: number;
  latestRun: GotchiLiveRun | null;
} {
  let runningCount = 0;
  for (const r of runs) {
    if (r.status === 'running') runningCount += 1;
  }
  return {
    runningCount,
    totalCount: runs.length,
    latestRun: runs[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Global in-memory pub/sub controller (shared across all labs & panels)
// ---------------------------------------------------------------------------

type SnapshotListener = (snapshot: GotchiFeedSnapshot) => void;

let state: GotchiFeedSnapshot = {
  runs: [],
  activeRunId: null,
  isOpen: false,
  isMinimized: false,
};

const listeners = new Set<SnapshotListener>();

function emit(): void {
  const snapshot: GotchiFeedSnapshot = {
    runs: state.runs,
    activeRunId: state.activeRunId,
    isOpen: state.isOpen,
    isMinimized: state.isMinimized,
  };
  listeners.forEach((fn) => fn(snapshot));
}

export function getGotchiFeedSnapshot(): GotchiFeedSnapshot {
  return state;
}

export function subscribeGotchiFeed(listener: SnapshotListener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function startGotchiRun(options: StartGotchiRunOptions): string {
  const run = createGotchiLiveRun(options);
  const autoOpen = options.autoOpen !== false;
  state = {
    runs: [run, ...state.runs].slice(0, MAX_RETAINED_RUNS),
    activeRunId: run.id,
    isOpen: autoOpen ? true : state.isOpen,
    isMinimized: autoOpen ? false : state.isMinimized,
  };
  emit();
  return run.id;
}

export function logGotchiEvent(runId: string, options: LogGotchiEventOptions): void {
  const idx = state.runs.findIndex((r) => r.id === runId);
  if (idx === -1) return;
  const nextRuns = [...state.runs];
  nextRuns[idx] = appendGotchiFeedEntry(nextRuns[idx], options);
  state = { ...state, runs: nextRuns };
  emit();
}

export function finishGotchiRun(runId: string, options: FinishGotchiRunOptions): void {
  const idx = state.runs.findIndex((r) => r.id === runId);
  if (idx === -1) return;
  const nextRuns = [...state.runs];
  nextRuns[idx] = completeGotchiLiveRun(nextRuns[idx], options);
  state = { ...state, runs: nextRuns };
  emit();
}

export function setGotchiMonitorOpen(open: boolean): void {
  state = { ...state, isOpen: open, isMinimized: open ? false : state.isMinimized };
  emit();
}

export function setGotchiMonitorMinimized(minimized: boolean): void {
  state = { ...state, isMinimized: minimized };
  emit();
}

export function selectGotchiActiveRun(runId: string): void {
  if (!state.runs.some((r) => r.id === runId)) return;
  state = { ...state, activeRunId: runId };
  emit();
}

export function clearGotchiRunHistory(): void {
  const stillRunning = state.runs.filter((r) => r.status === 'running');
  state = {
    ...state,
    runs: stillRunning,
    activeRunId: stillRunning[0]?.id ?? null,
  };
  emit();
}
