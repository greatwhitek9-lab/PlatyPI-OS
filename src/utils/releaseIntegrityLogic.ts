/**
 * PlatyPi OS 1.1: Reliable Offline Edition — Release Integrity, Atomic Updates & Diagnostics Logic
 *
 * Pure browser-safe types and helpers for:
 *  - Signed release manifest canonical payload & metadata
 *  - Verification report summarization (verified / missing / modified / outdated)
 *  - Atomic update state machine (idle -> staged -> validated -> applied / rolled_back)
 *  - Secret-redacted Support Diagnostics bundle generation
 */

export const PLATYPI_OS_VERSION = '1.1.0';
export const PLATYPI_OS_EDITION = 'PlatyPi OS 1.1: Reliable Offline Edition';
export const PLATYPI_RELEASE_CHANNELS = ['stable', 'beta'] as const;
export type PlatyPiReleaseChannel = (typeof PLATYPI_RELEASE_CHANNELS)[number];

export type VerificationItemStatus = 'verified' | 'missing' | 'modified' | 'outdated';

export interface SignedArtifactEntry {
  filename: string;
  os: string;
  bytes: number;
  sha256: string;
  kind?: 'apk' | 'apk-kit' | 'installer' | 'usb-bundle' | 'pi-sd-kit' | 'launcher' | 'manifest';
}

export interface ModelCompatibilityEntry {
  id: string;
  label: string;
  filename: string;
  minRamGb: number;
  sizeGb: number;
  profiles: Array<'minimal' | 'field' | 'developer' | 'full-offline'>;
}

export interface SignedReleaseManifest {
  appName: string;
  edition?: string;
  channel?: PlatyPiReleaseChannel;
  packageId: string;
  versionName: string;
  versionCode: number;
  sourceFingerprint: string;
  builtAt: string;
  apkMode: 'offline-local' | 'termux-local' | 'hosted';
  apkEntryUrl: string;
  apkSha256: string;
  apkBytes: number;
  signingFingerprint: string;
  signatureAlgorithm?: 'RSA-SHA256';
  manifestSignature?: string;
  supportedHardware?: string[];
  modelCompatibility?: ModelCompatibilityEntry[];
  artifacts: SignedArtifactEntry[];
}

export interface VerificationCheckItem {
  id: string;
  category: 'manifest' | 'package' | 'launcher' | 'model' | 'dependency';
  name: string;
  status: VerificationItemStatus;
  expectedHash?: string;
  actualHash?: string;
  expectedBytes?: number;
  actualBytes?: number;
  detail: string;
}

export interface InstallationVerificationReport {
  checkedAt: string;
  versionName: string;
  versionCode: number;
  edition: string;
  signatureValid: boolean;
  signingFingerprint: string;
  overallStatus: 'healthy' | 'warning' | 'corrupted';
  summary: {
    verified: number;
    missing: number;
    modified: number;
    outdated: number;
    total: number;
  };
  items: VerificationCheckItem[];
}

export type AtomicUpdatePhase =
  | 'idle'
  | 'staged'
  | 'validated'
  | 'committed'
  | 'rolled_back'
  | 'failed';

export interface AtomicUpdateSnapshot {
  slotId: string;
  versionName: string;
  versionCode: number;
  sourceFingerprint: string;
  manifestSha256: string;
  capturedAt: string;
  artifactCount: number;
}

export interface AtomicUpdateState {
  phase: AtomicUpdatePhase;
  channel: PlatyPiReleaseChannel;
  activeRelease: AtomicUpdateSnapshot | null;
  stagedRelease: AtomicUpdateSnapshot | null;
  previousRelease: AtomicUpdateSnapshot | null;
  lastTransitionAt: string;
  lastMessage: string;
  history: Array<{
    timestamp: string;
    action: 'stage' | 'validate' | 'commit' | 'rollback' | 'error';
    versionName: string;
    note: string;
  }>;
}

export const PLATYPI_SUPPORTED_HARDWARE: string[] = [
  'Raspberry Pi 5 (4 GB / 8 GB / 16 GB) — microSD, USB 3.0 SSD, and PCIe NVMe HAT+ (Gen 3)',
  'Raspberry Pi Touch Display 2 (5" & 7" DSI) + Micro-HDMI Desktop + Headless Appliance Mode',
  'Built-in Pi 5 Wi-Fi Hotspot (10.42.0.1:3000) & USB-C Ethernet Gadget (10.55.0.1:3000) for any laptop/phone browser',
  'Android 10+ Companion App (PlatyPi.apk — Standalone Offline & Pi 5 Paired Modes)',
  'External USB Wi-Fi (MT7612U / RTL8812AU / AR9271), BLE 5.x, HackRF One, RTL-SDR, PandwaRF (Classic / Rogue / Marauder), GPS/GNSS, Heltec T114 v2',
];

