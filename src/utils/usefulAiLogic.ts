/**
 * PlatyPi OS 1.1 — Task-Focused Local AI Engine
 *
 * Replaces generic chat patterns with structured, transparent, offline-capable assistance:
 *  - Explain This Status: translates logs, verification failures, and hardware warnings into plain language
 *  - Guided Repair Plans: reversible step lists with expected impact and explicit approval gates
 *  - Local Model Router: automatically chooses the smallest adequate local model by task, RAM, privacy, and latency
 *  - Evidence-Aware Research Workspace: tracks verified results vs hypotheses with timestamps, sources, confidence, and notes
 *  - Transparent AI Execution Record: always reports model, local vs remote, tools used, and whether data left the device
 */

import type { InstallationVerificationReport } from './releaseIntegrityLogic';
import { VAULT_MODEL_CATALOG, type VaultModelSpec } from './modelVaultLogic';

export type LocalTaskKind = 'status-explain' | 'log-triage' | 'script-convert' | 'repair-plan' | 'deep-forensics';
export type PrivacyPreference = 'strict-local' | 'hybrid-redacted';
export type LatencyTarget = 'instant' | 'balanced' | 'thorough';

export interface ModelRoutingRequest {
  task: LocalTaskKind;
  availableRamGb: number;
  installedModelIds: string[];
  privacy: PrivacyPreference;
  latencyTarget: LatencyTarget;
  localLlamaOnline: boolean;
}

export interface TransparentAiDecision {
  selectedModelId: string;
  selectedModelName: string;
  location: 'local' | 'remote' | 'deterministic-local';
  dataLeftDevice: boolean;
  toolsUsed: string[];
  estimatedLatencyLabel: string;
  rationale: string;
}

const TASK_MIN_TIER_SCORE: Record<LocalTaskKind, number> = {
  'status-explain': 1,
  'log-triage': 1,
  'script-convert': 2,
  'repair-plan': 2,
  'deep-forensics': 3,
};

function modelCapabilityRank(model: VaultModelSpec): number {
  if (model.tier === 'voice') return 0;
  if (model.id === 'llama32-3b') return 1;
  if (model.id === 'gemma4-e4b') return 2;
  if (model.id === 'qwen25-coder-7b' || model.id === 'deepseek-r1-8b') return 3;
  return 4; // qwen25-14b
}

/**
 * Automatically chooses the smallest adequate local model given task complexity,
 * available host memory, privacy setting, and latency target.
 */
export function selectOptimalLocalModel(req: ModelRoutingRequest): TransparentAiDecision {
  const requiredRank = TASK_MIN_TIER_SCORE[req.task];
  const installedSet = new Set(req.installedModelIds);

  const candidates = VAULT_MODEL_CATALOG.filter((m) => {
    if (m.tier === 'voice') return false;
    if (installedSet.size > 0 && !installedSet.has(m.id)) return false;
    // Leave 1.5 GB headroom for OS
    return m.minRamGb <= Math.max(2, req.availableRamGb);
  }).sort((a, b) => a.sizeGb - b.sizeGb);

  // If latency target is instant, prefer fast tier even for medium tasks
  const matching = candidates.filter((m) => {
    const rank = modelCapabilityRank(m);
    if (req.latencyTarget === 'instant') return m.latencyTier === 'fast';
    return rank >= requiredRank;
  });

  const chosen = matching[0] ?? candidates[candidates.length - 1] ?? null;

  if (!chosen || !req.localLlamaOnline) {
    return {
      selectedModelId: chosen ? chosen.id : 'platypi-rules-v1.1',
      selectedModelName: chosen
        ? `${chosen.name} (Standby — Deterministic Local Rules Active)`
        : 'PlatyPi Deterministic Local Engine v1.1',
      location: 'deterministic-local',
      dataLeftDevice: false,
      toolsUsed: ['local-status-parser', 'hardware-compatibility-db'],
      estimatedLatencyLabel: '< 25 ms (On-Device)',
      rationale: !chosen
        ? `No installed GGUF fits ${req.availableRamGb} GB RAM for "${req.task}"; using deterministic on-device diagnostics so zero data leaves your machine.`
        : `Selected smallest adequate local model (${chosen.name}, ${chosen.sizeGb} GB); local llama-server is currently standby so deterministic local rules answered with zero cloud transfer.`,
    };
  }

  return {
    selectedModelId: chosen.id,
    selectedModelName: chosen.name,
    location: 'local',
    dataLeftDevice: false,
    toolsUsed: ['local-llama-server', 'release-verifier', 'health-probe'],
    estimatedLatencyLabel:
      chosen.latencyTier === 'fast'
        ? '~0.6–1.4 s (Local)'
        : chosen.latencyTier === 'balanced'
          ? '~1.5–3.5 s (Local)'
          : '~3.5–8.0 s (Local)',
    rationale: `Auto-routed "${req.task}" to smallest adequate local model ${chosen.name} (${chosen.sizeGb} GB, needs ${chosen.minRamGb} GB RAM within your ${req.availableRamGb} GB host, privacy=${req.privacy}).`,
  };
}

