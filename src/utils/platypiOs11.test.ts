import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalManifestPayload,
  buildSupportDiagnosticsReport,
  redactDiagnosticText,
  summarizeVerificationReport,
  transitionAtomicUpdateState,
  type AtomicUpdateState,
} from './releaseIntegrityLogic';
import {
  buildUnifiedModelVaultManagerScript,
  calculateStoragePlan,
  CURATED_OFFLINE_PROFILES,
} from './modelVaultLogic';
import {
  DEFAULT_PERMISSION_POLICY,
  evaluateActionAuthorization,
  OS_COMPATIBILITY_MATRIX,
  VERSIONED_MODULE_CONTRACTS,
} from './securityPermissionsLogic';
import {
  createEvidenceResearchNote,
  explainSystemStatusAndBuildRepairPlan,
  selectOptimalLocalModel,
} from './usefulAiLogic';

test('releaseIntegrityLogic canonicalizes manifests, summarizes checks, and runs atomic stage/commit/rollback', () => {
  const payloadA = buildCanonicalManifestPayload({
    appName: 'PlatyPi',
    packageId: 'io.platypi.app',
    versionName: '1.1.0-r30000001',
    versionCode: 30000001,
    sourceFingerprint: 'abc123',
    builtAt: '2026-12-11T00:00:00.000Z',
    apkMode: 'offline-local',
    apkEntryUrl: 'file:///android_asset/www/index.html?touch=1',
    apkSha256: 'deadbeef',
    apkBytes: 12345,
    signingFingerprint: 'fp1',
    artifacts: [
      { filename: 'PlatyPi.exe', os: 'windows', bytes: 200, sha256: 'bbb' },
      { filename: 'PlatyPi.apk', os: 'android', bytes: 100, sha256: 'aaa' },
    ],
  });
  const payloadB = buildCanonicalManifestPayload({
    appName: 'PlatyPi',
    packageId: 'io.platypi.app',
    versionName: '1.1.0-r30000001',
    versionCode: 30000001,
    sourceFingerprint: 'abc123',
    builtAt: '2026-12-11T00:00:00.000Z',
    apkMode: 'offline-local',
    apkEntryUrl: 'file:///android_asset/www/index.html?touch=1',
    apkSha256: 'deadbeef',
    apkBytes: 12345,
    signingFingerprint: 'fp1',
    artifacts: [
      { filename: 'PlatyPi.apk', os: 'android', bytes: 100, sha256: 'aaa' },
      { filename: 'PlatyPi.exe', os: 'windows', bytes: 200, sha256: 'bbb' },
    ],
  });
  assert.equal(payloadA, payloadB, 'Canonical manifest serialization must be order-independent');

  const report = summarizeVerificationReport({
    checkedAt: '2026-12-11T00:00:00.000Z',
    versionName: '1.1.0-r30000001',
    versionCode: 30000001,
    signatureValid: true,
    signingFingerprint: 'fp1',
    items: [
      { id: '1', category: 'package', name: 'PlatyPi.apk', status: 'verified', detail: 'OK' },
      { id: '2', category: 'model', name: 'gemma4', status: 'missing', detail: 'Optional model not downloaded' },
    ],
  });
  assert.equal(report.overallStatus, 'warning');
  assert.equal(report.summary.verified, 1);
  assert.equal(report.summary.missing, 1);

  const initial: AtomicUpdateState = {
    phase: 'idle',
    channel: 'stable',
    activeRelease: {
      slotId: 'slot-a',
      versionName: '1.0.0-r29950086',
      versionCode: 29950086,
      sourceFingerprint: 'fp-old',
      manifestSha256: 'sha-old',
      capturedAt: '2026-12-11T00:00:00.000Z',
      artifactCount: 12,
    },
    stagedRelease: null,
    previousRelease: null,
    lastTransitionAt: '2026-12-11T00:00:00.000Z',
    lastMessage: 'Initialized',
    history: [],
  };

  // Commit before staging must fail
  assert.equal(transitionAtomicUpdateState(initial, 'commit', null).ok, false);

  // Stage validated 1.1.0
  const staged = transitionAtomicUpdateState(
    initial,
    'stage',
    {
      slotId: 'slot-b',
      versionName: '1.1.0-r30000001',
      versionCode: 30000001,
      sourceFingerprint: 'fp-new',
      manifestSha256: 'sha-new',
      capturedAt: '2026-12-11T01:00:00.000Z',
      artifactCount: 12,
    },
    { validated: true }
  );
  assert.equal(staged.ok, true);
  assert.equal(staged.state.phase, 'validated');

  // Commit switches active release atomically
  const committed = transitionAtomicUpdateState(staged.state, 'commit', null);
  assert.equal(committed.ok, true);
  assert.equal(committed.state.activeRelease?.versionName, '1.1.0-r30000001');
  assert.equal(committed.state.previousRelease?.versionName, '1.0.0-r29950086');

  // Rollback restores prior verified release
  const rolledBack = transitionAtomicUpdateState(committed.state, 'rollback', null);
  assert.equal(rolledBack.ok, true);
  assert.equal(rolledBack.state.activeRelease?.versionName, '1.0.0-r29950086');

  // Diagnostics report redacts secrets
  assert.equal(redactDiagnosticText('key=AIzaSy1234567890123456789012345'), 'key=[REDACTED_GOOGLE_KEY]');
  const diag = buildSupportDiagnosticsReport({
    versionName: '1.1.0-r30000001',
    versionCode: 30000001,
    channel: 'stable',
    safeMode: false,
    activeTab: 'control-center',
    touchMode: { active: true, panelSize: '5in', viewport: '800x480' },
    accessibility: { highContrast: true, reducedMotion: true },
    platform: { userAgent: 'Test', online: false, runtimeOrigin: 'file://' },
    verificationSummary: report.summary,
    permissions: { networkAccess: true },
    recentEvents: ['Bearer supersecrettokenvalue1234567890'],
  });
  assert.ok(!diag.includes('supersecrettokenvalue'));
  assert.ok(diag.includes('[REDACTED]'));
});

