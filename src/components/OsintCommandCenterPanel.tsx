import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  ClipboardCheck,
  Copy,
  Globe,
  GraduationCap,
  HardDrive,
  Newspaper,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import { CompanionId } from '../data/seedData';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import {
  buildPassiveOsintPlaybook,
  OS_BOOT_PROFILES,
  TargetOsDistro,
} from '../utils/osintEngineLogic';
import {
  parseOllamaOverridesJson,
  PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY,
} from '../utils/hybridRouterLogic';
import {
  CERT_PRACTICE_QUESTIONS,
  OSINT_CERTIFICATION_COURSES,
  OSINT_INFO_BLOG_POSTS,
} from '../utils/osintCoursesLogic';
import { OsintAcademyPanel } from './OsintAcademyPanel';

interface OsintEnvTool {
  name: string;
  role: string;
  installed: boolean;
  path: string | null;
}

interface OsintEnvSnapshot {
  ok: boolean;
  platform: string;
  arch: string;
  distroId: TargetOsDistro;
  osPrettyName: string;
  isPortableUsb: boolean;
  localLlamaOnline: boolean;
  nodeVersion: string;
  tools: OsintEnvTool[];
}

interface OsintLookupResponse {
  ok: boolean;
  kind: 'domain' | 'public-ip' | 'mac-oui';
  target: string;
  timestamp: string;
  summaryLines: string[];
  macInfo?: {
    oui: string;
    vendor: string;
    classificationNote: string;
    locallyAdministered: boolean;
  };
  dns?: {
    aRecords: string[];
    aaaaRecords: string[];
    mxRecords: string[];
    nsRecords: string[];
    txtRecords: string[];
    dmarcRecords: string[];
    hasSpf: boolean;
    hasDmarc: boolean;
  };
  rdap?: Record<string, string> | null;
  ptrHosts?: string[];
}

interface AiBriefResult {
  title: string;
  shell: string;
  explanation: string;
  code: string;
  routeLabel: string;
  coinsCharged: number;
}

interface OsintCommandCenterPanelProps {
  activeCompanion?: CompanionId;
  aiWallet?: PublicAiWalletSnapshot | null;
  onWalletUpdated?: (wallet: PublicAiWalletSnapshot) => void;
  onOpenTokenStore?: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  onEarnTrainingXp?: (rewardKey: string, amount: number, reason: string) => void;
  onDispatchToStudio?: (promptText: string) => void;
}

const TARGET_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'example.com', value: 'example.com' },
  { label: '90:03:B7 (Parrot)', value: '90:03:B7' },
  { label: '58:96:1D (Flock)', value: '58:96:1D' },
  { label: '1.1.1.1 (Public IP)', value: '1.1.1.1' },
];

const PLAYBOOK_PRESETS: Array<{ label: string; goal: string }> = [
  { label: 'Domain DNS & DMARC', goal: 'Audit domain DNS, SPF, DMARC, and WHOIS passively' },
  { label: 'EXIF Photo Hygiene', goal: 'Inspect photo and document EXIF GPS metadata before sharing' },
  { label: 'Wi-Fi & SDR Stack', goal: 'Check local Wi-Fi interfaces, listening sockets, and tshark devices' },
];

