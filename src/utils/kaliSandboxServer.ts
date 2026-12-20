import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { isPrivateLabIp } from './cyberRangeEngine.ts';
import {
  type CodeLanguageId,
  CROSS_OS_SECURITY_TOOLS,
  type CrossOsToolSpec,
  KALI_CLI_HELP_ENTRIES,
  KALI_STARTER_SCRIPTS,
  type SecurityToolOsScope,
  sanitizeSessionId,
  tokenizeShellCommand,
  validateCliLine,
  validateSandboxCode,
} from './kaliTerminalEngine.ts';

const execFileAsync = promisify(execFile);

export const KALI_SANDBOX_ROOT = path.resolve(os.tmpdir(), 'platypi-kali-sandbox');
const EXEC_TIMEOUT_MS = 5000;
const EXEC_MAX_BUFFER = 64 * 1024;

export interface SandboxFileEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size: number;
}

export interface KaliCliExecResult {
  ok: boolean;
  clear?: boolean;
  cwd: string;
  displayCwd: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  files: SandboxFileEntry[];
}

export interface CodeRunResult {
  ok: boolean;
  language: CodeLanguageId;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  savedFilePath?: string;
}

export interface ProbedToolStatus extends CrossOsToolSpec {
  installedOnHost: boolean;
  resolvedPath: string | null;
}

export interface CrossOsToolsProbeResult {
  hostPlatform: 'linux' | 'windows' | 'darwin' | 'other';
  distroId: string;
  distroPrettyName: string;
  runtimes: Array<{ id: CodeLanguageId; label: string; path: string; available: boolean }>;
  tools: ProbedToolStatus[];
}

export interface KaliSessionSnapshot {
  displayCwd: string;
  cwd: string;
  files: SandboxFileEntry[];
  toolsProbe: CrossOsToolsProbeResult;
}

interface SessionState {
  sessionHome: string;
  cwd: string;
  history: string[];
  envVars: Record<string, string>;
}

const sessions = new Map<string, SessionState>();

const SAMPLE_BEACONS_JSON = JSON.stringify(
  [
    { ssid: 'Outback_Lab_5G', bssid: '02:42:ac:10:00:01', band: '5GHz', rssi: -46, security: 'WPA3-SAE' },
    { ssid: 'Field_AP_Guest', bssid: '02:42:ac:10:00:02', band: '2.4GHz', rssi: -58, security: 'Open' },
    { ssid: 'Kali_Mesh_Link', bssid: '02:42:ac:10:00:03', band: 'LoRa', rssi: -64, security: 'AES-256' },
    { ssid: 'Legacy_OT_Bridge', bssid: '02:42:ac:10:00:04', band: '2.4GHz', rssi: -71, security: 'WPA-TKIP' },
    { ssid: 'PlatyPi_T114_BLE', bssid: '02:42:ac:10:00:05', band: 'BLE', rssi: -52, security: 'LE-Secure' },
  ],
  null,
  2
);

const SAMPLE_WORDLIST = [
  'platypi',
  'outback123',
  'kali-lab-2026',
  'CorrectHorseBatteryStaple!',
  'admin',
  'P@rrotSec#99',
  '123456',
  'WireGuard-5v5!',
].join('\n');

const SAMPLE_README = `PlatyPiOS v1.1 — Kali CLI & Multi-Language Lab Sandbox
=======================================================
Runtimes enabled:
  - Bash      (/usr/bin/bash)
  - Python 3  (/usr/bin/python3)
  - JavaScript (/usr/local/bin/node)

Starter directories:
  ~/scripts/    Starter Bash (.sh), Python (.py), and JavaScript (.js) tools
  ~/captures/   Sample Wi-Fi, BLE, and LoRa telemetry captures (JSON)
  ~/wordlists/  Sample password audit wordlist
  ~/notes/      Scratchpad folder

Try running:
  ls -la ~/scripts
  bash ~/scripts/net_audit.sh
  python3 ~/scripts/beacon_analyzer.py
  node ~/scripts/packet_parse.js
`;

export function resolveJailedPath(
  sessionHome: string,
  currentCwd: string,
  target = '.'
): string {
  const normalizedHome = path.resolve(sessionHome);
  const raw = target.trim();
  let candidate: string;
  if (!raw || raw === '~') {
    candidate = normalizedHome;
  } else if (raw.startsWith('~/')) {
    candidate = path.resolve(normalizedHome, raw.slice(2));
  } else if (raw === '/home/platypi' || raw.startsWith('/home/platypi/')) {
    candidate = path.resolve(normalizedHome, raw.slice('/home/platypi'.length).replace(/^\/+/, ''));
  } else if (raw.startsWith('/')) {
    // Confine absolute paths inside the user's Kali home sandbox
    candidate = path.resolve(normalizedHome, raw.replace(/^\/+/, ''));
  } else {
    candidate = path.resolve(currentCwd, raw);
  }

  if (candidate !== normalizedHome && !candidate.startsWith(normalizedHome + path.sep)) {
    throw new Error(`Access denied: "${target}" escapes your jailed PlatyPiOS Kali home (~).`);
  }
  return candidate;
}