test('modelVaultLogic calculates storage plans, flags low-storage conditions, and builds unified resume script', () => {
  assert.deepEqual(
    CURATED_OFFLINE_PROFILES.map((p) => p.id),
    ['minimal', 'field', 'developer', 'full-offline']
  );

  // Full offline on a 16 GB USB must fail fitsOnDrive (low-storage regression check)
  const fullProfile = CURATED_OFFLINE_PROFILES.find((p) => p.id === 'full-offline')!;
  const tightPlan = calculateStoragePlan({
    installMode: 'portable-usb',
    selectedModelIds: fullProfile.modelIds,
    selectedPackIds: fullProfile.packIds,
    driveCapacityGb: 16,
  });
  assert.equal(tightPlan.fitsOnDrive, false);
  assert.equal(tightPlan.lowStorageWarning, true);

  // Field profile on a 32 GB Raspberry Pi SD card fits cleanly
  const fieldProfile = CURATED_OFFLINE_PROFILES.find((p) => p.id === 'field')!;
  const piPlan = calculateStoragePlan({
    installMode: 'raspberry-pi',
    selectedModelIds: fieldProfile.modelIds,
    selectedPackIds: fieldProfile.packIds,
    driveCapacityGb: 32,
  });
  assert.equal(piPlan.fitsOnDrive, true);
  assert.equal(piPlan.lowStorageWarning, false);

  const script = buildUnifiedModelVaultManagerScript(['gemma4-e4b', 'whisper-base-en']);
  assert.ok(script.includes('curl -L --fail --retry 3 -C -'));
  assert.ok(script.includes('SHA256SUMS.txt'));
  assert.ok(script.includes('import)'));
});

test('securityPermissionsLogic enforces permissions, explicit confirmations, and Safe Mode restrictions', () => {
  const deniedScript = evaluateActionAuthorization({
    policy: DEFAULT_PERMISSION_POLICY,
    safeMode: false,
    requiredPermission: 'scriptExecution',
    actionKind: 'system-or-network-action',
  });
  assert.equal(deniedScript.allowed, false);
  assert.equal(deniedScript.missingPermission, 'scriptExecution');

  const safeModeBlocked = evaluateActionAuthorization({
    policy: { ...DEFAULT_PERMISSION_POLICY, networkAccess: true },
    safeMode: true,
    requiredPermission: 'networkAccess',
    actionKind: 'system-or-network-action',
  });
  assert.equal(safeModeBlocked.allowed, false);
  assert.equal(safeModeBlocked.blockedBySafeMode, true);

  const safeModeRecovery = evaluateActionAuthorization({
    policy: DEFAULT_PERMISSION_POLICY,
    safeMode: true,
    requiredPermission: 'filesystemWrites',
    actionKind: 'system-or-network-action',
    isRecoveryAction: true,
  });
  assert.equal(safeModeRecovery.allowed, true);
  assert.equal(safeModeRecovery.requiresConfirmation, true);

  assert.ok(VERSIONED_MODULE_CONTRACTS.length >= 6);
  assert.ok(OS_COMPATIBILITY_MATRIX.some((r) => r.variant.includes('Raspberry Pi')));
});

test('usefulAiLogic routes smallest adequate local model, builds reversible repair plans, and isolates evidence vs hypotheses', () => {
  // Pi 4/5 with 8 GB RAM picks smallest adequate model for status-explain
  const fastChoice = selectOptimalLocalModel({
    task: 'status-explain',
    availableRamGb: 8,
    installedModelIds: ['llama32-3b', 'gemma4-e4b', 'qwen25-14b'],
    privacy: 'strict-local',
    latencyTarget: 'instant',
    localLlamaOnline: true,
  });
  assert.equal(fastChoice.selectedModelId, 'llama32-3b');
  assert.equal(fastChoice.location, 'local');
  assert.equal(fastChoice.dataLeftDevice, false);

  const repair = explainSystemStatusAndBuildRepairPlan({
    verification: null,
    freeStorageGb: 1.2,
    availableRamGb: 8,
    localLlamaOnline: false,
    safeMode: true,
    missingDriverCount: 1,
    installedModelIds: ['gemma4-e4b'],
  });
  assert.equal(repair.severity, 'attention');
  assert.ok(repair.repairPlan.every((s) => s.reversible));
  assert.equal(repair.execution.dataLeftDevice, false);

  const note = createEvidenceResearchNote({
    classification: 'verified-result',
    title: 'Manifest RSA signature passed',
    detail: 'All 12 artifacts matched SHA-256 hashes.',
    sourceRef: 'javascript:alert(1)',
    confidence: 'high',
  });
  assert.ok(note);
  assert.equal(note!.sourceRef, 'local-observation');
});