/**
 * Deterministic canonical JSON payload covered by the RSA-SHA256 manifest signature.
 * Excludes the signature field itself so signing and verification hash identical bytes.
 */
export function buildCanonicalManifestPayload(manifest: Omit<SignedReleaseManifest, 'manifestSignature'>): string {
  const orderedArtifacts = [...(manifest.artifacts || [])]
    .map((a) => ({
      filename: a.filename,
      os: a.os,
      bytes: a.bytes,
      sha256: a.sha256 || '',
      kind: a.kind || 'package',
    }))
    .sort((a, b) => a.filename.localeCompare(b.filename));

  return JSON.stringify({
    appName: manifest.appName,
    edition: manifest.edition || PLATYPI_OS_EDITION,
    channel: manifest.channel || 'stable',
    packageId: manifest.packageId,
    versionName: manifest.versionName,
    versionCode: manifest.versionCode,
    sourceFingerprint: manifest.sourceFingerprint,
    builtAt: manifest.builtAt,
    apkMode: manifest.apkMode,
    apkEntryUrl: manifest.apkEntryUrl,
    apkSha256: manifest.apkSha256,
    apkBytes: manifest.apkBytes,
    signingFingerprint: manifest.signingFingerprint,
    supportedHardware: manifest.supportedHardware || [],
    modelCompatibility: manifest.modelCompatibility || [],
    artifacts: orderedArtifacts,
  });
}

/**
 * Summarizes individual component checks into a single high-signal installation report.
 */
export function summarizeVerificationReport(params: {
  checkedAt: string;
  versionName: string;
  versionCode: number;
  edition?: string;
  signatureValid: boolean;
  signingFingerprint: string;
  items: VerificationCheckItem[];
}): InstallationVerificationReport {
  const counts = { verified: 0, missing: 0, modified: 0, outdated: 0, total: params.items.length };
  for (const item of params.items) {
    counts[item.status] += 1;
  }

  let overallStatus: InstallationVerificationReport['overallStatus'] = 'healthy';
  if (!params.signatureValid || counts.modified > 0) {
    overallStatus = 'corrupted';
  } else if (counts.missing > 0 || counts.outdated > 0) {
    overallStatus = 'warning';
  }

  return {
    checkedAt: params.checkedAt,
    versionName: params.versionName,
    versionCode: params.versionCode,
    edition: params.edition || PLATYPI_OS_EDITION,
    signatureValid: params.signatureValid,
    signingFingerprint: params.signingFingerprint,
    overallStatus,
    summary: counts,
    items: params.items,
  };
}

/**
 * Pure atomic update state machine:
 *  - stage: downloads/copies candidate release into staging slot without altering active release
 *  - commit: requires validated staged release; moves active -> previous and staged -> active
 *  - rollback: restores previous verified snapshot immediately
 */