export function toDisplayCwd(sessionHome: string, cwd: string): string {
  const normHome = path.resolve(sessionHome);
  const normCwd = path.resolve(cwd);
  if (normCwd === normHome) return '~';
  if (normCwd.startsWith(normHome + path.sep)) {
    return `~/${normCwd.slice(normHome.length + 1).split(path.sep).join('/')}`;
  }
  return '~';
}

function buildCleanEnv(session: SessionState): NodeJS.ProcessEnv {
  return {
    PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: session.sessionHome,
    PWD: session.cwd,
    USER: 'platypi',
    LOGNAME: 'platypi',
    HOSTNAME: 'kali',
    TERM: 'xterm-256color',
    LANG: 'C.UTF-8',
    PLATYPI_OS: '1.1',
    ...session.envVars,
  };
}

async function seedSessionWorkspace(sessionHome: string): Promise<void> {
  await fs.mkdir(path.join(sessionHome, 'scripts'), { recursive: true });
  await fs.mkdir(path.join(sessionHome, 'captures'), { recursive: true });
  await fs.mkdir(path.join(sessionHome, 'wordlists'), { recursive: true });
  await fs.mkdir(path.join(sessionHome, 'notes'), { recursive: true });

  const seedWrites: Array<[string, string]> = [
    ['README-KALI.txt', SAMPLE_README],
    ['captures/sample_beacons.json', SAMPLE_BEACONS_JSON],
    ['wordlists/top_lab_words.txt', SAMPLE_WORDLIST],
    ['notes/kali_cheatsheet.md', '# Kali + PlatyPiOS Notes\n- Use `python3 ~/scripts/beacon_analyzer.py`\n- Use `node ~/scripts/packet_parse.js`\n'],
  ];
  for (const starter of KALI_STARTER_SCRIPTS) {
    seedWrites.push([starter.filename, starter.code]);
  }

  for (const [relPath, content] of seedWrites) {
    const abs = resolveJailedPath(sessionHome, sessionHome, relPath);
    try {
      await fs.access(abs);
    } catch {
      await fs.writeFile(abs, content, 'utf8');
    }
  }
}

export async function getOrCreateKaliSession(rawSessionId: unknown): Promise<SessionState> {
  const id = sanitizeSessionId(rawSessionId);
  let existing = sessions.get(id);
  const expectedHome = path.resolve(KALI_SANDBOX_ROOT, id);
  if (!expectedHome.startsWith(KALI_SANDBOX_ROOT + path.sep)) {
    throw new Error('Invalid sandbox session path.');
  }
  if (!existing) {
    await seedSessionWorkspace(expectedHome);
    existing = {
      sessionHome: expectedHome,
      cwd: expectedHome,
      history: [],
      envVars: {},
    };
    sessions.set(id, existing);
  }
  return existing;
}

export async function listDirectoryEntries(
  sessionHome: string,
  targetDir: string
): Promise<SandboxFileEntry[]> {
  const entries = await fs.readdir(targetDir, { withFileTypes: true });
  const mapped: SandboxFileEntry[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('._run_')) continue;
    const abs = path.join(targetDir, entry.name);
    const st = await fs.stat(abs);
    mapped.push({
      name: entry.name,
      path: toDisplayCwd(sessionHome, abs),
      type: entry.isDirectory() ? 'dir' : 'file',
      size: st.size,
    });
  }
  return mapped.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function listWorkspaceScriptFiles(sessionHome: string): Promise<SandboxFileEntry[]> {
  const results: SandboxFileEntry[] = [];
  async function walk(dir: string, depth: number) {
    if (depth > 2) return;
    const items = await listDirectoryEntries(sessionHome, dir);
    for (const item of items) {
      results.push(item);
      if (item.type === 'dir') {
        const sub = resolveJailedPath(sessionHome, sessionHome, item.path);
        await walk(sub, depth + 1);
      }
    }
  }
  await walk(sessionHome, 0);
  return results;
}

