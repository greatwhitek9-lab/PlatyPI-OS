import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Filter,
  FolderCheck,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  COMPANION_PROFILES,
  type CompanionId,
  type EvolutionStageNumber,
} from '../data/seedData';
import { getEvolutionStage } from '../utils/workbenchLogic';
import { downloadTextFile } from '../utils/browserDownload';
import {
  BOUNTY_VULN_PLAYBOOKS,
  BUG_BOUNTY_RESOURCES,
  BUG_BOUNTY_STORAGE_KEY,
  type BugBountyMode,
  type BugBountyRecord,
  type BugBountyResourceItem,
  type BugBountyStatus,
  calculateCvss31BaseScore,
  type Cvss31Metrics,
  DEFAULT_CVSS_METRICS,
  evaluateBountyScope,
  formatBountyMarkdownReport,
  HUNTING_PHASE_GUIDES,
  parseBountyWorkspaceState,
  runAutonomousBountyAnalysis,
} from '../utils/bugBountyEngine';
import {
  parseOllamaOverridesJson,
  PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY,
} from '../utils/hybridRouterLogic';
import { BugBountyLiveCheckPanel } from './BugBountyLiveCheckPanel';
import {
  buildBugBountyRecordFromLiveFinding,
  buildLiveHeaderEvidenceText,
  type LivePostureReport,
  validateLiveTargetUrl,
} from '../utils/bugBountyLiveCheck';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';