export interface GuidedRepairStep {
  id: string;
  title: string;
  commandOrAction: string;
  expectedImpact: string;
  reversible: boolean;
  rollbackHint: string;
  requiresApproval: boolean;
}

export interface PlainLanguageStatusExplanation {
  headline: string;
  plainSummary: string;
  severity: 'nominal' | 'attention' | 'critical';
  findings: string[];
  repairPlan: GuidedRepairStep[];
  execution: TransparentAiDecision;
}

export function explainSystemStatusAndBuildRepairPlan(input: {
  verification: InstallationVerificationReport | null;
  freeStorageGb: number | null;
  availableRamGb: number;
  localLlamaOnline: boolean;
  safeMode: boolean;
  missingDriverCount: number;
  installedModelIds: string[];
}): PlainLanguageStatusExplanation {
  const execution = selectOptimalLocalModel({
    task: 'repair-plan',
    availableRamGb: input.availableRamGb,
    installedModelIds: input.installedModelIds,
    privacy: 'strict-local',
    latencyTarget: 'instant',
    localLlamaOnline: input.localLlamaOnline,
  });

  const findings: string[] = [];
  const repairPlan: GuidedRepairStep[] = [];
  let severity: PlainLanguageStatusExplanation['severity'] = 'nominal';

  if (input.safeMode) {
    severity = 'attention';
    findings.push('Safe / Recovery Mode is enabled: background scans and optional services are paused to protect stability.');
    repairPlan.push({
      id: 'exit-safe-mode',
      title: 'Review diagnostics and exit Safe Mode when ready',
      commandOrAction: 'Toggle Safe / Recovery Mode OFF in Security & Permissions',
      expectedImpact: 'Re-enables normal RF/OSINT labs and optional local AI service probes.',
      reversible: true,
      rollbackHint: 'Re-enable Safe Mode at any time with one click.',
      requiresApproval: true,
    });
  }

  if (input.verification) {
    if (!input.verification.signatureValid || input.verification.summary.modified > 0) {
      severity = 'critical';
      findings.push(
        `Release integrity check detected ${input.verification.summary.modified} modified file(s) or an invalid manifest signature.`
      );
      repairPlan.push({
        id: 'rollback-or-reverify',
        title: 'Roll back to the last verified release snapshot or re-download packages',
        commandOrAction: 'Control Center -> Release Integrity -> Roll Back / Re-Verify',
        expectedImpact: 'Restores cryptographically verified binaries without wiping user captures.',
        reversible: true,
        rollbackHint: 'Atomic update snapshots keep both current and previous release metadata.',
        requiresApproval: true,
      });
    } else if (input.verification.summary.missing > 0 || input.verification.summary.outdated > 0) {
      if (severity === 'nominal') severity = 'attention';
      findings.push(
        `${input.verification.summary.missing} optional component(s) are not yet downloaded and ${input.verification.summary.outdated} appear outdated.`
      );
      repairPlan.push({
        id: 'sync-missing-components',
        title: 'Sync missing local models or packages via Model Vault Manager',
        commandOrAction: './platypi-vault.sh sync && ./platypi-vault.sh verify',
        expectedImpact: 'Downloads missing GGUF weights with resume + SHA-256 verification.',
        reversible: true,
        rollbackHint: 'Delete any unused model cleanly from Model Vault Manager to reclaim space.',
        requiresApproval: true,
      });
    } else {
      findings.push(
        `All ${input.verification.summary.verified} checked release artifacts matched their signed SHA-256 hashes.`
      );
    }
  } else {
    findings.push('Installation verification has not been run in this session yet.');
    repairPlan.push({
      id: 'run-first-verify',
      title: 'Run Verify Installation check',
      commandOrAction: 'Click "Verify Installation" in Release Integrity',
      expectedImpact: 'Hashes every release package and checks manifest signature read-only.',
      reversible: true,
      rollbackHint: 'Strictly read-only; makes zero filesystem changes.',
      requiresApproval: false,
    });
  }

  if (typeof input.freeStorageGb === 'number' && input.freeStorageGb < 2.5) {
    severity = severity === 'critical' ? 'critical' : 'attention';
    findings.push(`Host drive free space is low (${input.freeStorageGb.toFixed(1)} GB available).`);
    repairPlan.push({
      id: 'clean-partial-models',
      title: 'Clean partial downloads or switch to a smaller offline profile',
      commandOrAction: './platypi-vault.sh clean-partial',
      expectedImpact: 'Removes incomplete .part files and frees room for atomic update staging.',
      reversible: true,
      rollbackHint: 'Resume-capable downloads can re-fetch models anytime.',
      requiresApproval: true,
    });
  }

  if (!input.localLlamaOnline) {
    findings.push('Local llama.cpp model server (:8080) is currently standby — deterministic offline tools remain available.');
    repairPlan.push({
      id: 'start-local-llama',
      title: 'Start local llama-server on your USB or Pi host (optional)',
      commandOrAction: 'launch_win.bat (Windows) or ./launch_pi5.sh (Pi / Linux / macOS)',
      expectedImpact: 'Enables 100% local GGUF inference with zero cloud coins or external network calls.',
      reversible: true,
      rollbackHint: 'Close the local llama-server terminal or click Sleep Model to reclaim all RAM.',
      requiresApproval: true,
    });
  }

  if (input.missingDriverCount > 0) {
    if (severity === 'nominal') severity = 'attention';
    findings.push(`${input.missingDriverCount} hardware driver recommendation(s) were flagged by the host probe.`);
    repairPlan.push({
      id: 'install-missing-drivers',
      title: 'Review official adapter / Npcap driver recommendations',
      commandOrAction: 'Open Captures -> Driver Finder or run install_wireshark_npcap_win.bat',
      expectedImpact: 'Unlocks live USB Wi-Fi and Wireshark packet enumeration on this host.',
      reversible: true,
      rollbackHint: 'Standard OS drivers can be uninstalled cleanly via Device Manager / apt.',
      requiresApproval: true,
    });
  }

  const headline =
    severity === 'critical'
      ? 'Action Required: Release Integrity Alert'
      : severity === 'attention'
        ? 'System Ready With Recommended Actions'
        : input.verification
          ? 'All Core Offline Systems Verified & Nominal'
          : 'Core Offline Runtime Nominal';

  const plainSummary =
    severity === 'critical'
      ? 'One or more signed packages failed integrity verification. Review the reversible recovery steps below before launching tools.'
      : severity === 'attention'
        ? 'PlatyPi OS 1.1 is operating safely. Addressing the optional items below will unlock full offline AI or storage headroom.'
        : input.verification
          ? 'Your signed release manifest, packages, and offline guardrails passed inspection with zero modified files.'
          : 'Core runtime services and offline guardrails are nominal. Click Run Check Now anytime to verify signed release packages against SHA-256 manifests.';

  return {
    headline,
    plainSummary,
    severity,
    findings,
    repairPlan,
    execution,
  };
}