export function transitionAtomicUpdateState(
  current: AtomicUpdateState,
  action: 'stage' | 'commit' | 'rollback',
  candidate: AtomicUpdateSnapshot | null,
  options: { validated?: boolean; nowIso?: string; note?: string } = {}
): { ok: boolean; state: AtomicUpdateState; error?: string } {
  const nowIso = options.nowIso || new Date().toISOString();

  if (action === 'stage') {
    if (!candidate) {
      return { ok: false, state: current, error: 'Cannot stage update without a valid release snapshot.' };
    }
    const isValid = Boolean(options.validated);
    const nextPhase: AtomicUpdatePhase = isValid ? 'validated' : 'failed';
    const note =
      options.note ||
      (isValid
        ? `Staged and verified ${candidate.versionName} (${candidate.artifactCount} artifacts). Ready for atomic switch.`
        : `Staging validation failed for ${candidate.versionName}. Active release remains untouched.`);
    return {
      ok: isValid,
      error: isValid ? undefined : note,
      state: {
        ...current,
        phase: nextPhase,
        stagedRelease: isValid ? candidate : null,
        lastTransitionAt: nowIso,
        lastMessage: note,
        history: [
          {
            timestamp: nowIso,
            action: (isValid ? 'validate' : 'error') as 'validate' | 'error',
            versionName: candidate.versionName,
            note,
          },
          ...current.history,
        ].slice(0, 20),
      },
    };
  }

  if (action === 'commit') {
    if (current.phase !== 'validated' || !current.stagedRelease) {
      return {
        ok: false,
        state: current,
        error: 'No validated staged update is ready. Stage and verify an update before switching versions.',
      };
    }
    const switched = current.stagedRelease;
    const prev = current.activeRelease;
    const note =
      options.note ||
      `Atomically switched active release to ${switched.versionName}${prev ? ` (rollback saved: ${prev.versionName})` : ''}.`;
    return {
      ok: true,
      state: {
        ...current,
        phase: 'committed',
        previousRelease: prev,
        activeRelease: switched,
        stagedRelease: null,
        lastTransitionAt: nowIso,
        lastMessage: note,
        history: [
          { timestamp: nowIso, action: 'commit' as const, versionName: switched.versionName, note },
          ...current.history,
        ].slice(0, 20),
      },
    };
  }

  // action === 'rollback'
  if (!current.previousRelease) {
    return {
      ok: false,
      state: current,
      error: 'No previous verified release snapshot is available to roll back to.',
    };
  }
  const restored = current.previousRelease;
  const demoted = current.activeRelease;
  const note =
    options.note ||
    `Rolled back cleanly to verified snapshot ${restored.versionName}${demoted ? ` from ${demoted.versionName}` : ''}.`;
  return {
    ok: true,
    state: {
      ...current,
      phase: 'rolled_back',
      activeRelease: restored,
      previousRelease: demoted,
      stagedRelease: null,
      lastTransitionAt: nowIso,
      lastMessage: note,
      history: [
        { timestamp: nowIso, action: 'rollback' as const, versionName: restored.versionName, note },
        ...current.history,
      ].slice(0, 20),
    },
  };
}

const SECRET_PATTERNS: Array<{ rx: RegExp; replacement: string }> = [
  { rx: /AIza[0-9A-Za-z_-]{20,}/g, replacement: '[REDACTED_GOOGLE_KEY]' },
  { rx: /sk-[0-9A-Za-z_-]{16,}/g, replacement: '[REDACTED_SECRET_KEY]' },
  { rx: /ghp_[0-9A-Za-z]{20,}/g, replacement: '[REDACTED_GH_TOKEN]' },
  { rx: /(api[_-]?key|token|secret|password)\s*[:=]\s*["']?[^\s"',}]{6,}["']?/gi, replacement: '$1=[REDACTED]' },
  { rx: /Bearer\s+[A-Za-z0-9._-]{16,}/gi, replacement: 'Bearer [REDACTED]' },
];

export function redactDiagnosticText(input: string): string {
  let out = input;
  for (const { rx, replacement } of SECRET_PATTERNS) {
    out = out.replace(rx, replacement);
  }
  return out;
}

export interface SupportDiagnosticsBundle {
  schema: 'platypi.diagnostics.v1';
  generatedAt: string;
  edition: string;
  versionName: string;
  versionCode: number;
  channel: PlatyPiReleaseChannel;
  safeMode: boolean;
  activeTab: string;
  touchMode: {
    active: boolean;
    panelSize: string;
    viewport: string;
  };
  accessibility: {
    highContrast: boolean;
    reducedMotion: boolean;
  };
  platform: {
    userAgent: string;
    online: boolean;
    runtimeOrigin: string;
  };
  verificationSummary: InstallationVerificationReport['summary'] | null;
  permissions: Record<string, boolean>;
  recentEvents: string[];
}

export function buildSupportDiagnosticsReport(input: Omit<SupportDiagnosticsBundle, 'schema' | 'generatedAt' | 'edition'> & { generatedAt?: string }): string {
  const bundle: SupportDiagnosticsBundle = {
    schema: 'platypi.diagnostics.v1',
    generatedAt: input.generatedAt || new Date().toISOString(),
    edition: PLATYPI_OS_EDITION,
    versionName: input.versionName,
    versionCode: input.versionCode,
    channel: input.channel,
    safeMode: input.safeMode,
    activeTab: input.activeTab,
    touchMode: input.touchMode,
    accessibility: input.accessibility,
    platform: input.platform,
    verificationSummary: input.verificationSummary,
    permissions: input.permissions,
    recentEvents: input.recentEvents.slice(0, 20).map(redactDiagnosticText),
  };
  return redactDiagnosticText(JSON.stringify(bundle, null, 2));
}