async function resolveBinaryOnHost(binaryName: string): Promise<string | null> {
  if (!/^[a-zA-Z0-9._-]+$/.test(binaryName)) return null;
  const locator = process.platform === 'win32' ? 'where' : 'which';
  try {
    const { stdout } = await execFileAsync(locator, [binaryName], {
      shell: false,
      timeout: 1200,
      maxBuffer: 4096,
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    return first || null;
  } catch {
    return null;
  }
}

export async function probeCrossOsSecurityTools(): Promise<CrossOsToolsProbeResult> {
  const plat = os.platform();
  const hostPlatform: CrossOsToolsProbeResult['hostPlatform'] =
    plat === 'win32' ? 'windows' : plat === 'linux' ? 'linux' : plat === 'darwin' ? 'darwin' : 'other';

  let distroId: string = plat;
  let distroPrettyName = `${os.type()} ${os.release()}`;
  if (plat === 'linux') {
    try {
      const osRel = await fs.readFile('/etc/os-release', 'utf8');
      const idMatch = /^ID=["']?([a-zA-Z0-9._-]+)["']?/m.exec(osRel);
      const prettyMatch = /^PRETTY_NAME=["']?([^"\n]+)["']?/m.exec(osRel);
      if (idMatch?.[1]) distroId = idMatch[1].toLowerCase();
      if (prettyMatch?.[1]) distroPrettyName = prettyMatch[1];
    } catch {
      // keep default OS type/release
    }
  }

  const runtimeChecks = await Promise.all([
    resolveBinaryOnHost('bash').then((p) => ({ id: 'bash' as const, label: 'Bash', path: p || '/usr/bin/bash', available: Boolean(p) })),
    resolveBinaryOnHost('python3').then((p) => ({ id: 'python' as const, label: 'Python 3', path: p || '/usr/bin/python3', available: Boolean(p) })),
    resolveBinaryOnHost('node').then((p) => ({ id: 'javascript' as const, label: 'JavaScript (Node)', path: p || '/usr/local/bin/node', available: Boolean(p) })),
  ]);

  const tools = await Promise.all(
    CROSS_OS_SECURITY_TOOLS.map(async (tool) => {
      const candidateBin = plat === 'win32' ? tool.windowsBin : tool.linuxBin;
      const resolvedPath = await resolveBinaryOnHost(candidateBin);
      return {
        ...tool,
        installedOnHost: Boolean(resolvedPath),
        resolvedPath,
      };
    })
  );

  return {
    hostPlatform,
    distroId,
    distroPrettyName,
    runtimes: runtimeChecks,
    tools,
  };
}

export async function getSessionSnapshot(rawSessionId: unknown): Promise<KaliSessionSnapshot> {
  const session = await getOrCreateKaliSession(rawSessionId);
  const [files, toolsProbe] = await Promise.all([
    listWorkspaceScriptFiles(session.sessionHome),
    probeCrossOsSecurityTools(),
  ]);
  return {
    displayCwd: toDisplayCwd(session.sessionHome, session.cwd),
    cwd: session.cwd,
    files,
    toolsProbe,
  };
}

export async function saveWorkspaceFile(
  rawSessionId: unknown,
  relPath: string,
  content: string
): Promise<{ path: string; files: SandboxFileEntry[] }> {
  const session = await getOrCreateKaliSession(rawSessionId);
  const abs = resolveJailedPath(session.sessionHome, session.sessionHome, relPath);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf8');
  return {
    path: toDisplayCwd(session.sessionHome, abs),
    files: await listWorkspaceScriptFiles(session.sessionHome),
  };
}

export async function readWorkspaceFile(
  rawSessionId: unknown,
  relPath: string
): Promise<{ path: string; content: string }> {
  const session = await getOrCreateKaliSession(rawSessionId);
  const abs = resolveJailedPath(session.sessionHome, session.cwd, relPath);
  const st = await fs.stat(abs);
  if (st.isDirectory()) {
    throw new Error(`"${relPath}" is a directory.`);
  }
  const content = await fs.readFile(abs, 'utf8');
  return {
    path: toDisplayCwd(session.sessionHome, abs),
    content: content.slice(0, 64 * 1024),
  };
}

export async function executeSandboxCode(opts: {
  sessionId: unknown;
  language: CodeLanguageId;
  code: string;
  filename?: string;
}): Promise<CodeRunResult> {
  const started = Date.now();
  const check = validateSandboxCode(opts.code, opts.language);
  if (!check.valid) {
    return {
      ok: false,
      language: opts.language,
      stdout: '',
      stderr: check.error || 'Code blocked by PlatyPiOS sandbox policy.',
      exitCode: 126,
      durationMs: Date.now() - started,
    };
  }

  const session = await getOrCreateKaliSession(opts.sessionId);
  const ext = opts.language === 'python' ? '.py' : opts.language === 'javascript' ? '.js' : '.sh';
  const tempName = `._run_${Date.now()}_${crypto.randomBytes(3).toString('hex')}${ext}`;
  const tempPath = resolveJailedPath(session.sessionHome, session.cwd, tempName);

  let savedFilePath: string | undefined;
  if (opts.filename && opts.filename.trim()) {
    const saveTarget = resolveJailedPath(session.sessionHome, session.sessionHome, opts.filename.trim());
    await fs.mkdir(path.dirname(saveTarget), { recursive: true });
    await fs.writeFile(saveTarget, opts.code, 'utf8');
    savedFilePath = toDisplayCwd(session.sessionHome, saveTarget);
  }

  await fs.writeFile(tempPath, opts.code, 'utf8');

  const binary =
    opts.language === 'python'
      ? '/usr/bin/python3'
      : opts.language === 'javascript'
      ? '/usr/local/bin/node'
      : '/usr/bin/bash';
  const args =
    opts.language === 'python'
      ? ['-I', '-B', tempPath]
      : opts.language === 'javascript'
      ? ['--no-warnings', tempPath]
      : ['--noprofile', '--norc', tempPath];

  try {
    const { stdout, stderr } = await execFileAsync(binary, args, {
      cwd: session.cwd,
      env: buildCleanEnv(session),
      timeout: EXEC_TIMEOUT_MS,
      maxBuffer: EXEC_MAX_BUFFER,
    });
    return {
      ok: true,
      language: opts.language,
      stdout: stdout || '',
      stderr: stderr || '',
      exitCode: 0,
      durationMs: Date.now() - started,
      savedFilePath,
    };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number; killed?: boolean; message?: string };
    const timeoutNote = e.killed ? '\n[Process terminated: 5s sandbox time limit exceeded]' : '';
    return {
      ok: false,
      language: opts.language,
      stdout: typeof e.stdout === 'string' ? e.stdout : '',
      stderr: `${typeof e.stderr === 'string' ? e.stderr : e.message || 'Execution failed'}${timeoutNote}`.trim(),
      exitCode: typeof e.code === 'number' ? e.code : 1,
      durationMs: Date.now() - started,
      savedFilePath,
    };
  } finally {
    await fs.unlink(tempPath).catch(() => {});
  }
}

async function runSingleCliStage(
  session: SessionState,
  rawStage: string,
  stdinText: string | null
): Promise<{
  clear?: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
}> {
  const tokens = tokenizeShellCommand(rawStage.trim());
  if (tokens.length === 0) {
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  const cmd = tokens[0];
  const args = tokens.slice(1);

  if (cmd === 'clear') {
    return { clear: true, stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'help') {
    const lines = [
      'PlatyPiOS Kali CLI — Supported Commands & Languages',
      '--------------------------------------------------',
      ...KALI_CLI_HELP_ENTRIES.map((e) => `  ${e.cmd.padEnd(36)} ${e.desc}`),
    ];
    return { stdout: `${lines.join('\n')}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'history') {
    const out = session.history.map((h, i) => `  ${String(i + 1).padStart(3)}  ${h}`).join('\n');
    return { stdout: out ? `${out}\n` : '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'pwd') {
    return { stdout: `/home/platypi${toDisplayCwd(session.sessionHome, session.cwd).slice(1)}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'whoami') {
    return { stdout: 'platypi\n', stderr: '', exitCode: 0 };
  }

  if (cmd === 'hostname') {
    return { stdout: 'kali\n', stderr: '', exitCode: 0 };
  }

  if (cmd === 'id') {
    return { stdout: 'uid=1000(platypi) gid=1000(platypi) groups=1000(platypi),27(sudo),1337(kali-lab)\n', stderr: '', exitCode: 0 };
  }

  if (cmd === 'uname') {
    const all = args.includes('-a');
    return {
      stdout: all
        ? `Linux kali 6.8.11-kali-platypi #1 SMP PREEMPT_DYNAMIC ${os.arch()} GNU/Linux\n`
        : 'Linux\n',
      stderr: '',
      exitCode: 0,
    };
  }

  if (cmd === 'date') {
    return { stdout: `${new Date().toUTCString()}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'env' || cmd === 'printenv') {
    const e = buildCleanEnv(session);
    return {
      stdout: `${Object.entries(e).map(([k, v]) => `${k}=${v}`).join('\n')}\n`,
      stderr: '',
      exitCode: 0,
    };
  }

  if (cmd === 'export') {
    const pair = args.join(' ');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).replace(/[^A-Z0-9_]/gi, '');
      const v = pair.slice(eq + 1).replace(/^['"]|['"]$/g, '').slice(0, 128);
      if (k && k !== 'PATH' && k !== 'HOME' && k !== 'LD_PRELOAD') {
        session.envVars[k] = v;
      }
    }
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'which') {
    const target = args[0] || '';
    const map: Record<string, string> = {
      bash: '/usr/bin/bash',
      python: '/usr/bin/python3',
      python3: '/usr/bin/python3',
      node: '/usr/local/bin/node',
      js: '/usr/local/bin/node',
    };
    if (map[target]) return { stdout: `${map[target]}\n`, stderr: '', exitCode: 0 };
    return { stdout: '', stderr: `${target}: not found\n`, exitCode: 1 };
  }

  if (cmd === 'kali-tools' || cmd === 'platypi' || cmd === 'tools' || cmd === 'tool') {
    const scopeArg = (args[0] || '').toLowerCase() as SecurityToolOsScope | '';
    const filterScope: SecurityToolOsScope | null =
      scopeArg === 'kali' || scopeArg === 'parrot' || scopeArg === 'windows' ? scopeArg : null;

    const probe = await probeCrossOsSecurityTools();
    const filteredTools = filterScope
      ? probe.tools.filter((t) => t.osAvailability.includes(filterScope))
      : probe.tools;

    const headerLines = [
      `PlatyPiOS v1.1 Cross-OS Pentest & Security Workbench (${probe.distroPrettyName})`,
      `Runtimes: ${probe.runtimes.map((r) => `${r.label}=[${r.available ? 'READY' : 'MISSING'}]`).join(' | ')}`,
      filterScope ? `Showing tools for OS scope: ${filterScope.toUpperCase()}` : 'Showing Kali Linux + Parrot OS + Windows SecOps tool bridge:',
      '-------------------------------------------------------------------------',
      ...filteredTools.map((t) => {
        const statusTag = t.installedOnHost ? `[HOST READY: ${t.resolvedPath}]` : '[HOST-SIDE BRIDGE]';
        const scopes = t.osAvailability.map((s) => s.toUpperCase()).join('/');
        return `  • ${t.name.padEnd(28)} ${statusTag}\n    Kali: ${t.kaliEquivalent} | OS: ${scopes} | Try: ${t.safeCommandExample}`;
      }),
    ];
    return { stdout: `${headerLines.join('\n')}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'ip' || cmd === 'ifconfig') {
    const ifaces = os.networkInterfaces();
    const lines: string[] = [];
    for (const [name, addrs] of Object.entries(ifaces)) {
      for (const addr of addrs ?? []) {
        if (addr.family === 'IPv4') {
          lines.push(`${name.padEnd(10)} UP   ${addr.address}/${addr.netmask} (${addr.internal ? 'loopback' : 'private/host'})`);
        }
      }
    }
    return { stdout: `${lines.join('\n')}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'ss' || cmd === 'netstat') {
    return {
      stdout:
        'Netid State  Local Address:Port   Process\n' +
        'tcp   LISTEN 0.0.0.0:3000         platypi-server (HTTP + /ws/cyber-range)\n',
      stderr: '',
      exitCode: 0,
    };
  }

  if (cmd === 'cd') {
    const target = args[0] || '~';
    const nextDir = resolveJailedPath(session.sessionHome, session.cwd, target);
    const st = await fs.stat(nextDir);
    if (!st.isDirectory()) {
      return { stdout: '', stderr: `bash: cd: ${target}: Not a directory\n`, exitCode: 1 };
    }
    session.cwd = nextDir;
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'ls' || cmd === 'll') {
    const showLong = cmd === 'll' || args.some((a) => a.startsWith('-') && (a.includes('l') || a.includes('a')));
    const pathArg = args.find((a) => !a.startsWith('-')) || '.';
    const target = resolveJailedPath(session.sessionHome, session.cwd, pathArg);
    const st = await fs.stat(target);
    if (!st.isDirectory()) {
      return { stdout: `${path.basename(target)}\n`, stderr: '', exitCode: 0 };
    }
    const items = await listDirectoryEntries(session.sessionHome, target);
    if (showLong) {
      const lines = [
        `total ${items.length}`,
        ...items.map(
          (i) =>
            `${i.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'} 1 platypi platypi ${String(i.size).padStart(6)} ${i.name}${i.type === 'dir' ? '/' : ''}`
        ),
      ];
      return { stdout: `${lines.join('\n')}\n`, stderr: '', exitCode: 0 };
    }
    return {
      stdout: `${items.map((i) => (i.type === 'dir' ? `${i.name}/` : i.name)).join('  ')}\n`,
      stderr: '',
      exitCode: 0,
    };
  }

  if (cmd === 'tree') {
    const all = await listWorkspaceScriptFiles(session.sessionHome);
    const lines = ['.', ...all.map((i) => `├── ${i.path.replace(/^~\//, '')}${i.type === 'dir' ? '/' : ''}`)];
    return { stdout: `${lines.join('\n')}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'mkdir') {
    const dirs = args.filter((a) => !a.startsWith('-'));
    if (dirs.length === 0) return { stdout: '', stderr: 'mkdir: missing operand\n', exitCode: 1 };
    for (const d of dirs) {
      const abs = resolveJailedPath(session.sessionHome, session.cwd, d);
      await fs.mkdir(abs, { recursive: true });
    }
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'touch') {
    if (args.length === 0) return { stdout: '', stderr: 'touch: missing file operand\n', exitCode: 1 };
    for (const f of args) {
      const abs = resolveJailedPath(session.sessionHome, session.cwd, f);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      const handle = await fs.open(abs, 'a');
      await handle.close();
    }
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'rm') {
    const targets = args.filter((a) => !a.startsWith('-'));
    const recursive = args.some((a) => a.startsWith('-') && a.includes('r'));
    if (targets.length === 0) return { stdout: '', stderr: 'rm: missing operand\n', exitCode: 1 };
    for (const t of targets) {
      const abs = resolveJailedPath(session.sessionHome, session.cwd, t);
      if (abs === session.sessionHome) {
        return { stdout: '', stderr: 'rm: cannot remove Kali home directory (~)\n', exitCode: 1 };
      }
      await fs.rm(abs, { recursive, force: args.some((a) => a.includes('f')) });
    }
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'cp' || cmd === 'mv') {
    if (args.length < 2) return { stdout: '', stderr: `${cmd}: missing destination file operand\n`, exitCode: 1 };
    const src = resolveJailedPath(session.sessionHome, session.cwd, args[0]);
    const dst = resolveJailedPath(session.sessionHome, session.cwd, args[1]);
    if (cmd === 'cp') {
      await fs.copyFile(src, dst);
    } else {
      await fs.rename(src, dst);
    }
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'echo') {
    const expanded = args.map((a) =>
      a.replace(/\$([A-Z0-9_]+)/gi, (_, varName) => buildCleanEnv(session)[varName] ?? '')
    );
    return { stdout: `${expanded.join(' ')}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'cat' || cmd === 'head' || cmd === 'tail') {
    let text = stdinText ?? '';
    if (args.filter((a) => !a.startsWith('-')).length > 0) {
      const chunks: string[] = [];
      for (const f of args.filter((a) => !a.startsWith('-'))) {
        const abs = resolveJailedPath(session.sessionHome, session.cwd, f);
        chunks.push(await fs.readFile(abs, 'utf8'));
      }
      text = chunks.join('\n');
    }
    if (cmd === 'head' || cmd === 'tail') {
      const nFlag = args.find((a) => /^-\d+$/.test(a));
      const count = nFlag ? Math.min(200, Math.abs(Number(nFlag))) : 10;
      const lines = text.split(/\r?\n/);
      const sliced = cmd === 'head' ? lines.slice(0, count) : lines.slice(-count);
      return { stdout: `${sliced.join('\n')}\n`, stderr: '', exitCode: 0 };
    }
    return { stdout: text.endsWith('\n') || !text ? text : `${text}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'wc') {
    let text = stdinText ?? '';
    const fileArg = args.find((a) => !a.startsWith('-'));
    if (fileArg) {
      text = await fs.readFile(resolveJailedPath(session.sessionHome, session.cwd, fileArg), 'utf8');
    }
    const lines = text ? text.split(/\r?\n/).length - (text.endsWith('\n') ? 1 : 0) : 0;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const bytes = Buffer.byteLength(text, 'utf8');
    if (args.includes('-l')) return { stdout: `${lines}${fileArg ? ` ${fileArg}` : ''}\n`, stderr: '', exitCode: 0 };
    return { stdout: `${lines} ${words} ${bytes}${fileArg ? ` ${fileArg}` : ''}\n`, stderr: '', exitCode: 0 };
  }

  if (cmd === 'grep') {
    const ignoreCase = args.includes('-i');
    const positional = args.filter((a) => !a.startsWith('-'));
    const pat = positional[0];
    if (!pat) return { stdout: '', stderr: 'grep: missing pattern\n', exitCode: 2 };
    let text = stdinText ?? '';
    if (positional[1]) {
      text = await fs.readFile(resolveJailedPath(session.sessionHome, session.cwd, positional[1]), 'utf8');
    }
    const regex = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ignoreCase ? 'i' : '');
    const matched = text.split(/\r?\n/).filter((line) => regex.test(line));
    return { stdout: matched.length ? `${matched.join('\n')}\n` : '', stderr: '', exitCode: matched.length ? 0 : 1 };
  }

  if (cmd === 'sort' || cmd === 'uniq') {
    let text = stdinText ?? '';
    const fileArg = args.find((a) => !a.startsWith('-'));
    if (fileArg) {
      text = await fs.readFile(resolveJailedPath(session.sessionHome, session.cwd, fileArg), 'utf8');
    }
    const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
    const result = cmd === 'sort' ? [...lines].sort() : [...new Set(lines)];
    return { stdout: result.length ? `${result.join('\n')}\n` : '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'find') {
    const all = await listWorkspaceScriptFiles(session.sessionHome);
    const nameIdx = args.indexOf('-name');
    const namePat = nameIdx >= 0 ? args[nameIdx + 1] : null;
    const matched = all.filter((entry) => {
      if (!namePat) return true;
      const rx = new RegExp('^' + namePat.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$');
      return rx.test(entry.name);
    });
    return {
      stdout: matched.map((m) => m.path).join('\n') + (matched.length ? '\n' : ''),
      stderr: '',
      exitCode: 0,
    };
  }

  if (cmd === 'sha256sum' || cmd === 'md5sum') {
    const algo = cmd === 'sha256sum' ? 'sha256' : 'md5';
    if (args.length === 0 && stdinText !== null) {
      const digest = crypto.createHash(algo).update(stdinText).digest('hex');
      return { stdout: `${digest}  -\n`, stderr: '', exitCode: 0 };
    }
    const lines: string[] = [];
    for (const f of args) {
      const abs = resolveJailedPath(session.sessionHome, session.cwd, f);
      const buf = await fs.readFile(abs);
      lines.push(`${crypto.createHash(algo).update(buf).digest('hex')}  ${f}`);
    }
    return { stdout: lines.length ? `${lines.join('\n')}\n` : '', stderr: '', exitCode: 0 };
  }

  if (cmd === 'base64') {
    const decode = args.includes('-d') || args.includes('--decode');
    let text = stdinText ?? '';
    const fileArg = args.find((a) => !a.startsWith('-'));
    if (fileArg) {
      text = await fs.readFile(resolveJailedPath(session.sessionHome, session.cwd, fileArg), 'utf8');
    }
    const out = decode
      ? Buffer.from(text.trim(), 'base64').toString('utf8')
      : Buffer.from(text, 'utf8').toString('base64');
    return { stdout: `${out}\n`, stderr: '', exitCode: 0 };
  }

  // Real Runtime Invocations: bash, python3/python, node/js, or ./script.sh
  const isLocalDotScript = cmd.startsWith('./') || cmd.startsWith('~/');
  if (cmd === 'bash' || cmd === 'python3' || cmd === 'python' || cmd === 'node' || cmd === 'js' || isLocalDotScript) {
    const lang: CodeLanguageId =
      cmd === 'python3' || cmd === 'python'
        ? 'python'
        : cmd === 'node' || cmd === 'js'
        ? 'javascript'
        : 'bash';

    // Version flag support
    if (!isLocalDotScript && (args[0] === '--version' || args[0] === '-v' || args[0] === '-V')) {
      const bin = lang === 'python' ? '/usr/bin/python3' : lang === 'javascript' ? '/usr/local/bin/node' : '/usr/bin/bash';
      const { stdout } = await execFileAsync(bin, ['--version'], { env: buildCleanEnv(session), timeout: 2500 });
      return { stdout: stdout.split('\n')[0] + '\n', stderr: '', exitCode: 0 };
    }

    // Inline code flag (-c for bash/python3, -e for node)
    if (!isLocalDotScript && ((args[0] === '-c' && (lang === 'bash' || lang === 'python')) || (args[0] === '-e' && lang === 'javascript'))) {
      const inlineCode = args.slice(1).join(' ');
      const run = await executeSandboxCode({
        sessionId: path.basename(session.sessionHome),
        language: lang,
        code: inlineCode,
      });
      return { stdout: run.stdout, stderr: run.stderr, exitCode: run.exitCode };
    }

    // File execution (must stay strictly inside jailed sessionHome)
    const scriptTarget = isLocalDotScript ? cmd : args[0];
    if (!scriptTarget) {
      return {
        stdout: '',
        stderr: `Usage: ${cmd} <script_path> OR ${cmd} ${lang === 'javascript' ? '-e' : '-c'} "<code_snippet>"\n`,
        exitCode: 1,
      };
    }
    const absScript = resolveJailedPath(session.sessionHome, session.cwd, scriptTarget);
    const codeText = await fs.readFile(absScript, 'utf8');
    const inferredLang: CodeLanguageId = absScript.endsWith('.py')
      ? 'python'
      : absScript.endsWith('.js') || absScript.endsWith('.mjs')
      ? 'javascript'
      : lang;
    const run = await executeSandboxCode({
      sessionId: path.basename(session.sessionHome),
      language: inferredLang,
      code: codeText,
    });
    return { stdout: run.stdout, stderr: run.stderr, exitCode: run.exitCode };
  }

  // Safe Allowlisted Kali / Parrot / Windows Security Tool Bridge
  const ubertoothAlias =
    cmd === 'ubertooth-btle' || cmd === 'ubertooth-rx' || cmd === 'ubertooth-specan' || cmd === 'ubertooth-util';
  const matchedTool = ubertoothAlias
    ? {
        id: 'ubertooth',
        name: 'Koala Ubertooth-One Lab',
        kaliEquivalent: 'Ubertooth Suite',
        linuxBin: cmd,
        windowsBin: 'usbipd.exe',
        kaliPackage: 'sudo apt install -y ubertooth libbtbb1',
        parrotPackage: 'sudo apt install -y ubertooth libbtbb1',
        windowsPackage: 'Zadig WinUSB (1D50:6002) or usbipd-win -> WSL2 Kali',
        safeCommandExample: `${cmd} -h`,
        windowsCommandExample: 'usbipd.exe list',
      }
    : CROSS_OS_SECURITY_TOOLS.find(
        (t) =>
          cmd === t.linuxBin ||
          cmd === t.windowsBin ||
          cmd === t.id ||
          (cmd === 'powershell' && t.id === 'win-secops')
      );
  if (matchedTool) {
    const targetBin = process.platform === 'win32' ? matchedTool.windowsBin : matchedTool.linuxBin;
    const binPath = await resolveBinaryOnHost(targetBin);

    const isAllowedLabTarget = (host: string): boolean =>
      host === 'localhost' || host === '127.0.0.1' || isPrivateLabIp(host).valid;

    // Special loopback/RFC1918 IP safety validation if nmap is invoked directly
    if (matchedTool.id === 'nmap') {
      const hostArgs = args.filter((a) => !a.startsWith('-'));
      const unsafeHost = hostArgs.find((h) => !isAllowedLabTarget(h));
      if (unsafeHost) {
        return {
          stdout: '',
          stderr: `Security guard: '${unsafeHost}' is blocked. PlatyPiOS only allows loopback (127.0.0.1) or RFC1918 private lab targets (10.x, 172.16-31.x, 192.168.x).\n`,
          exitCode: 126,
        };
      }
    }

    if (!binPath) {
      const lines = [
        `[${matchedTool.name} — ${matchedTool.kaliEquivalent}] is not pre-installed inside this sandboxed runtime (${os.platform()}).`,
        `PlatyPiOS provides native Kali Linux, Parrot OS, and Windows SecOps integration when run on your host OS:`,
        `  • Kali Linux : ${matchedTool.kaliPackage}`,
        `  • Parrot OS  : ${matchedTool.parrotPackage}`,
        `  • Windows    : ${matchedTool.windowsPackage}`,
        `  • Safe Check : ${matchedTool.safeCommandExample}  (Win: ${matchedTool.windowsCommandExample})`,
      ];
      return { stdout: `${lines.join('\n')}\n`, stderr: '', exitCode: 0 };
    }

    // Strict flag allowlist for host-installed pentest tools via shell: false
    const allowedSafeFlags = new Set([
      '--version',
      '-version',
      '-Version',
      'version',
      '-ver',
      '-v',
      '-V',
      '--help',
      '-h',
      '-D',
      '--list=formats',
      'status',
      '-sn',
      '-sV',
      '-tuln',
      '-I',
      '-s',
      '-f',
      '-n',
      '-p',
      '-z',
    ]);
    const sanitizedArgs: string[] = [];
    for (const a of args) {
      if (allowedSafeFlags.has(a) || isAllowedLabTarget(a)) {
        sanitizedArgs.push(a);
      } else {
        return {
          stdout: '',
          stderr: `Safe bridge guard: argument '${a}' is restricted. Allowed flags: --version, -Version, -V, -ver, --help, -D, status, -sn, -sV on private/loopback targets.\n`,
          exitCode: 126,
        };
      }
    }

    try {
      const { stdout, stderr } = await execFileAsync(binPath, sanitizedArgs, {
        cwd: session.cwd,
        env: buildCleanEnv(session),
        shell: false,
        timeout: EXEC_TIMEOUT_MS,
        maxBuffer: EXEC_MAX_BUFFER,
      });
      return { stdout: stdout || '', stderr: stderr || '', exitCode: 0 };
    } catch (err: unknown) {
      const e = err as { stdout?: string; stderr?: string; code?: number; message?: string };
      return {
        stdout: typeof e.stdout === 'string' ? e.stdout : '',
        stderr: typeof e.stderr === 'string' ? e.stderr : e.message || `${cmd} exited with error\n`,
        exitCode: typeof e.code === 'number' ? e.code : 1,
      };
    }
  }

  return {
    stdout: '',
    stderr: `bash: ${cmd}: command not found (try 'help', 'tools', or run 'bash', 'python3', 'node')\n`,
    exitCode: 127,
  };
}

export async function executeKaliCliCommand(
  rawSessionId: unknown,
  rawLine: string
): Promise<KaliCliExecResult> {
  const started = Date.now();
  const session = await getOrCreateKaliSession(rawSessionId);
  const trimmed = rawLine.trim();

  if (!trimmed) {
    return {
      ok: true,
      cwd: session.cwd,
      displayCwd: toDisplayCwd(session.sessionHome, session.cwd),
      stdout: '',
      stderr: '',
      exitCode: 0,
      durationMs: 0,
      files: await listWorkspaceScriptFiles(session.sessionHome),
    };
  }

  const safety = validateCliLine(trimmed);
  if (!safety.valid) {
    return {
      ok: false,
      cwd: session.cwd,
      displayCwd: toDisplayCwd(session.sessionHome, session.cwd),
      stdout: '',
      stderr: `${safety.error}\n`,
      exitCode: 126,
      durationMs: Date.now() - started,
      files: await listWorkspaceScriptFiles(session.sessionHome),
    };
  }

  session.history.push(trimmed);
  if (session.history.length > 100) session.history.shift();

  try {
    // Handle output redirection (> or >>) outside quotes at the tail of command
    let commandPart = trimmed;
    let redirectTarget: { file: string; append: boolean } | null = null;
    const redirMatch = /^(.*?)\s*(>>|>)\s*([^\s'"]+)$/.exec(trimmed);
    if (redirMatch) {
      commandPart = redirMatch[1].trim();
      redirectTarget = {
        append: redirMatch[2] === '>>',
        file: redirMatch[3],
      };
    }

    // Support pipes across safe stages
    const stages = commandPart.split(/\s*\|\s*/).filter(Boolean);
    let pipeInput: string | null = null;
    let lastStderr = '';
    let lastExit = 0;
    let clear = false;

    for (const stage of stages) {
      const res = await runSingleCliStage(session, stage, pipeInput);
      if (res.clear) clear = true;
      pipeInput = res.stdout;
      if (res.stderr) lastStderr += res.stderr;
      lastExit = res.exitCode;
      if (res.exitCode !== 0 && stages.length === 1) break;
    }

    let finalStdout = pipeInput ?? '';
    if (redirectTarget && !clear) {
      const absOut = resolveJailedPath(session.sessionHome, session.cwd, redirectTarget.file);
      await fs.mkdir(path.dirname(absOut), { recursive: true });
      if (redirectTarget.append) {
        await fs.appendFile(absOut, finalStdout, 'utf8');
      } else {
        await fs.writeFile(absOut, finalStdout, 'utf8');
      }
      finalStdout = '';
    }

    return {
      ok: lastExit === 0,
      clear,
      cwd: session.cwd,
      displayCwd: toDisplayCwd(session.sessionHome, session.cwd),
      stdout: finalStdout,
      stderr: lastStderr,
      exitCode: lastExit,
      durationMs: Date.now() - started,
      files: await listWorkspaceScriptFiles(session.sessionHome),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      cwd: session.cwd,
      displayCwd: toDisplayCwd(session.sessionHome, session.cwd),
      stdout: '',
      stderr: `${err instanceof Error ? err.message : 'Command failed'}\n`,
      exitCode: 1,
      durationMs: Date.now() - started,
      files: await listWorkspaceScriptFiles(session.sessionHome),
    };
  }
}