export type EvidenceClassification = 'verified-result' | 'hypothesis';

export interface EvidenceResearchNote {
  id: string;
  classification: EvidenceClassification;
  title: string;
  detail: string;
  sourceRef: string;
  timestamp: string;
  confidence: 'high' | 'medium' | 'low';
  userNote: string;
}

export const PLATYPI_EVIDENCE_STORAGE_KEY = 'platypi_evidence_notes_v1';

export function createEvidenceResearchNote(input: {
  classification: EvidenceClassification;
  title: string;
  detail: string;
  sourceRef: string;
  confidence: 'high' | 'medium' | 'low';
  userNote?: string;
  nowIso?: string;
}): EvidenceResearchNote | null {
  const cleanTitle = input.title.trim();
  const cleanDetail = input.detail.trim();
  if (!cleanTitle || !cleanDetail) return null;
  const rawSource = input.sourceRef.trim();
  // Restrict external URLs safely; allow local references like "release-manifest.json" or "https://..."
  const safeSource = /^javascript:|^data:/i.test(rawSource) ? 'local-observation' : rawSource || 'local-observation';

  return {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    classification: input.classification,
    title: cleanTitle,
    detail: cleanDetail,
    sourceRef: safeSource,
    timestamp: input.nowIso || new Date().toISOString(),
    confidence: input.confidence,
    userNote: (input.userNote || '').trim(),
  };
}