interface BugBountyLabProps {
  activeCompanion: CompanionId;
  onSelectCompanion: (id: CompanionId) => void;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  companionXp: Record<CompanionId, number>;
  onEarnGuardedXp: (
    companionId: CompanionId,
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
  onOpenLabTab?: (tab: 'guide' | 'defense' | 'assistant') => void;
}

type BountySectionView = 'workbench' | 'live' | 'vault' | 'resources';

const AUTONOMOUS_PROMPT_PRESETS: Array<{
  label: string;
  prompt: string;
  artifact: string;
  asset: string;
}> = [
  {
    label: 'Live HTTPS Headers & CORS Audit',
    prompt: 'Send a live passive GET request to inspect real HSTS, CSP, framing guards, cookie flags, and CORS headers.',
    artifact: '',
    asset: '',
  },
  {
    label: 'Live Endpoint & security.txt Check',
    prompt: 'Inspect RFC 9116 /.well-known/security.txt, HTTP redirect chain, and server header disclosure on an authorized public URL.',
    artifact: '',
    asset: '',
  },
  {
    label: 'Triage Pasted HTTP Headers (Local)',
    prompt: 'Analyze pasted HTTP response headers for unsafe CORS or missing security protections.',
    artifact: 'HTTP/1.1 200 OK\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true',
    asset: '',
  },
];

const SEVERITY_TEXT_COLOR: Record<string, string> = {
  Critical: 'text-[#FDA4AF]',
  High: 'text-[#FDBA74]',
  Medium: 'text-[#FDE047]',
  Low: 'text-[#5EEAD4]',
  Informational: 'text-[#94A3B8]',
};

const CVSS_OPTION_GROUPS: Array<{
  key: keyof Cvss31Metrics;
  label: string;
  options: Array<{ code: string; name: string }>;
}> = [
  {
    key: 'AV',
    label: 'Attack Vector',
    options: [
      { code: 'N', name: 'Network' },
      { code: 'A', name: 'Adjacent' },
      { code: 'L', name: 'Local' },
      { code: 'P', name: 'Physical' },
    ],
  },
  {
    key: 'AC',
    label: 'Complexity',
    options: [
      { code: 'L', name: 'Low' },
      { code: 'H', name: 'High' },
    ],
  },
  {
    key: 'PR',
    label: 'Privileges',
    options: [
      { code: 'N', name: 'None' },
      { code: 'L', name: 'Low' },
      { code: 'H', name: 'High' },
    ],
  },
  {
    key: 'UI',
    label: 'Interaction',
    options: [
      { code: 'N', name: 'None' },
      { code: 'R', name: 'Required' },
    ],
  },
  {
    key: 'S',
    label: 'Scope',
    options: [
      { code: 'U', name: 'Unchanged' },
      { code: 'C', name: 'Changed' },
    ],
  },
  {
    key: 'C',
    label: 'Confidentiality',
    options: [
      { code: 'N', name: 'None' },
      { code: 'L', name: 'Low' },
      { code: 'H', name: 'High' },
    ],
  },
  {
    key: 'I',
    label: 'Integrity',
    options: [
      { code: 'N', name: 'None' },
      { code: 'L', name: 'Low' },
      { code: 'H', name: 'High' },
    ],
  },
  {
    key: 'A',
    label: 'Availability',
    options: [
      { code: 'N', name: 'None' },
      { code: 'L', name: 'Low' },
      { code: 'H', name: 'High' },
    ],
  },
];

export const BugBountyLab: React.FC<BugBountyLabProps> = ({
  activeCompanion,
  onSelectCompanion,
  unlockedStages,
  companionXp,
  onEarnGuardedXp,
  onOpenLabTab,
}) => {
  const [workspace, setWorkspace] = useState(() => {
    try {
      return parseBountyWorkspaceState(window.localStorage.getItem(BUG_BOUNTY_STORAGE_KEY));
    } catch {
      return parseBountyWorkspaceState(null);
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(BUG_BOUNTY_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspace]);

  const [sectionView, setSectionView] = useState<BountySectionView>('workbench');
  const [imgFailed, setImgFailed] = useState(false);

  // Autonomous mode controls
  const [autoPrompt, setAutoPrompt] = useState(AUTONOMOUS_PROMPT_PRESETS[0].prompt);
  const [autoArtifact, setAutoArtifact] = useState(AUTONOMOUS_PROMPT_PRESETS[0].artifact);
  const [autoTargetAsset, setAutoTargetAsset] = useState(AUTONOMOUS_PROMPT_PRESETS[0].asset);
  const [autoPlatform, setAutoPlatform] = useState<BugBountyRecord['platform']>('HackerOne');
  const [autoPublishDirectly, setAutoPublishDirectly] = useState(true);
  const [authorizedScopeChecked, setAuthorizedScopeChecked] = useState(true);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoPipelineLog, setAutoPipelineLog] = useState<string[]>([]);
  const [autoStatusNote, setAutoStatusNote] = useState('');
  const [autoError, setAutoError] = useState('');

  // Guided mode controls
  const [selectedPlaybookId, setSelectedPlaybookId] = useState(BOUNTY_VULN_PLAYBOOKS[0].id);

  // Manual scope & report form
  const [scopeTestCandidate, setScopeTestCandidate] = useState('');
  const [cvssMetrics, setCvssMetrics] = useState<Cvss31Metrics>(DEFAULT_CVSS_METRICS);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAsset, setManualAsset] = useState('');
  const [manualPlatform, setManualPlatform] = useState<BugBountyRecord['platform']>('HackerOne');
  const [manualCwe, setManualCwe] = useState('CWE-639');
  const [manualOwasp, setManualOwasp] = useState('OWASP API1:2023 · Broken Object Level Authorization');
  const [manualSummary, setManualSummary] = useState('');
  const [manualSteps, setManualSteps] = useState('');
  const [manualImpact, setManualImpact] = useState('');
  const [manualRemediation, setManualRemediation] = useState('');
  const [manualRewardUsd, setManualRewardUsd] = useState(500);
  const [manualStatus, setManualStatus] = useState<BugBountyStatus>('Collected');
  const [manualNotice, setManualNotice] = useState('');
  const [manualError, setManualError] = useState('');

  // Vault filtering & copy states
  const [vaultFilter, setVaultFilter] = useState<'All' | BugBountyStatus>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Resource directory filtering
  const [resourceCategory, setResourceCategory] = useState<'All' | BugBountyResourceItem['category']>('All');
  const [resourceQuery, setResourceQuery] = useState('');

  const tassieProfile = useMemo(
    () => COMPANION_PROFILES.find((p) => p.id === 'tassiegotchi') ?? COMPANION_PROFILES[0],
    []
  );
  const tassieStage = getEvolutionStage(
    tassieProfile,
    companionXp.tassiegotchi ?? 0,
    unlockedStages.tassiegotchi ?? 1
  );
  const tassiePortrait =
    tassieStage.current.modelTier === 'base' ? tassieProfile.baseImage : tassieProfile.kaijuImage;

  const cvssResult = useMemo(() => calculateCvss31BaseScore(cvssMetrics), [cvssMetrics]);
  const scopeEvaluation = useMemo(
    () =>
      evaluateBountyScope(
        scopeTestCandidate,
        workspace.inScopeRulesText,
        workspace.outOfScopeRulesText
      ),
    [scopeTestCandidate, workspace.inScopeRulesText, workspace.outOfScopeRulesText]
  );

  const activePhase = useMemo(
    () =>
      HUNTING_PHASE_GUIDES.find((g) => g.phase === workspace.activeGuidePhase) ??
      HUNTING_PHASE_GUIDES[0],
    [workspace.activeGuidePhase]
  );

  const activePlaybook = useMemo(
    () =>
      BOUNTY_VULN_PLAYBOOKS.find((p) => p.id === selectedPlaybookId) ?? BOUNTY_VULN_PLAYBOOKS[0],
    [selectedPlaybookId]
  );

  const publishedCount = useMemo(
    () => workspace.bounties.filter((b) => b.status === 'Published').length,
    [workspace.bounties]
  );
  const totalRewardEstimate = useMemo(
    () => workspace.bounties.reduce((acc, b) => acc + (Number(b.estimatedRewardUsd) || 0), 0),
    [workspace.bounties]
  );
  const totalGuideCheckItems = useMemo(
    () => HUNTING_PHASE_GUIDES.reduce((acc, g) => acc + g.checklist.length, 0),
    []
  );

  const filteredVaultBounties = useMemo(() => {
    if (vaultFilter === 'All') return workspace.bounties;
    return workspace.bounties.filter((b) => b.status === vaultFilter);
  }, [workspace.bounties, vaultFilter]);

  const filteredResources = useMemo(() => {
    const q = resourceQuery.trim().toLowerCase();
    return BUG_BOUNTY_RESOURCES.filter((res) => {
      if (resourceCategory !== 'All' && res.category !== resourceCategory) return false;
      if (!q) return true;
      return (
        res.title.toLowerCase().includes(q) ||
        res.summary.toLowerCase().includes(q) ||
        res.recommendedFor.toLowerCase().includes(q)
      );
    });
  }, [resourceCategory, resourceQuery]);

  const setMode = (mode: BugBountyMode) => {
    setWorkspace((prev) => ({ ...prev, preferredMode: mode }));
    setSectionView('workbench');
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleRunAutonomousHunt = async (e: React.FormEvent) => {
    e.preventDefault();
    setAutoError('');
    setAutoStatusNote('');

    if (!authorizedScopeChecked) {
      setAutoError(
        'Confirm explicit authorization / owned study-lab scope before running automated triage.'
      );
      return;
    }
    if (!autoPrompt.trim()) {
      setAutoError('Describe what authorized endpoint, header policy, or artifact Tassiegotchi should triage.');
      return;
    }

    setAutoRunning(true);
    try {
      // If a public URL was supplied, run a real live passive HTTP check instead of scripted templates
      const urlCheck = validateLiveTargetUrl(autoTargetAsset);
      if (urlCheck.valid) {
        const runId = startGotchiRun({
          title: 'Automated Bug Bounty Posture Check',
          mode: 'multi-tool',
          gotchiName: 'Tassiegotchi',
          toolName: 'HTTP Posture Auditor',
          tools: ['DNS Resolver', 'HTTP Header Check', 'security.txt Check'],
          command: `POST /api/bug-bounty/live-check (${urlCheck.normalizedUrl})`,
          plainEnglishStep: formatPlainEnglishStep(
            'Tassiegotchi',
            'HTTP Posture Auditor',
            'fetching live headers, DNS, and security.txt',
            urlCheck.normalizedUrl
          ),
          input: {
            url: urlCheck.normalizedUrl,
            authorizedConfirmed: true,
            checkSecurityTxt: true,
            prompt: autoPrompt.trim(),
          },
          progressTotal: 3,
          autoOpen: true,
        });

        const liveRes = await fetch('/api/bug-bounty/live-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: urlCheck.normalizedUrl,
            authorizedConfirmed: true,
            checkSecurityTxt: true,
          }),
        });
        const liveJson = (await liveRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          report?: LivePostureReport;
        } | null;

        if (!liveRes.ok || !liveJson?.ok || !liveJson.report) {
          const errMsg = liveJson?.error || `Live target check failed (HTTP ${liveRes.status}).`;
          setAutoError(errMsg);
          setAutoPipelineLog([
            `1. Live target check attempted on ${urlCheck.normalizedUrl}`,
            `2. Request failed: ${errMsg}`,
            '3. Zero fabricated findings were logged.',
          ]);
          finishGotchiRun(runId, {
            status: 'error',
            summary: `Tassiegotchi could not complete the live check on ${urlCheck.normalizedUrl}: ${errMsg}`,
            output: liveJson ?? { status: liveRes.status },
          });
          return;
        }

        const report = liveJson.report;
        logGotchiEvent(runId, {
          kind: 'step',
          toolName: 'DNS Resolver & security.txt',
          summary: `Resolved ${report.snapshot.resolvedIps.join(', ') || 'n/a'} · HTTP ${report.snapshot.statusCode} (${report.snapshot.latencyMs}ms) · security.txt ${report.snapshot.securityTxt.found ? 'found' : 'missing'}.`,
          progressDone: 2,
        });
        setAutoArtifact(buildLiveHeaderEvidenceText(report.snapshot));
        const liveRecords = report.findings.map((finding) =>
          buildBugBountyRecordFromLiveFinding(report, finding, {
            programName: workspace.scopeProgramName || report.snapshot.hostname,
            platform: autoPlatform,
            publishImmediately: autoPublishDirectly,
          })
        );

        if (liveRecords.length > 0) {
          setWorkspace((prev) => ({
            ...prev,
            bounties: [...liveRecords, ...prev.bounties],
          }));
        }

        finishGotchiRun(runId, {
          status: 'completed',
          summary: `Tassiegotchi graded ${report.snapshot.hostname} as ${report.grade} (${report.score}/100) with ${report.findings.length} observed gap(s).`,
          output: {
            hostname: report.snapshot.hostname,
            httpStatus: report.snapshot.statusCode,
            latencyMs: report.snapshot.latencyMs,
            grade: report.grade,
            score: report.score,
            findingsCount: report.findings.length,
            passedCount: report.passedChecks.length,
          },
        });

        setAutoPipelineLog([
          `1. Live GET -> ${report.snapshot.finalUrl} (HTTP ${report.snapshot.statusCode} ${report.snapshot.statusText}, ${report.snapshot.latencyMs}ms)`,
          `2. Resolved IP(s) -> ${report.snapshot.resolvedIps.join(', ') || 'n/a'}`,
          `3. security.txt -> ${report.snapshot.securityTxt.found ? 'Found' : `Not found (HTTP ${report.snapshot.securityTxt.statusCode ?? 'unreachable'})`}`,
          `4. Posture Grade -> ${report.grade} (${report.score}/100) · ${report.findings.length} observed gap(s), ${report.passedChecks.length} passed check(s)`,
          liveRecords.length > 0
            ? `5. Logged ${liveRecords.length} live finding(s) into Bounty Vault`
            : '5. Clean response — zero findings fabricated or logged',
        ]);
        setAutoStatusNote(
          liveRecords.length > 0
            ? `Live check completed on ${report.snapshot.hostname}: Grade ${report.grade} (${report.score}/100). Logged ${liveRecords.length} real observed gap(s).`
            : `Live check completed on ${report.snapshot.hostname}: Grade ${report.grade} (${report.score}/100). All checked headers passed — no findings created.`
        );
        onEarnGuardedXp(
          'tassiegotchi',
          `bounty-live-${report.snapshot.hostname}`,
          25,
          'cooldown',
          `Live target check (${report.snapshot.hostname})`,
          20_000
        );
        return;
      }

      // Non-public target / pasted headers only: run local triage explicitly labeled as pasted-evidence analysis
      if (!autoArtifact.trim()) {
        setAutoError(
          autoTargetAsset.trim() && !urlCheck.valid
            ? `${urlCheck.reason} Alternatively, paste real HTTP response headers below to analyze them locally.`
            : 'Enter a public http:// or https:// URL for a live scan, or paste actual response headers below to analyze locally (no scripted findings generated).'
        );
        return;
      }

      const analysis = runAutonomousBountyAnalysis({
        prompt: autoPrompt,
        artifactText: autoArtifact,
        programName: workspace.scopeProgramName,
        targetAsset: autoTargetAsset,
        platform: autoPlatform,
        autoPublish: autoPublishDirectly,
      });

      // Optionally enrich the remediation summary with the active backend AI if reachable
      let finalRecord = analysis.record;
      const controller = new AbortController();
      const abortTimer = window.setTimeout(() => controller.abort(), 3500);
      try {
        let storedOllamaOverrides = {};
        try {
          storedOllamaOverrides = parseOllamaOverridesJson(
            window.localStorage.getItem(PLATYPI_OLLAMA_OVERRIDES_STORAGE_KEY)
          );
        } catch {
          // Ignore storage access errors
        }
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            companion: 'tassiegotchi',
            targetLanguage: 'Auto',
            routingMode: 'auto',
            ollamaModelOverrides: storedOllamaOverrides,
            prompt: `Authorized bug bounty triage review for ${analysis.record.cweId} on ${analysis.record.targetAsset}. Summarize root cause verification & defensive fix in 2 sentences (no offensive payloads). Context: ${autoPrompt}`,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            explanation?: string;
            routeInfo?: { destination?: string };
          };
          if (
            data?.explanation &&
            data.routeInfo?.destination &&
            data.routeInfo.destination !== 'offline-fallback'
          ) {
            finalRecord = {
              ...finalRecord,
              remediationAdvice: `${finalRecord.remediationAdvice}\n\nTassiegotchi AI Review: ${data.explanation}`,
            };
          }
        }
      } catch {
        // Offline or local mode seamlessly uses deterministic triage output
      } finally {
        window.clearTimeout(abortTimer);
      }

      setWorkspace((prev) => ({
        ...prev,
        bounties: [finalRecord, ...prev.bounties],
      }));
      setAutoPipelineLog([
        '0. Mode -> Local pasted-evidence analysis (not a live network scan)',
        ...analysis.pipelineSteps,
      ]);
      setAutoStatusNote(analysis.tassieSummary);

      onEarnGuardedXp(
        'tassiegotchi',
        `bounty-auto-${finalRecord.cweId}`,
        25,
        'cooldown',
        `Authorized evidence triage (${finalRecord.cweId})`,
        20_000
      );
    } finally {
      setAutoRunning(false);
    }
  };

  const handleToggleGuideStep = (stepKey: string) => {
    setWorkspace((prev) => {
      const exists = prev.completedGuideSteps.includes(stepKey);
      const nextSteps = exists
        ? prev.completedGuideSteps.filter((s) => s !== stepKey)
        : [...prev.completedGuideSteps, stepKey];
      return { ...prev, completedGuideSteps: nextSteps };
    });
    onEarnGuardedXp(
      'tassiegotchi',
      `bounty-guide-${stepKey}`,
      12,
      'one-time',
      'Completed guided bug bounty checklist step'
    );
  };

  const handlePrefillFromPlaybook = () => {
    setManualTitle(activePlaybook.title);
    setManualCwe(activePlaybook.cweId);
    setManualOwasp(activePlaybook.owaspCategory);
    setCvssMetrics(activePlaybook.defaultCvss);
    setManualSummary(
      `Verified ${activePlaybook.title} inside authorized program "${workspace.scopeProgramName}". ${activePlaybook.tassieGuidance}`
    );
    setManualSteps(
      activePlaybook.verificationSignals.map((s, idx) => `${idx + 1}. ${s}`).join('\n')
    );
    setManualImpact(
      `${activePlaybook.owaspCategory} (${activePlaybook.cweId}) verified using isolated authorized test accounts.`
    );
    setManualRemediation(activePlaybook.remediationSnippet);
    setManualStatus('Collected');
    setWorkspace((prev) => ({ ...prev, preferredMode: 'manual' }));
    setSectionView('workbench');
    setManualNotice(
      `Pre-filled report template from "${activePlaybook.title}". Review fields and save or publish below.`
    );
  };

  const handleSaveManualBounty = (e: React.FormEvent, publishOverride?: BugBountyStatus) => {
    e.preventDefault();
    setManualError('');
    setManualNotice('');

    if (!manualTitle.trim()) {
      setManualError('Enter a clear finding title before saving or publishing.');
      return;
    }
    if (!manualAsset.trim()) {
      setManualError('Specify the in-scope target asset or endpoint.');
      return;
    }

    const nextStatus = publishOverride ?? manualStatus;
    const now = new Date().toISOString();
    const record: BugBountyRecord = {
      id: `bounty-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: manualTitle.trim(),
      programName: workspace.scopeProgramName.trim() || 'Authorized Program',
      platform: manualPlatform,
      targetAsset: manualAsset.trim(),
      cweId: manualCwe.trim() || 'CWE-200',
      owaspCategory: manualOwasp.trim() || 'OWASP Security Verification',
      cvssVector: cvssResult.vectorString,
      cvssScore: cvssResult.score,
      severity: cvssResult.severity,
      status: nextStatus,
      modeCreated: workspace.preferredMode === 'guided' ? 'guided' : 'manual',
      summary:
        manualSummary.trim() ||
        `Documented ${manualTitle.trim()} within authorized program scope.`,
      reproductionSteps: manualSteps
        .split('\n')
        .map((l) => l.trim().replace(/^\d+\.\s*/, ''))
        .filter(Boolean),
      impactSummary:
        manualImpact.trim() ||
        `Assessed at CVSS ${cvssResult.score.toFixed(1)} (${cvssResult.severity}).`,
      remediationAdvice:
        manualRemediation.trim() ||
        'Apply server-side authorization checks and defense-in-depth configuration fixes.',
      estimatedRewardUsd: Math.max(0, Number(manualRewardUsd) || 0),
      createdAt: now,
      updatedAt: now,
      publishedAt: nextStatus === 'Published' ? now : undefined,
    };

    setWorkspace((prev) => ({
      ...prev,
      bounties: [record, ...prev.bounties],
    }));

    setManualTitle('');
    setManualSummary('');
    setManualSteps('');
    setManualImpact('');
    setManualRemediation('');
    setManualNotice(
      nextStatus === 'Published'
        ? `Published "${record.title}" to your Collected Bounties Vault.`
        : `Saved "${record.title}" (${nextStatus}) to your Bounty Vault.`
    );

    onEarnGuardedXp(
      'tassiegotchi',
      `bounty-manual-${record.id}`,
      25,
      'cooldown',
      `Collected bug bounty finding: ${record.title}`,
      15_000
    );
  };

  const handleUpdateBountyStatus = (id: string, nextStatus: BugBountyStatus) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      bounties: prev.bounties.map((b) =>
        b.id === id
          ? {
              ...b,
              status: nextStatus,
              updatedAt: now,
              publishedAt: nextStatus === 'Published' ? b.publishedAt ?? now : b.publishedAt,
            }
          : b
      ),
    }));
  };

  const handleDeleteBounty = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      bounties: prev.bounties.filter((b) => b.id !== id),
    }));
  };

  return (
    <div className="space-y-6" data-testid="bug-bounty-lab">
      {/* Top Specialist Header + KPI Summary */}
      <section className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#2A3746] bg-[#0B0F14] shrink-0 flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src={tassiePortrait}
                  alt="Tassiegotchi Bug Bounty Specialist"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ShieldCheck className="w-8 h-8 text-[#F59E0B]" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-mono text-[#FBBF24] tracking-wide">
                Tassiegotchi · Stage {tassieStage.current.stage}: {tassieStage.current.title} · Authorized Scope Only
              </div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F8FAFC] text-balance">
                Bug Bounty Hunter &amp; Responsible Disclosure Hub
              </h2>
              <p className="text-xs sm:text-sm text-[#94A3B8] max-w-2xl leading-relaxed">
                Let Tassiegotchi run prompt-driven autonomous triage and report publishing, step back as an interactive 6-phase guide, or stay out of your way in manual workbench mode.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeCompanion !== 'tassiegotchi' && (
              <button
                type="button"
                onClick={() => onSelectCompanion('tassiegotchi')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap shrink-0"
              >
                Activate Tassiegotchi Lead
              </button>
            )}
            <button
              type="button"
              onClick={() => setSectionView('resources')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#17202B] hover:bg-[#1E2A38] border border-[#2C3A4C] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Resource Directory
            </button>
          </div>
        </div>

        {/* Clean Tabular KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#222D3A] border border-[#222D3A] rounded-lg overflow-hidden">
          <div className="p-3.5 bg-[#0B0F14] min-w-0">
            <div className="text-[11px] text-[#8A9DB2]">Collected Bounties</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#F8FAFC] mt-0.5">
              {workspace.bounties.length}
            </div>
          </div>
          <div className="p-3.5 bg-[#0B0F14] min-w-0">
            <div className="text-[11px] text-[#8A9DB2]">Published Reports</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#5EEAD4] mt-0.5">
              {publishedCount}
            </div>
          </div>
          <div className="p-3.5 bg-[#0B0F14] min-w-0">
            <div className="text-[11px] text-[#8A9DB2]">Est. Bounty Value</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#FBBF24] mt-0.5">
              ${totalRewardEstimate.toLocaleString()}
            </div>
          </div>
          <div className="p-3.5 bg-[#0B0F14] min-w-0">
            <div className="text-[11px] text-[#8A9DB2]">Guide Progress</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#CBD5E1] mt-0.5">
              {workspace.completedGuideSteps.length} / {totalGuideCheckItems}
            </div>
          </div>
        </div>

        {/* Primary Section Tabs + Gotchi Autonomy Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-[#222D3A]">
          <div
            role="tablist"
            aria-label="Bug Bounty Hub Sections"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'workbench'}
              onClick={() => setSectionView('workbench')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionView === 'workbench'
                  ? 'bg-[#17202B] text-[#F8FAFC] border border-[#334155]'
                  : 'text-[#8A9DB2] hover:text-[#E2E8F0]'
              }`}
            >
              Hunting Workbench
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'live'}
              onClick={() => setSectionView('live')}
              data-testid="bounty-live-tab"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionView === 'live'
                  ? 'bg-[#0F766E] text-white border border-[#14B8A6]'
                  : 'text-[#5EEAD4] hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              Live Target Check
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'vault'}
              onClick={() => setSectionView('vault')}
              data-testid="bounty-vault-tab"
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionView === 'vault'
                  ? 'bg-[#17202B] text-[#F8FAFC] border border-[#334155]'
                  : 'text-[#8A9DB2] hover:text-[#E2E8F0]'
              }`}
            >
              Collected &amp; Published ({workspace.bounties.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'resources'}
              onClick={() => setSectionView('resources')}
              data-testid="bounty-resources-tab"
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionView === 'resources'
                  ? 'bg-[#17202B] text-[#F8FAFC] border border-[#334155]'
                  : 'text-[#8A9DB2] hover:text-[#E2E8F0]'
              }`}
            >
              Bug Bounty Resources
            </button>
          </div>

          <div
            aria-label="Tassiegotchi Autonomy Mode"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg"
          >
            <button
              type="button"
              data-testid="bounty-mode-auto"
              onClick={() => setMode('auto')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspace.preferredMode === 'auto'
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              Autonomous
            </button>
            <button
              type="button"
              data-testid="bounty-mode-guided"
              onClick={() => setMode('guided')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspace.preferredMode === 'guided'
                  ? 'bg-[#0F766E] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              Guided Co-Pilot
            </button>
            <button
              type="button"
              data-testid="bounty-mode-manual"
              onClick={() => setMode('manual')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                workspace.preferredMode === 'manual'
                  ? 'bg-[#1E293B] text-[#F8FAFC] border border-[#334155]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
              Manual
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 1: HUNTING WORKBENCH (Auto | Guided | Manual) */}
      {sectionView === 'workbench' && (
        <div className="space-y-6">
          {/* AUTONOMOUS MODE */}
          {workspace.preferredMode === 'auto' && (
            <section className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
              <form
                onSubmit={handleRunAutonomousHunt}
                className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0"
              >
                <div className="space-y-1">
                  <div className="text-xs font-mono text-[#FDBA74]">
                    Autonomous Prompt-to-Publish Pipeline · Safe Triage Mode
                  </div>
                  <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
                    Prompt Tassiegotchi to Triage &amp; Publish
                  </h3>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    Describe the authorized target policy, route, or security concern and paste optional HTTP headers or config excerpts. Tassiegotchi classifies the CWE, calculates CVSS v3.1, writes remediation guidance, and publishes the report into your Vault.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {AUTONOMOUS_PROMPT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setAutoPrompt(preset.prompt);
                        setAutoArtifact(preset.artifact);
                        setAutoTargetAsset(preset.asset);
                      }}
                      className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#CBD5E1] transition-colors whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auto-program-name" className="block text-xs text-[#94A3B8] mb-1">
                      Authorized Program Name
                    </label>
                    <input
                      id="auto-program-name"
                      type="text"
                      value={workspace.scopeProgramName}
                      onChange={(e) =>
                        setWorkspace((prev) => ({ ...prev, scopeProgramName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auto-platform" className="block text-xs text-[#94A3B8] mb-1">
                      Target Platform
                    </label>
                    <select
                      id="auto-platform"
                      value={autoPlatform}
                      onChange={(e) =>
                        setAutoPlatform(e.target.value as BugBountyRecord['platform'])
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    >
                      <option value="HackerOne">HackerOne</option>
                      <option value="Bugcrowd">Bugcrowd</option>
                      <option value="Intigriti">Intigriti</option>
                      <option value="YesWeHack">YesWeHack</option>
                      <option value="Immunefi">Immunefi</option>
                      <option value="Private VDP / Lab">Private VDP / Lab</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="auto-target-asset" className="block text-xs text-[#94A3B8] mb-1">
                    Live Public Target URL (runs real HTTP GET via backend)
                  </label>
                  <input
                    id="auto-target-asset"
                    type="text"
                    value={autoTargetAsset}
                    onChange={(e) => setAutoTargetAsset(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label htmlFor="auto-prompt-input" className="block text-xs text-[#94A3B8] mb-1">
                    Hunting &amp; Triage Prompt
                  </label>
                  <textarea
                    id="auto-prompt-input"
                    rows={3}
                    value={autoPrompt}
                    onChange={(e) => setAutoPrompt(e.target.value)}
                    placeholder="Example: Run a live passive header & CORS audit against our public endpoint..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC] leading-relaxed"
                  />
                </div>

                <div>
                  <label htmlFor="auto-artifact-input" className="block text-xs text-[#94A3B8] mb-1">
                    Optional Pasted HTTP Headers (populated automatically from live scans, or paste manually)
                  </label>
                  <textarea
                    id="auto-artifact-input"
                    rows={3}
                    value={autoArtifact}
                    onChange={(e) => setAutoArtifact(e.target.value)}
                    placeholder="Leave blank when running a live target URL scan above..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#CBD5E1]"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={authorizedScopeChecked}
                      onChange={(e) => setAuthorizedScopeChecked(e.target.checked)}
                      className="mt-0.5 accent-[#14B8A6]"
                    />
                    <span>
                      I confirm this target belongs to an authorized Bug Bounty / VDP program or my own local study lab.
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPublishDirectly}
                      onChange={(e) => setAutoPublishDirectly(e.target.checked)}
                      className="mt-0.5 accent-[#E65C2E]"
                    />
                    <span>
                      Auto-publish finalized report straight into Collected &amp; Published Vault
                    </span>
                  </label>
                </div>

                {autoError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-[#2A1215] border border-[#7F1D1D] text-xs text-[#FCA5A5]"
                  >
                    {autoError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={autoRunning}
                    data-testid="run-auto-bounty-btn"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-60 text-white transition-colors whitespace-nowrap"
                  >
                    {autoRunning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{autoPublishDirectly ? 'Run & Publish Bounty Report' : 'Run & Collect Draft'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSectionView('vault')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#CBD5E1] transition-colors whitespace-nowrap"
                  >
                    <FolderCheck className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    Open Bounty Vault ({workspace.bounties.length})
                  </button>
                </div>
              </form>

              {/* Autonomous Pipeline Output Column */}
              <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-[#5EEAD4]">Tassiegotchi Pipeline Feed</div>
                  <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                    Automated Triage &amp; Disclosure Trace
                  </h3>
                </div>

                {autoStatusNote ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-lg bg-[#0D1E1D] border border-[#14B8A6]/40 text-xs text-[#99F6E4] leading-relaxed">
                      {autoStatusNote}
                    </div>
                    <ol className="space-y-2">
                      {autoPipelineLog.map((step, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs font-mono text-[#CBD5E1] p-2.5 rounded-lg bg-[#0B0F14] border border-[#1F2937]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSectionView('vault')}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0F766E] hover:bg-[#0D625C] text-white transition-colors"
                      >
                        Inspect Published Report
                      </button>
                      {workspace.bounties[0] && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              'latest-auto',
                              formatBountyMarkdownReport(workspace.bounties[0])
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] border border-[#2A3746] text-[#CBD5E1]"
                        >
                          {copiedId === 'latest-auto' ? (
                            <Check className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          Copy Latest Markdown
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-[#0B0F14] border border-[#1F2937] text-xs text-[#94A3B8] space-y-2 leading-relaxed">
                    <p>
                      Ready to triage your prompt. Tassiegotchi validates scope rules, maps OWASP/CWE classifications, computes exact FIRST CVSS v3.1 scores, and publishes a clean vendor-ready disclosure report without generating unsafe attack payloads.
                    </p>
                    <p className="text-[#CBD5E1]">
                      Switch to <strong className="text-white">Guided Co-Pilot</strong> anytime if you prefer to hunt manually with Tassiegotchi coaching you step-by-step.
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* GUIDED CO-PILOT MODE */}
          {workspace.preferredMode === 'guided' && (
            <section className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
              {/* Interactive 6-Phase Hunting Checklist */}
              <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-5 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[#5EEAD4]">
                      Guided Co-Pilot Mode · Phase {activePhase.phase} of 6
                    </div>
                    <h3 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
                      {activePhase.phase}. {activePhase.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {HUNTING_PHASE_GUIDES.map((g) => (
                      <button
                        key={g.phase}
                        type="button"
                        onClick={() =>
                          setWorkspace((prev) => ({ ...prev, activeGuidePhase: g.phase }))
                        }
                        aria-label={`Select Phase ${g.phase}: ${g.title}`}
                        className={`w-8 h-8 rounded-md text-xs font-mono font-semibold transition-colors ${
                          workspace.activeGuidePhase === g.phase
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#0B0F14] border border-[#2A3746] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {g.phase}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                  {activePhase.summary}
                </p>

                <div className="space-y-2.5">
                  {activePhase.checklist.map((item, idx) => {
                    const stepKey = `p${activePhase.phase}-${idx}`;
                    const checked = workspace.completedGuideSteps.includes(stepKey);
                    return (
                      <label
                        key={stepKey}
                        className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#0D1E1D] border-[#14B8A6]/45 text-[#E2E8F0]'
                            : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleGuideStep(stepKey)}
                          className="mt-0.5 accent-[#14B8A6]"
                        />
                        <span className="text-xs leading-relaxed">{item}</span>
                      </label>
                    );
                  })}
                </div>

                {/* OWASP Bug Bounty Playbook Selector */}
                <div className="pt-3 border-t border-[#222D3A] space-y-3">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Select Vulnerability Class for Tassiegotchi Manual Guidance
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BOUNTY_VULN_PLAYBOOKS.map((pb) => (
                      <button
                        key={pb.id}
                        type="button"
                        onClick={() => setSelectedPlaybookId(pb.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          selectedPlaybookId === pb.id
                            ? 'bg-[#17202B] text-[#5EEAD4] border border-[#14B8A6]/50'
                            : 'bg-[#0B0F14] text-[#94A3B8] border border-[#222D3A] hover:text-white'
                        }`}
                      >
                        {pb.cweId} · {pb.title.split('(')[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tassiegotchi Live Co-Pilot Advisor Rail */}
              <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-[#FBBF24]">
                    Tassiegotchi Co-Pilot Advice
                  </div>
                  <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                    {activePlaybook.title}
                  </h3>
                  <div className="text-[11px] font-mono text-[#94A3B8]">
                    {activePlaybook.cweId} · {activePlaybook.owaspCategory} · Typical{' '}
                    <span className={SEVERITY_TEXT_COLOR[activePlaybook.typicalSeverity]}>
                      {activePlaybook.typicalSeverity}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#2A3746] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#5EEAD4]">
                    Phase {activePhase.phase} Coaching Tip
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {activePhase.tassieCoachTip}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0B0F14] border border-[#2A3746] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#FBBF24]">
                    Manual Verification Guidance
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {activePlaybook.tassieGuidance}
                  </p>
                  <ul className="space-y-1 pt-1 text-xs text-[#94A3B8]">
                    {activePlaybook.verificationSignals.map((sig, i) => (
                      <li key={i}>· {sig}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-lg bg-[#241610] border border-[#7C2D12] text-xs text-[#FDBA74] leading-relaxed">
                  <strong>Duplicate / Policy Trap:</strong> {activePhase.duplicateTrapWarning}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="prefill-from-guide-btn"
                    onClick={handlePrefillFromPlaybook}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0F766E] hover:bg-[#0D625C] text-white transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    Pre-fill Manual Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-[#0B0F14] border border-[#2A3746] text-[#CBD5E1] hover:text-white transition-colors"
                  >
                    Switch to Pure Manual
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* MANUAL WORKBENCH MODE */}
          {workspace.preferredMode === 'manual' && (
            <section className="grid grid-cols-1 xl:grid-cols-[0.95fr_1.05fr] gap-6 items-start">
              {/* Left Column: Scope Validator + CVSS v3.1 Calculator */}
              <div className="space-y-6 min-w-0">
                <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-[#5EEAD4]">
                      Manual Scope Guard · Wildcard Matcher
                    </div>
                    <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                      Program Scope Validator
                    </h3>
                  </div>

                  <div>
                    <label htmlFor="manual-scope-program" className="block text-xs text-[#94A3B8] mb-1">
                      Program Name
                    </label>
                    <input
                      id="manual-scope-program"
                      type="text"
                      value={workspace.scopeProgramName}
                      onChange={(e) =>
                        setWorkspace((prev) => ({ ...prev, scopeProgramName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="in-scope-rules" className="block text-xs text-[#94A3B8] mb-1">
                        In-Scope Rules (one per line)
                      </label>
                      <textarea
                        id="in-scope-rules"
                        rows={3}
                        value={workspace.inScopeRulesText}
                        onChange={(e) =>
                          setWorkspace((prev) => ({ ...prev, inScopeRulesText: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#5EEAD4]"
                      />
                    </div>
                    <div>
                      <label htmlFor="out-scope-rules" className="block text-xs text-[#94A3B8] mb-1">
                        Out-of-Scope Exclusions
                      </label>
                      <textarea
                        id="out-scope-rules"
                        rows={3}
                        value={workspace.outOfScopeRulesText}
                        onChange={(e) =>
                          setWorkspace((prev) => ({ ...prev, outOfScopeRulesText: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#FCA5A5]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="scope-test-url" className="block text-xs text-[#94A3B8] mb-1">
                      Test Target URL / Hostname
                    </label>
                    <input
                      id="scope-test-url"
                      type="text"
                      value={scopeTestCandidate}
                      onChange={(e) => setScopeTestCandidate(e.target.value)}
                      placeholder="https://api.example.com/v1/users"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>

                  <div
                    data-testid="scope-verdict-banner"
                    className={`p-3 rounded-lg border text-xs leading-relaxed ${
                      scopeEvaluation.verdict === 'in-scope'
                        ? 'bg-[#0D1E1D] border-[#14B8A6]/45 text-[#99F6E4]'
                        : scopeEvaluation.verdict === 'out-of-scope'
                          ? 'bg-[#2A1215] border-[#7F1D1D] text-[#FCA5A5]'
                          : 'bg-[#0B0F14] border-[#2A3746] text-[#CBD5E1]'
                    }`}
                  >
                    <div className="font-semibold">
                      {scopeEvaluation.verdict === 'in-scope'
                        ? 'IN SCOPE'
                        : scopeEvaluation.verdict === 'out-of-scope'
                          ? 'OUT OF SCOPE (BLOCKED)'
                          : 'UNMATCHED ASSET'}
                      {scopeEvaluation.matchedRule ? ` · Rule: ${scopeEvaluation.matchedRule}` : ''}
                    </div>
                    <div className="mt-0.5">{scopeEvaluation.reason}</div>
                  </div>
                </div>

                {/* FIRST CVSS v3.1 Base Calculator */}
                <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#FBBF24]">FIRST Specification</div>
                      <h3 className="text-base font-display font-bold text-[#F8FAFC]">
                        CVSS v3.1 Base Score Calculator
                      </h3>
                    </div>
                    <div className="sm:text-right min-w-0">
                      <div
                        data-testid="cvss-live-score"
                        className={`text-xl font-mono font-bold tabular-nums ${
                          SEVERITY_TEXT_COLOR[cvssResult.severity]
                        }`}
                      >
                        {cvssResult.score.toFixed(1)} · {cvssResult.severity}
                      </div>
                      <div className="text-[11px] font-mono text-[#8A9DB2] break-all">
                        {cvssResult.vectorString}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {CVSS_OPTION_GROUPS.map((group) => (
                      <div key={group.key} className="space-y-1">
                        <div className="text-[11px] text-[#8A9DB2]">{group.label}</div>
                        <div className="flex flex-wrap gap-1">
                          {group.options.map((opt) => {
                            const active = cvssMetrics[group.key] === opt.code;
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() =>
                                  setCvssMetrics((prev) => ({ ...prev, [group.key]: opt.code }))
                                }
                                className={`px-2.5 py-1.5 rounded text-[11px] font-medium transition-colors ${
                                  active
                                    ? 'bg-[#0F766E] text-white'
                                    : 'bg-[#0B0F14] border border-[#222D3A] text-[#94A3B8] hover:text-white'
                                }`}
                              >
                                {opt.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Manual Collect & Publish Form */}
              <form
                onSubmit={(e) => handleSaveManualBounty(e)}
                className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0"
              >
                <div className="space-y-1">
                  <div className="text-xs font-mono text-[#94A3B8]">
                    Manual Workbench · Zero Automation Interference
                  </div>
                  <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
                    Log &amp; Publish Manual Bounty Report
                  </h3>
                </div>

                <div>
                  <label htmlFor="manual-bounty-title" className="block text-xs text-[#94A3B8] mb-1">
                    Vulnerability Title
                  </label>
                  <input
                    id="manual-bounty-title"
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="e.g., Missing tenant ownership check on /api/v1/reports/{id}"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="manual-bounty-asset" className="block text-xs text-[#94A3B8] mb-1">
                      In-Scope Asset / Route
                    </label>
                    <input
                      id="manual-bounty-asset"
                      type="text"
                      value={manualAsset}
                      onChange={(e) => setManualAsset(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="manual-bounty-platform" className="block text-xs text-[#94A3B8] mb-1">
                      Platform
                    </label>
                    <select
                      id="manual-bounty-platform"
                      value={manualPlatform}
                      onChange={(e) =>
                        setManualPlatform(e.target.value as BugBountyRecord['platform'])
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    >
                      <option value="HackerOne">HackerOne</option>
                      <option value="Bugcrowd">Bugcrowd</option>
                      <option value="Intigriti">Intigriti</option>
                      <option value="YesWeHack">YesWeHack</option>
                      <option value="Immunefi">Immunefi</option>
                      <option value="Private VDP / Lab">Private VDP / Lab</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="manual-bounty-cwe" className="block text-xs text-[#94A3B8] mb-1">
                      CWE ID
                    </label>
                    <input
                      id="manual-bounty-cwe"
                      type="text"
                      value={manualCwe}
                      onChange={(e) => setManualCwe(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="manual-bounty-reward" className="block text-xs text-[#94A3B8] mb-1">
                      Est. Bounty (USD)
                    </label>
                    <input
                      id="manual-bounty-reward"
                      type="number"
                      min={0}
                      step={50}
                      value={manualRewardUsd}
                      onChange={(e) => setManualRewardUsd(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#FBBF24]"
                    />
                  </div>
                  <div>
                    <label htmlFor="manual-bounty-status" className="block text-xs text-[#94A3B8] mb-1">
                      Initial Status
                    </label>
                    <select
                      id="manual-bounty-status"
                      value={manualStatus}
                      onChange={(e) => setManualStatus(e.target.value as BugBountyStatus)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Collected">Collected</option>
                      <option value="Published">Published</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="manual-bounty-summary" className="block text-xs text-[#94A3B8] mb-1">
                    Summary
                  </label>
                  <textarea
                    id="manual-bounty-summary"
                    rows={2}
                    value={manualSummary}
                    onChange={(e) => setManualSummary(e.target.value)}
                    placeholder="Concise description of root cause and affected endpoint..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label htmlFor="manual-bounty-steps" className="block text-xs text-[#94A3B8] mb-1">
                    Reproduction Steps (One per line, synthetic test accounts only)
                  </label>
                  <textarea
                    id="manual-bounty-steps"
                    rows={3}
                    value={manualSteps}
                    onChange={(e) => setManualSteps(e.target.value)}
                    placeholder="1. Authenticate as Test Account A...&#10;2. Repeat check with Test Account B..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="manual-bounty-impact" className="block text-xs text-[#94A3B8] mb-1">
                      Security Impact
                    </label>
                    <textarea
                      id="manual-bounty-impact"
                      rows={2}
                      value={manualImpact}
                      onChange={(e) => setManualImpact(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="manual-bounty-fix" className="block text-xs text-[#94A3B8] mb-1">
                      Recommended Remediation
                    </label>
                    <textarea
                      id="manual-bounty-fix"
                      rows={2}
                      value={manualRemediation}
                      onChange={(e) => setManualRemediation(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                    />
                  </div>
                </div>

                {manualError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-[#2A1215] border border-[#7F1D1D] text-xs text-[#FCA5A5]"
                  >
                    {manualError}
                  </div>
                )}
                {manualNotice && (
                  <div
                    role="status"
                    className="px-3.5 py-2.5 rounded-lg bg-[#0D1E1D] border border-[#14B8A6]/45 text-xs text-[#99F6E4]"
                  >
                    {manualNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    data-testid="save-manual-bounty-btn"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0F766E] hover:bg-[#0D625C] text-white transition-colors"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Collect Finding
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleSaveManualBounty(e, 'Published')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Publish to Vault
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: COLLECTED & PUBLISHED BOUNTIES VAULT */}
      {sectionView === 'vault' && (
        <section className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-[#5EEAD4]">
                Collected Bounties &amp; Responsible Disclosure Ledger
              </div>
              <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
                Bounty Findings Vault
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#0B0F14] border border-[#222D3A] rounded-lg">
                {(['All', 'Published', 'Collected', 'Draft'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setVaultFilter(status)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      vaultFilter === status
                        ? 'bg-[#17202B] text-white'
                        : 'text-[#8A9DB2] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `platypi-bug-bounties-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(workspace.bounties, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] border border-[#2A3746] text-[#CBD5E1] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export JSON
              </button>
            </div>
          </div>

          {filteredVaultBounties.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#0B0F14] border border-[#222D3A] text-center space-y-2">
              <p className="text-sm font-medium text-[#E2E8F0]">
                No findings match the &ldquo;{vaultFilter}&rdquo; filter yet.
              </p>
              <button
                type="button"
                onClick={() => setSectionView('workbench')}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0F766E] text-white"
              >
                Open Hunting Workbench
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#222D3A] border border-[#222D3A] rounded-lg bg-[#0B0F14]">
              {filteredVaultBounties.map((bounty) => (
                <article key={bounty.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-[#8A9DB2]">
                        <span className={SEVERITY_TEXT_COLOR[bounty.severity]}>
                          {bounty.severity} ({bounty.cvssScore.toFixed(1)})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{bounty.cweId}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bounty.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#5EEAD4]">{bounty.status}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-[#FBBF24]">
                          Est. ${bounty.estimatedRewardUsd.toLocaleString()}
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-[#F8FAFC]">{bounty.title}</h4>
                      <div className="text-xs font-mono text-[#94A3B8] break-all">
                        {bounty.programName} · {bounty.targetAsset}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {bounty.status !== 'Published' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateBountyStatus(bounty.id, 'Published')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
                        >
                          <Send className="w-3 h-3" aria-hidden="true" />
                          Publish
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(bounty.id, formatBountyMarkdownReport(bounty))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#17202B] border border-[#2C3A4C] text-[#CBD5E1] hover:text-white"
                      >
                        {copiedId === bounty.id ? (
                          <Check className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        Copy Report
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${bounty.id}.md`,
                            formatBountyMarkdownReport(bounty),
                            'text/markdown'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#17202B] border border-[#2C3A4C] text-[#CBD5E1] hover:text-white"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" />
                        .md
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete finding ${bounty.title}`}
                        onClick={() => handleDeleteBounty(bounty.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-[#94A3B8] hover:text-[#FDA4AF] bg-[#11161D] border border-[#222D3A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#CBD5E1] leading-relaxed">{bounty.summary}</p>
                  <div className="text-xs text-[#94A3B8] leading-relaxed">
                    <strong className="text-[#5EEAD4]">Remediation:</strong> {bounty.remediationAdvice}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: BUG BOUNTY RESOURCE DIRECTORY TAB */}
      {sectionView === 'resources' && (
        <section className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-[#5EEAD4]">
                Official Platforms · Safe Harbor · Training Ranges · Disclosure Templates
              </div>
              <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
                Bug Bounty Resource Hub
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative">
                <Filter
                  className="w-3.5 h-3.5 text-[#8A9DB2] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Filter bug bounty resources"
                  value={resourceQuery}
                  onChange={(e) => setResourceQuery(e.target.value)}
                  placeholder="Search HackerOne, Disclose.io, OWASP..."
                  className="pl-8 pr-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC] w-full sm:w-64"
                />
              </div>

              {onOpenLabTab && (
                <button
                  type="button"
                  onClick={() => onOpenLabTab('defense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] border border-[#2A3746] text-[#CBD5E1] hover:text-white whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  Open OSINT &amp; Defense Lab
                </button>
              )}
            </div>
          </div>

          {/* Interactive Category Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                'All',
                'Platforms',
                'Safe Harbor & Legal',
                'Training & Labs',
                'Methodology & Scoring',
                'Templates',
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setResourceCategory(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  resourceCategory === cat
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-[#0B0F14] border border-[#222D3A] text-[#94A3B8] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredResources.map((res) => (
              <article
                key={res.id}
                className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-[#FBBF24]">
                    {res.category}
                  </div>
                  <h4 className="text-sm font-semibold text-[#F8FAFC]">{res.title}</h4>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">{res.summary}</p>
                  <div className="text-[11px] text-[#8A9DB2]">
                    Best for: {res.recommendedFor}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1A232E]">
                  {res.url && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#17202B] hover:bg-[#1F2C3B] border border-[#2C3A4C] text-[#5EEAD4]"
                    >
                      Open Resource
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                  {res.copyTemplate && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(res.id, res.copyTemplate!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0F766E] hover:bg-[#0D625C] text-white"
                    >
                      {copiedId === res.id ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      {copiedId === res.id ? 'Template Copied' : 'Copy Template'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="p-3.5 rounded-lg bg-[#0D1E1D] border border-[#14B8A6]/35 flex items-start gap-2.5 text-xs text-[#99F6E4]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>
              Always confirm explicit written authorization and Disclose.io Safe Harbor scope before running any verification outside local PlatyPi study ranges.
            </span>
          </div>
        </section>
      )}

      {/* SECTION 4: LIVE PASSIVE TARGET CHECK */}
      {sectionView === 'live' && (
        <BugBountyLiveCheckPanel
          programName={workspace.scopeProgramName}
          defaultPlatform={autoPlatform}
          onLogRecords={(records) => {
            setWorkspace((prev) => ({
              ...prev,
              bounties: [...records, ...prev.bounties],
            }));
          }}
          onOpenVault={() => setSectionView('vault')}
        />
      )}
    </div>
  );
};