export const OsintCommandCenterPanel: React.FC<OsintCommandCenterPanelProps> = ({
  activeCompanion = 'gatorgotchi',
  aiWallet = null,
  onWalletUpdated,
  onOpenTokenStore,
  onEarnTrainingXp,
  onDispatchToStudio,
}) => {
  const [env, setEnv] = useState<OsintEnvSnapshot | null>(null);
  const [envLoading, setEnvLoading] = useState(true);
  const [selectedDistro, setSelectedDistro] = useState<TargetOsDistro>('kali');
  const [copiedBootCmd, setCopiedBootCmd] = useState(false);

  const [lookupInput, setLookupInput] = useState('example.com');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<OsintLookupResponse | null>(null);

  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState('');
  const [aiBrief, setAiBrief] = useState<AiBriefResult | null>(null);

  const [playbookGoal, setPlaybookGoal] = useState(
    'Audit domain DNS, SPF, DMARC, and WHOIS passively'
  );
  const [copiedPlaybook, setCopiedPlaybook] = useState(false);
  const [osintViewMode, setOsintViewMode] = useState<'ops' | 'courses' | 'blogs' | 'exam'>('ops');

  const loadEnv = useCallback(async () => {
    setEnvLoading(true);
    try {
      const res = await fetch('/api/osint/env', { cache: 'no-store' });
      const data = (await res.json()) as Partial<OsintEnvSnapshot>;
      if (res.ok && data && data.ok) {
        const validDistro = OS_BOOT_PROFILES.some((p) => p.id === data.distroId)
          ? (data.distroId as TargetOsDistro)
          : 'kali';
        setEnv({
          ok: true,
          platform: typeof data.platform === 'string' ? data.platform : 'android',
          arch: typeof data.arch === 'string' ? data.arch : 'arm64',
          distroId: validDistro,
          osPrettyName:
            typeof data.osPrettyName === 'string' && data.osPrettyName.trim()
              ? data.osPrettyName
              : 'Local Offline Device',
          isPortableUsb: Boolean(data.isPortableUsb),
          localLlamaOnline: Boolean(data.localLlamaOnline),
          nodeVersion: typeof data.nodeVersion === 'string' ? data.nodeVersion : 'offline',
          tools: Array.isArray(data.tools) ? data.tools : [],
        });
        setSelectedDistro(validDistro);
      }
    } catch {
      // Keep graceful UI if server unavailable
    } finally {
      setEnvLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnv();
  }, [loadEnv]);

  const activeOsProfile =
    OS_BOOT_PROFILES.find((p) => p.id === selectedDistro) ?? OS_BOOT_PROFILES[0];

  const activePlaybook = buildPassiveOsintPlaybook(playbookGoal, selectedDistro);

  const handleCopyBootCmd = async () => {
    try {
      await navigator.clipboard.writeText(activeOsProfile.setupCommand);
      setCopiedBootCmd(true);
      window.setTimeout(() => setCopiedBootCmd(false), 1800);
    } catch {
      setCopiedBootCmd(false);
    }
  };

  const handleCopyPlaybook = async () => {
    try {
      await navigator.clipboard.writeText(activePlaybook.commands);
      setCopiedPlaybook(true);
      window.setTimeout(() => setCopiedPlaybook(false), 1800);
    } catch {
      setCopiedPlaybook(false);
    }
  };

  const runLookup = async (targetOverride?: string) => {
    const query = (targetOverride ?? lookupInput).trim();
    if (targetOverride !== undefined) {
      setLookupInput(targetOverride);
    }
    setLookupLoading(true);
    setLookupError('');
    setAiBrief(null);
    setAiBriefError('');

    try {
      const res = await fetch('/api/osint/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: query }),
      });
      const data = (await res.json()) as OsintLookupResponse & { error?: string };
      if (!res.ok || !data.ok) {
        setLookupResult(null);
        setLookupError(data.error || 'OSINT lookup failed.');
        return;
      }
      setLookupResult(data);
      onEarnTrainingXp?.(
        `osint:lookup:${data.kind}`,
        14,
        `Completed passive OSINT ${data.kind} check for ${data.target}`
      );
    } catch {
      setLookupResult(null);
      setLookupError('Unable to reach /api/osint/lookup on the local PlatyPi server.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleAskAiBrief = async () => {
    if (!lookupResult) return;
    setAiBriefLoading(true);
    setAiBriefError('');

    const targetLanguage = selectedDistro === 'windows' ? 'PowerShell' : 'Bash';
    const promptText = `Provide a concise, strictly defensive OSINT analyst brief and safe follow-up ${
      selectedDistro === 'windows' ? 'Windows PowerShell' : `${activeOsProfile.shortLabel} Bash (~ $)`
    } verification command for these public passive lookup findings:\n${lookupResult.summaryLines.join(
      '\n'
    )}`;

    try {
      let storedOllamaOverrides = {};
      try {
        storedOllamaOverrides = parseOllamaOverridesJson(
          window.localStorage.getItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY)
        );
      } catch {
        // Ignore storage restrictions
      }
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          companion: activeCompanion,
          targetLanguage,
          routingMode: 'auto',
          ollamaModelOverrides: storedOllamaOverrides,
        }),
      });
      const data = await res.json();
      if (data.wallet && onWalletUpdated) {
        onWalletUpdated(data.wallet);
      }
      if (res.status === 402 && data.code === 'MONTHLY_COIN_LIMIT_REACHED') {
        const est = data?.pauseEstimate as
          | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
          | undefined;
        setAiBriefError(
          est?.message ||
            data.error ||
            'Task paused safely (zero overdraft). Add Urban Poacher Tokens or use Local llama.cpp.'
        );
        onOpenTokenStore?.('store', est ?? null);
        return;
      }
      if (!res.ok) {
        setAiBriefError(data.error || 'AI briefing could not complete.');
        return;
      }
      setAiBrief({
        title: data.title || 'AI OSINT Defensive Brief',
        shell: data.shell || targetLanguage,
        explanation: data.explanation || '',
        code: data.code || '',
        routeLabel: data.routeInfo?.engineLabel || 'PlatyPi AI',
        coinsCharged: Number(data.coinCharge?.coinsCharged ?? 0),
      });
      onEarnTrainingXp?.(
        `osint:ai-brief:${lookupResult.kind}`,
        16,
        `Synthesized AI OSINT brief on ${lookupResult.target}`
      );
    } catch {
      setAiBriefError('Network error requesting AI OSINT brief.');
    } finally {
      setAiBriefLoading(false);
    }
  };

  const envTools = Array.isArray(env?.tools) ? env.tools : [];
  const installedToolsCount = envTools.filter((t) => t.installed).length;

  return (
    <div data-testid="osint-command-center" className="space-y-6">
      {/* OSINT Workspace Mode Switcher: Live Operations vs. Certification Courses, Blogs & Exam Prep */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9FB0C3]">
          <span className="font-mono text-[#5EEAD4] font-semibold">OSINT Workbench &amp; Academy</span>
          <span aria-hidden="true">·</span>
          <span>Live RDAP/DNS/OUI Lookups</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {OSINT_CERTIFICATION_COURSES.length} Official Cert Courses ({CERT_PRACTICE_QUESTIONS.length} Exam Questions)
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{OSINT_INFO_BLOG_POSTS.length} Field Info Blogs</span>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#0B0F14] border border-[#24303D] p-1 rounded-xl shrink-0">
          <button
            type="button"
            data-testid="osint-mode-ops"
            onClick={() => setOsintViewMode('ops')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              osintViewMode === 'ops'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            OSINT Operations
          </button>
          <button
            type="button"
            data-testid="osint-mode-courses"
            onClick={() => setOsintViewMode('courses')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              osintViewMode === 'courses'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
            Cert Courses &amp; Labs
          </button>
          <button
            type="button"
            data-testid="osint-mode-blogs"
            onClick={() => setOsintViewMode('blogs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              osintViewMode === 'blogs'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
            Field Info Blogs
          </button>
          <button
            type="button"
            data-testid="osint-mode-exam"
            onClick={() => setOsintViewMode('exam')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              osintViewMode === 'exam'
                ? 'bg-[#E65C2E] text-white'
                : 'text-[#9FB0C3] hover:text-white'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Mock Exam &amp; CIDR
          </button>
        </div>
      </div>

      {osintViewMode !== 'ops' ? (
        <OsintAcademyPanel
          initialSection={osintViewMode}
          selectedDistro={selectedDistro}
          onEarnTrainingXp={onEarnTrainingXp}
          onDispatchToStudio={onDispatchToStudio}
        />
      ) : (
        <>
      {/* Cross-OS Flash Drive & Host Environment Matrix */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#14B8A6] font-semibold">
                <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                Raspberry Pi 5 Flagship OS · Kali · Parrot · Linux · Windows · macOS
              </span>
              {env && (
                <span className="text-[#8A9DB2]">
                  · Detected Host: <strong className="text-[#F8FAFC]">{env.osPrettyName}</strong> ({env.arch})
                </span>
              )}
            </div>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC]">
              AI-Driven OSINT Runtime &amp; Cross-OS Host Tool Matrix
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-3xl leading-relaxed">
              Run passive public-record OSINT directly on your Raspberry Pi 5 OS field rig (microSD / USB 3.0 SSD / PCIe NVMe HAT+), or probe local Kali, Parrot, Linux, Windows, and macOS host tools with shell-matched defensive playbooks.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadEnv()}
            disabled={envLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] self-start lg:self-auto shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${envLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Re-Probe Host Tools
          </button>
        </div>

        {/* 5 OS Profile Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {OS_BOOT_PROFILES.map((profile) => {
            const isSelected = selectedDistro === profile.id;
            const isCurrentHost = env?.distroId === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => setSelectedDistro(profile.id)}
                className={`text-left rounded-xl p-3.5 border transition-colors ${
                  isSelected
                    ? 'bg-[#0F2422] border-[#14B8A6]'
                    : 'bg-[#0B0F14] border-[#222D3A] hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-display font-bold text-[#F8FAFC]">
                    {profile.name}
                  </span>
                  {isCurrentHost && (
                    <span className="text-[10px] font-mono text-[#14B8A6] font-semibold">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] font-mono text-[#E65C2E] mt-1 break-all leading-snug">
                  {profile.usbLauncher}
                </p>
                <p className="text-[11px] text-[#8A9DB2] mt-1">
                  Shell: {profile.shellLabel}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active OS Boot Details + Native CLI Probe */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
          <div className="lg:col-span-6 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#F8FAFC]">
                {activeOsProfile.name} — Host Runtime Strategy
              </p>
              <button
                type="button"
                onClick={() => void handleCopyBootCmd()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7]"
              >
                {copiedBootCmd ? (
                  <>
                    <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#9FB0C3]" aria-hidden="true" />
                    Copy Launch Cmd
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-[#9FB0C3] leading-relaxed">{activeOsProfile.bootStrategy}</p>
            <pre className="p-2.5 rounded bg-[#070A0E] border border-[#1E2B38] text-[11px] font-mono text-[#5EEAD4] overflow-x-auto">
              <code>{activeOsProfile.setupCommand}</code>
            </pre>
          </div>

          <div className="lg:col-span-6 bg-[#0B0F14] border border-[#222D3A] rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Detected Host CLI Tools ({installedToolsCount}/{envTools.length || 12})
              </p>
              <span className="text-[11px] font-mono text-[#8A9DB2]">
                Local AI: {env?.localLlamaOnline ? 'llama.cpp Online (:8080)' : 'Standby'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {envTools.length === 0 ? (
                <p className="col-span-full text-[11px] font-mono text-[#8A9DB2] py-1">
                  Running in 100% local standalone mode — native CLI tool probes activate when launched from a host OS terminal (Pi 5, Kali, Parrot, Windows, macOS, or Termux).
                </p>
              ) : (
                envTools.map((tool) => (
                  <div
                    key={tool.name}
                    title={tool.path ? `${tool.role} (${tool.path})` : `${tool.role} — not installed on this host`}
                    className={`px-2.5 py-1.5 rounded border text-[11px] font-mono flex items-center justify-between gap-1 ${
                      tool.installed
                        ? 'bg-[#0B2220] border-[#14B8A6]/45 text-[#CCFBF1]'
                        : 'bg-[#0D1218] border-[#1E293B] text-[#64748B]'
                    }`}
                  >
                    <span className="truncate">{tool.name}</span>
                    <span>{tool.installed ? 'ON' : '—'}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Main Split: Passive Target Intelligence Lookup + OS-Matched Playbook Synth */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Real Passive Target OSINT Lookup */}
        <div className="lg:col-span-7 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-display font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                Passive Public-Record OSINT Lookup
              </h2>
              <p className="text-xs text-[#9FB0C3] mt-0.5">
                Inspects public DNS/SPF/DMARC, RDAP registry records, public IP ownership, and IEEE MAC/OUI vendor fingerprints without probing target hosts.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLookup();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Public domain (example.com), IP (1.1.1.1), or MAC/OUI (90:03:B7)"
              aria-label="Passive OSINT lookup target"
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#090D12] border border-[#2B394A] text-sm font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white disabled:opacity-60 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              {lookupLoading ? 'Resolving...' : 'Run Passive OSINT'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-[#8A9DB2]">Quick Targets:</span>
            {TARGET_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => void runLookup(preset.value)}
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-[#0B0F14] border border-[#24303D] hover:border-[#14B8A6] text-[#CBD5E1]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {lookupError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#2A1215] border border-[#EF4444]/40 text-xs text-[#FCA5A5]"
            >
              {lookupError}
            </div>
          )}

          {lookupResult && (
            <div
              data-testid="osint-lookup-results"
              className="bg-[#090D12] border border-[#24303D] rounded-lg p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                <div>
                  <span className="text-[11px] font-mono uppercase text-[#14B8A6]">
                    {lookupResult.kind}
                  </span>
                  <h3 className="text-sm font-mono font-bold text-[#F8FAFC]">
                    {lookupResult.target}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={aiBriefLoading}
                  onClick={() => void handleAskAiBrief()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#14B8A6] hover:bg-[#0D9488] text-[#052E2B] disabled:opacity-60"
                >
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  {aiBriefLoading ? 'Briefing...' : 'Ask Gotchi AI to Brief'}
                </button>
              </div>

              {lookupResult.macInfo && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B]">
                    <p className="text-[11px] text-[#8A9DB2]">IEEE OUI / Vendor</p>
                    <p className="font-mono font-semibold text-[#F8FAFC] mt-0.5">
                      {lookupResult.macInfo.oui} — {lookupResult.macInfo.vendor}
                    </p>
                  </div>
                  <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B]">
                    <p className="text-[11px] text-[#8A9DB2]">Address Privacy Bit</p>
                    <p className="font-mono text-[#CBD5E1] mt-0.5">
                      {lookupResult.macInfo.locallyAdministered
                        ? 'Locally Administered (Randomized)'
                        : 'Global Hardware Assignment'}
                    </p>
                  </div>
                  <div className="sm:col-span-2 p-2.5 rounded bg-[#0E141C] border border-[#1E293B] text-[#CBD5E1]">
                    {lookupResult.macInfo.classificationNote}
                  </div>
                </div>
              )}

              {lookupResult.dns && (
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B]">
                      <p className="text-[11px] text-[#8A9DB2]">A / AAAA Records</p>
                      <p className="font-mono text-[#F8FAFC] mt-0.5 break-all">
                        {lookupResult.dns.aRecords.concat(lookupResult.dns.aaaaRecords).join(', ') || 'None'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B]">
                      <p className="text-[11px] text-[#8A9DB2]">Email Defense Posture</p>
                      <p className="font-mono text-[#CBD5E1] mt-0.5">
                        SPF: {lookupResult.dns.hasSpf ? 'Present' : 'Missing'} · DMARC:{' '}
                        {lookupResult.dns.hasDmarc ? 'Present' : 'Missing'}
                      </p>
                    </div>
                  </div>
                  {lookupResult.dns.nsRecords.length > 0 && (
                    <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B]">
                      <p className="text-[11px] text-[#8A9DB2]">Authoritative Nameservers</p>
                      <p className="font-mono text-[#CBD5E1] mt-0.5">
                        {lookupResult.dns.nsRecords.join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {lookupResult.ptrHosts && (
                <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B] text-xs">
                  <p className="text-[11px] text-[#8A9DB2]">Reverse DNS (PTR)</p>
                  <p className="font-mono text-[#F8FAFC] mt-0.5">
                    {lookupResult.ptrHosts.join(', ') || 'No PTR hostname published'}
                  </p>
                </div>
              )}

              {lookupResult.rdap && (
                <div className="p-2.5 rounded bg-[#0E141C] border border-[#1E293B] text-xs">
                  <p className="text-[11px] text-[#8A9DB2]">Public RDAP Registry</p>
                  <p className="font-mono text-[#CBD5E1] mt-0.5">
                    {Object.entries(lookupResult.rdap)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </p>
                </div>
              )}

              {aiBriefError && (
                <div className="p-2.5 rounded bg-[#2A1215] border border-[#EF4444]/40 text-xs text-[#FCA5A5]">
                  {aiBriefError}
                </div>
              )}

              {aiBrief && (
                <div className="p-3.5 rounded-lg bg-[#0B1C1B]/80 border border-[#14B8A6]/45 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#5EEAD4] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {aiBrief.title}
                    </span>
                    <span className="font-mono text-[11px] text-[#9FB0C3]">
                      {aiBrief.routeLabel} · {aiBrief.coinsCharged === 0 ? '0 Coins' : `${aiBrief.coinsCharged} Coins`}
                    </span>
                  </div>
                  <p className="text-[#CBD5E1] leading-relaxed">{aiBrief.explanation}</p>
                  {aiBrief.code && (
                    <pre className="p-2.5 rounded bg-[#070A0E] border border-[#1E293B] font-mono text-[11px] text-[#E2E8F0] whitespace-pre-wrap break-words">
                      <code>{aiBrief.code}</code>
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Cross-OS Passive Playbook Synthesizer */}
        <div className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-display font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
              OS-Matched OSINT Playbook ({activeOsProfile.shortLabel})
            </h2>
            <p className="text-xs text-[#9FB0C3]">
              Generates verified <strong className="text-[#EDF2F7]">{activePlaybook.shell}</strong> commands so you never paste Windows PowerShell into a Kali/Parrot <code className="font-mono text-[#5EEAD4]">~ $</code> terminal.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PLAYBOOK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPlaybookGoal(p.goal)}
                className="px-2.5 py-1 rounded text-[11px] font-medium bg-[#0B0F14] border border-[#24303D] hover:border-[#E65C2E] text-[#CBD5E1]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={playbookGoal}
            onChange={(e) => setPlaybookGoal(e.target.value)}
            aria-label="OSINT playbook goal"
            placeholder="Describe passive OSINT task..."
            className="w-full px-3 py-2 rounded-lg bg-[#090D12] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#E65C2E]"
          />

          <div className="bg-[#090C10] border border-[#222D3A] rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F8FAFC]">{activePlaybook.title}</span>
              <span className="text-[11px] font-mono text-[#14B8A6]">{activePlaybook.shell}</span>
            </div>

            <pre className="text-[11px] font-mono text-[#E2E8F0] whitespace-pre-wrap break-words leading-relaxed">
              <code>{activePlaybook.commands}</code>
            </pre>

            <ul className="space-y-1 text-[11px] text-[#9FB0C3] list-disc pl-4">
              {activePlaybook.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={() => void handleCopyPlaybook()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7]"
              >
                {copiedPlaybook ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                    Copied Playbook
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#9FB0C3]" aria-hidden="true" />
                    Copy Command
                  </>
                )}
              </button>

              {onDispatchToStudio && (
                <button
                  type="button"
                  onClick={() =>
                    onDispatchToStudio(
                      `TARGET=${activeOsProfile.shortLabel} (${activePlaybook.shell}): ${playbookGoal}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Open in Script Studio
                </button>
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex items-start gap-2.5 text-[11px] text-[#9FB0C3]">
            <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Strictly passive &amp; read-only guardrails active. Free Big AI quota:{' '}
              <strong className="text-[#F8FAFC]">
                {aiWallet ? `${aiWallet.totalSpendableCoins} Coins` : '500 Coins/mo'}
              </strong>{' '}
              (0 Coins when routed to local llama.cpp).
            </span>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
