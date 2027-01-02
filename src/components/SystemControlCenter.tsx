import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FolderInput,
  HardDrive,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Wrench,
} from 'lucide-react';
import { downloadFromEndpoint, downloadTextFile, formatDownloadSize } from '../utils/browserDownload';
import { InlineVerifiedSaveLinks } from './VerifiedDownloadDock';
import { parseWorkspaceBackup, type WorkspaceBackupState } from '../utils/workbenchLogic';
import {
  PLATYPI_OS_EDITION,
  PLATYPI_OS_VERSION,
  PLATYPI_SUPPORTED_HARDWARE,
  type AtomicUpdateState,
  type InstallationVerificationReport,
  type PlatyPiReleaseChannel,
  type SignedReleaseManifest,
} from '../utils/releaseIntegrityLogic';
import {
  CURATED_OFFLINE_PROFILES,
  OPTIONAL_OFFLINE_PACKS,
  VAULT_MODEL_CATALOG,
  calculateStoragePlan,
  type CuratedProfileId,
  type InstallModeId,
} from '../utils/modelVaultLogic';
import {
  OS_COMPATIBILITY_MATRIX,
  PERMISSION_SPECS,
  RELEASE_NOTES_HISTORY,
  VERSIONED_MODULE_CONTRACTS,
  evaluateActionAuthorization,
  type AccessibilityPreferences,
  type PermissionKey,
  type PermissionPolicy,
} from '../utils/securityPermissionsLogic';
import {
  PLATYPI_EVIDENCE_STORAGE_KEY,
  createEvidenceResearchNote,
  explainSystemStatusAndBuildRepairPlan,
  selectOptimalLocalModel,
  type EvidenceClassification,
  type EvidenceResearchNote,
  type LatencyTarget,
  type LocalTaskKind,
  type PrivacyPreference,
} from '../utils/usefulAiLogic';
import {
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  decryptWorkspaceSnapshot,
  encryptWorkspaceSnapshot,
  hashDesktopPassphrase,
  validateNewPassphrase,
  verifyDesktopPassphrase,
  type AutoLockMinutes,
  type BootSplashTheme,
  type DesktopSecurityConfig,
} from '../utils/desktopBootSecurity';
import { ActionConfirmModal, type PendingActionConfirmation } from './ActionConfirmModal';

type ControlCenterSubTab =
  | 'health'
  | 'integrity'
  | 'vault'
  | 'security'
  | 'ai-evidence'
  | 'modules';

interface HostHealthSnapshot {
  checkedAt: string;
  edition?: string;
  offline?: boolean;
  host: {
    platform: string;
    arch: string;
    hostname: string;
    osLabel: string;
    piModel: string | null;
    cpuCores: number;
    cpuModel: string;
    loadAvg1m: number | null;
    uptimeSeconds: number;
    totalRamBytes: number;
    freeRamBytes: number;
    ramUsedPct: number | null;
    diskTotalBytes: number;
    diskFreeBytes: number;
    diskUsedPct: number | null;
    temperatureC: number | null;
    batteryPct: number | null;
    batteryStatus: string | null;
  };
  services: {
    localLlamaOnline: boolean;
    pythonRouterOnline: boolean;
    cloudAiConfigured: boolean;
    wiresharkReady: boolean;
  };
  hardwareSummary: {
    touchscreenSupported: boolean;
    detectedAdapters: number;
    missingDriverNotes: number;
  };
}

interface ModelVaultServerState {
  modelsDir: string;
  offline?: boolean;
  note?: string;
  installedFiles: Array<{
    filename: string;
    bytes: number;
    sizeGb: number;
    modifiedAt: string;
    catalogId: string | null;
    sha256Prefix?: string;
  }>;
  partialFiles: Array<{
    filename: string;
    bytes: number;
    modifiedAt: string;
  }>;
}

interface SystemControlCenterProps {
  manifest: SignedReleaseManifest | null;
  permissionPolicy: PermissionPolicy;
  onUpdatePermissions: (next: PermissionPolicy) => void;
  safeMode: boolean;
  onToggleSafeMode: (next: boolean) => void;
  a11yPrefs: AccessibilityPreferences;
  onUpdateA11yPrefs: (
    next:
      | AccessibilityPreferences
      | ((prev: AccessibilityPreferences) => AccessibilityPreferences)
  ) => void;
  featureFlags: Record<string, boolean>;
  onToggleFeatureFlag: (flagKey: string, enabled: boolean) => void;
  installMode: InstallModeId;
  selectedProfile: CuratedProfileId;
  onUpdateProfileSelection: (mode: InstallModeId, profile: CuratedProfileId) => void;
  onOpenWizard: () => void;
  onCopyDiagnostics: () => Promise<void>;
  touchMode: boolean;
  onVerificationUpdate?: (report: InstallationVerificationReport) => void;
  onOpenToolsHub?: (tab?: 'tools' | 'accessibility') => void;
  onEnableFullToolAccess?: () => void;
  desktopSecurity?: DesktopSecurityConfig;
  persistentMemoryActive?: boolean;
  onUpdateDesktopSecurity?: (next: DesktopSecurityConfig) => void;
  onToggleSessionPersistentMemory?: (nextPersistent: boolean) => void;
  onReplayBootSplash?: () => void;
  onLockDesktopNow?: () => void;
  onWipePersistentMemory?: () => void;
  onGetWorkspaceSnapshotJson?: () => string;
  onApplyWorkspaceSnapshot?: (snapshot: WorkspaceBackupState) => void;
}

function formatGb(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatUptime(sec: number): string {
  if (!sec || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export const SystemControlCenter: React.FC<SystemControlCenterProps> = ({
  manifest,
  permissionPolicy,
  onUpdatePermissions,
  safeMode,
  onToggleSafeMode,
  a11yPrefs,
  onUpdateA11yPrefs,
  featureFlags,
  onToggleFeatureFlag,
  installMode,
  selectedProfile,
  onUpdateProfileSelection,
  onOpenWizard,
  onCopyDiagnostics,
  touchMode,
  onVerificationUpdate,
  onOpenToolsHub,
  onEnableFullToolAccess,
  desktopSecurity = DEFAULT_DESKTOP_SECURITY_CONFIG,
  persistentMemoryActive = true,
  onUpdateDesktopSecurity,
  onToggleSessionPersistentMemory,
  onReplayBootSplash,
  onLockDesktopNow,
  onWipePersistentMemory,
  onGetWorkspaceSnapshotJson,
  onApplyWorkspaceSnapshot,
}) => {
  const [subTab, setSubTab] = useState<ControlCenterSubTab>('health');
  const [health, setHealth] = useState<HostHealthSnapshot | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [verification, setVerification] = useState<InstallationVerificationReport | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyFilter, setVerifyFilter] = useState<'all' | 'verified' | 'missing' | 'modified' | 'outdated'>('all');

  const [updateState, setUpdateState] = useState<AtomicUpdateState | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);

  const [vaultState, setVaultState] = useState<ModelVaultServerState | null>(null);
  const [vaultDriveGb, setVaultDriveGb] = useState<number>(installMode === 'permanent-host' ? 128 : 32);
  const [plannerModels, setPlannerModels] = useState<string[]>(
    () =>
      CURATED_OFFLINE_PROFILES.find((p) => p.id === selectedProfile)?.modelIds || [
        'gemma4-e4b',
        'whisper-base-en',
      ]
  );
  const [plannerPacks, setPlannerPacks] = useState<string[]>(
    () =>
      CURATED_OFFLINE_PROFILES.find((p) => p.id === selectedProfile)?.packIds || ['oui-offline-db']
  );
  const [importPath, setImportPath] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [actionLogs, setActionLogs] = useState<Array<{ time: string; message: string }>>([]);

  // Confirmation modal state
  const [pendingConfirm, setPendingConfirm] = useState<PendingActionConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Useful AI router controls
  const [aiTask, setAiTask] = useState<LocalTaskKind>('repair-plan');
  const [aiPrivacy, setAiPrivacy] = useState<PrivacyPreference>('strict-local');
  const [aiLatency, setAiLatency] = useState<LatencyTarget>('balanced');
  const [approvedSteps, setApprovedSteps] = useState<Record<string, boolean>>({});

  // Evidence-aware research workspace
  const [evidenceNotes, setEvidenceNotes] = useState<EvidenceResearchNote[]>(() => {
    try {
      const raw = localStorage.getItem(PLATYPI_EVIDENCE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'ev-seed-1',
        classification: 'verified-result',
        title: 'Release manifest signed with persistent RSA-2048 keystore',
        detail: 'All offline OS, USB, Pi, and Android APK artifacts are hashed with SHA-256 on build.',
        sourceRef: 'releases/release-manifest.json',
        timestamp: new Date().toISOString(),
        confidence: 'high',
        userNote: 'Baseline release integrity record for PlatyPi OS 1.1.',
      },
      {
        id: 'ev-seed-2',
        classification: 'hypothesis',
        title: 'External USB Wi-Fi dongle throughput under 5" Pi Touch power draw',
        detail: 'Requires powered USB hub when running HackRF + monitor Wi-Fi simultaneously on Pi 5.',
        sourceRef: 'field-hardware-note',
        timestamp: new Date().toISOString(),
        confidence: 'medium',
        userNote: 'Verify during next Raspberry Pi 5 hardware-in-the-loop bench test.',
      },
    ];
  });
  const [evClass, setEvClass] = useState<EvidenceClassification>('verified-result');
  const [evTitle, setEvTitle] = useState('');
  const [evDetail, setEvDetail] = useState('');
  const [evSource, setEvSource] = useState('');
  const [evConfidence, setEvConfidence] = useState<'high' | 'medium' | 'low'>('high');
  const [evUserNote, setEvUserNote] = useState('');

  // Gotchi Boot Splash, Desktop Passphrase Lock & Persistent Memory state
  const [currentPassphrase, setCurrentPassphrase] = useState('');
  const [newPassphrase, setNewPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [draftHint, setDraftHint] = useState(desktopSecurity.passwordHint || '');
  const [showPassFields, setShowPassFields] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [bootSecurityMsg, setBootSecurityMsg] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmWipeSavedArmed, setConfirmWipeSavedArmed] = useState(false);

  // Offline-first passphrase-encrypted snapshot state
  const [snapshotPassphrase, setSnapshotPassphrase] = useState('');
  const [showSnapshotPassphrase, setShowSnapshotPassphrase] = useState(false);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [snapshotFileText, setSnapshotFileText] = useState<string | null>(null);
  const [snapshotFileName, setSnapshotFileName] = useState<string>('');
  const [snapshotMsg, setSnapshotMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraftHint(desktopSecurity.passwordHint || '');
  }, [desktopSecurity.passwordHint]);

  const canSaveEvidence = Boolean(desktopSecurity.persistentMemoryEnabled && persistentMemoryActive);

  useEffect(() => {
    if (!canSaveEvidence) return;
    try {
      localStorage.setItem(PLATYPI_EVIDENCE_STORAGE_KEY, JSON.stringify(evidenceNotes));
    } catch {
      // ignore storage quota errors
    }
  }, [evidenceNotes, canSaveEvidence]);

  const appendLog = useCallback((message: string) => {
    const time = new Date().toLocaleTimeString([], { hour12: false });
    setActionLogs((prev) => [{ time, message }, ...prev].slice(0, 24));
  }, []);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const resp = await fetch('/api/system/health');
      if (resp.ok) {
        const data = (await resp.json()) as HostHealthSnapshot;
        setHealth(data);
      }
    } catch {
      // keep prior state
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const refreshUpdates = useCallback(async () => {
    try {
      const resp = await fetch('/api/release/updates');
      if (resp.ok) {
        const data = (await resp.json()) as AtomicUpdateState;
        setUpdateState(data);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshVault = useCallback(async () => {
    try {
      const resp = await fetch('/api/models/vault');
      if (resp.ok) {
        const data = (await resp.json()) as ModelVaultServerState;
        setVaultState(data);
      }
    } catch {
      // ignore
    }
  }, []);

  const runVerification = useCallback(async () => {
    setVerifyLoading(true);
    try {
      const resp = await fetch('/api/release/verify');
      const data = await resp.json();
      if (resp.ok && data?.summary) {
        setVerification(data as InstallationVerificationReport);
        onVerificationUpdate?.(data as InstallationVerificationReport);
        appendLog(
          `Verified installation: ${data.summary.verified}/${data.summary.total} verified, ${data.summary.modified} modified, ${data.summary.missing} missing.`
        );
      }
    } catch (err) {
      setActionFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Installation verification failed.',
      });
    } finally {
      setVerifyLoading(false);
    }
  }, [appendLog, onVerificationUpdate]);

  useEffect(() => {
    void refreshHealth();
    void refreshUpdates();
    void refreshVault();
  }, [refreshHealth, refreshUpdates, refreshVault]);

  /**
   * Gate any system/filesystem/network action through the Permission Center + Safe Mode +
   * optional explicit confirmation dialog.
   */
  const runGuardedAction = (opts: {
    permission?: PermissionKey;
    isRecoveryAction?: boolean;
    confirmation: PendingActionConfirmation;
  }) => {
    const auth = evaluateActionAuthorization({
      policy: permissionPolicy,
      safeMode,
      requiredPermission: opts.permission,
      actionKind: 'system-or-network-action',
      isRecoveryAction: opts.isRecoveryAction,
    });

    if (!auth.allowed) {
      setActionFeedback({ tone: 'warn', text: auth.reason });
      appendLog(`Blocked action "${opts.confirmation.title}": ${auth.reason}`);
      return;
    }

    if (auth.requiresConfirmation) {
      setPendingConfirm(opts.confirmation);
    } else {
      void opts.confirmation.onConfirm();
    }
  };

  const handleConfirmExecute = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
    } finally {
      setConfirmBusy(false);
      setPendingConfirm(null);
    }
  };

  const executeAtomicUpdate = async (
    action: 'stage' | 'commit' | 'rollback' | 'set-channel',
    channel?: PlatyPiReleaseChannel
  ) => {
    setUpdateBusy(true);
    try {
      const resp = await fetch('/api/release/atomic-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, channel }),
      });
      const data = await resp.json();
      if (data?.state) {
        setUpdateState(data.state as AtomicUpdateState);
      }
      if (resp.ok && data?.ok) {
        const msg = data.state?.lastMessage || `Atomic update "${action}" completed.`;
        setActionFeedback({ tone: 'ok', text: msg });
        appendLog(msg);
      } else {
        const errMsg = data?.error || `Atomic update "${action}" could not complete.`;
        setActionFeedback({ tone: 'warn', text: errMsg });
        appendLog(errMsg);
      }
    } catch (err) {
      setActionFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Atomic update request failed.',
      });
    } finally {
      setUpdateBusy(false);
    }
  };

  const executeVaultAction = async (
    action: 'verify' | 'delete' | 'clean-partial' | 'import-local',
    payload: { filename?: string; sourcePath?: string } = {}
  ) => {
    try {
      const resp = await fetch('/api/models/vault/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setActionFeedback({ tone: 'ok', text: data.message || 'Model vault action complete.' });
        appendLog(data.message || `Vault ${action} succeeded.`);
        if (action === 'import-local') setImportPath('');
        void refreshVault();
      } else {
        setActionFeedback({ tone: 'warn', text: data?.error || 'Model vault action failed.' });
      }
    } catch (err) {
      setActionFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Model vault request failed.',
      });
    }
  };

  const storagePlan = useMemo(
    () =>
      calculateStoragePlan({
        installMode,
        driveCapacityGb: vaultDriveGb,
        selectedModelIds: plannerModels,
        selectedPackIds: plannerPacks,
      }),
    [installMode, vaultDriveGb, plannerModels, plannerPacks]
  );

  const installedCatalogIds = useMemo(
    () =>
      (vaultState?.installedFiles || [])
        .map((f) => f.catalogId)
        .filter((id): id is string => Boolean(id)),
    [vaultState]
  );

  const availableRamGb = useMemo(() => {
    if (!health?.host.totalRamBytes) return 8;
    return Math.max(2, Math.round(health.host.totalRamBytes / (1024 * 1024 * 1024)));
  }, [health]);

  const freeStorageGb = useMemo(() => {
    if (!health?.host.diskFreeBytes) return null;
    return Number((health.host.diskFreeBytes / (1024 * 1024 * 1024)).toFixed(2));
  }, [health]);

  const aiExplanation = useMemo(
    () =>
      explainSystemStatusAndBuildRepairPlan({
        verification,
        freeStorageGb,
        availableRamGb,
        localLlamaOnline: Boolean(health?.services.localLlamaOnline),
        safeMode,
        missingDriverCount: health?.hardwareSummary.missingDriverNotes || 0,
        installedModelIds: installedCatalogIds,
      }),
    [verification, freeStorageGb, availableRamGb, health, safeMode, installedCatalogIds]
  );

  const liveRouteDecision = useMemo(
    () =>
      selectOptimalLocalModel({
        task: aiTask,
        availableRamGb,
        installedModelIds: installedCatalogIds,
        privacy: aiPrivacy,
        latencyTarget: aiLatency,
        localLlamaOnline: Boolean(health?.services.localLlamaOnline),
      }),
    [aiTask, availableRamGb, installedCatalogIds, aiPrivacy, aiLatency, health]
  );

  const handleAddEvidence = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createEvidenceResearchNote({
      classification: evClass,
      title: evTitle,
      detail: evDetail,
      sourceRef: evSource,
      confidence: evConfidence,
      userNote: evUserNote,
    });
    if (!created) {
      setActionFeedback({ tone: 'warn', text: 'Enter both a title and observation detail.' });
      return;
    }
    setEvidenceNotes((prev) => [created, ...prev]);
    setEvTitle('');
    setEvDetail('');
    setEvSource('');
    setEvUserNote('');
    setActionFeedback({
      tone: 'ok',
      text: `Recorded ${created.classification === 'verified-result' ? 'Verified Result' : 'Hypothesis'} with timestamp.`,
    });
  };

  const applyProfilePreset = (id: CuratedProfileId) => {
    const prof = CURATED_OFFLINE_PROFILES.find((p) => p.id === id);
    if (!prof) return;
    onUpdateProfileSelection(installMode, id);
    setPlannerModels([...prof.modelIds]);
    setPlannerPacks([...prof.packIds]);
    if (vaultDriveGb < prof.recommendedDriveGb) {
      setVaultDriveGb(prof.recommendedDriveGb);
    }
  };

  const filteredVerifyItems = useMemo(() => {
    if (!verification) return [];
    if (verifyFilter === 'all') return verification.items;
    return verification.items.filter((item) => item.status === verifyFilter);
  }, [verification, verifyFilter]);

  const TABS: Array<{ id: ControlCenterSubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'health', label: 'Health & Compatibility', icon: Activity },
    { id: 'integrity', label: 'Release Integrity & Updates', icon: FileCheck2 },
    { id: 'vault', label: 'Model Vault & Storage', icon: HardDrive },
    { id: 'security', label: 'Permissions & Safe Mode', icon: Lock },
    { id: 'ai-evidence', label: 'Local AI & Evidence', icon: Sparkles },
    { id: 'modules', label: 'Modules & Release Notes', icon: Boxes },
  ];

  const pad = touchMode ? 'p-3' : 'p-4 sm:p-5';

  return (
    <div className={`mx-auto max-w-[1440px] space-y-4 ${pad}`}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="font-mono text-xs text-emerald-400">
            {PLATYPI_OS_EDITION} · v{manifest?.versionName || PLATYPI_OS_VERSION} ·{' '}
            {manifest?.channel || 'stable'} channel
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl">
            System Control Center
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Unified host health, signed release verification, atomic updates, Model Vault storage
            planner, permissions, and transparent local AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenWizard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Wrench className="h-3.5 w-3.5 text-cyan-400" />
            First-Boot Setup Wizard
          </button>
          <button
            type="button"
            onClick={() => void onCopyDiagnostics()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <ClipboardCopy className="h-3.5 w-3.5 text-emerald-400" />
            Copy Diagnostics
          </button>
          <button
            type="button"
            onClick={() => {
              void refreshHealth();
              void refreshUpdates();
              void refreshVault();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            Refresh Host
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {actionFeedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            actionFeedback.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : actionFeedback.tone === 'warn'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>{actionFeedback.text}</span>
            <InlineVerifiedSaveLinks
              filenames={[
                'PlatyPi-Pi5-OS-Kit.zip',
                'PlatyPi.apk',
                'PlatyPi-GalaxyWatch.apk',
              ]}
            />
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="font-mono text-[11px] underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Sub-Tab Navigation */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-800 pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                  : 'border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: HEALTH & COMPATIBILITY ==================== */}
      {subTab === 'health' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Host Compute &amp; Load
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-white">
                {health ? `${health.host.cpuCores} Cores` : 'Probing…'}
              </div>
              <div className="mt-1 truncate text-xs text-slate-400">
                {health?.host.piModel || health?.host.cpuModel || 'Detecting host hardware'}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
                Load 1m: {health?.host.loadAvg1m ?? '—'} · Uptime:{' '}
                {formatUptime(health?.host.uptimeSeconds || 0)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Memory &amp; Storage
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-white">
                {health?.host.ramUsedPct != null ? `${health.host.ramUsedPct}% RAM` : 'Device-managed'}
              </div>
              <div className="mt-1 font-mono text-xs tabular-nums text-slate-300">
                Free RAM: {formatGb(health?.host.freeRamBytes || 0)} /{' '}
                {formatGb(health?.host.totalRamBytes || 0)}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
                Disk Free: {formatGb(health?.host.diskFreeBytes || 0)} (
                {health?.host.diskUsedPct != null ? `${health.host.diskUsedPct}% used` : 'n/a'})
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Thermal, Power &amp; Radios
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-white">
                {health?.host.temperatureC != null ? `${health.host.temperatureC} °C` : 'No sensor'}
              </div>
              <div className="mt-1 font-mono text-xs text-slate-300">
                Battery:{' '}
                {health?.host.batteryPct != null
                  ? `${health.host.batteryPct}% (${health.host.batteryStatus || 'OK'})`
                  : health?.host.batteryStatus || 'AC / Desktop'}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
                Adapters Detected: {health?.hardwareSummary.detectedAdapters ?? 0} · Touch Ready
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Local Services Status
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-white">
                {health?.services.localLlamaOnline ? 'llama.cpp Online' : 'Standby / Offline'}
              </div>
              <div className="mt-1 font-mono text-xs text-slate-300">
                Router: {health?.services.pythonRouterOnline ? 'Online' : 'Standby'} · Wireshark:{' '}
                {health?.services.wiresharkReady ? 'Ready' : 'Not Installed'}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                OS: {health?.host.osLabel || '—'}
              </div>
            </div>
          </div>

          {/* Accessibility & Local-First Diagnostics */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <h2 className="text-sm font-semibold text-white">
                Accessibility &amp; Small-Screen Display Profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Tuned for 5&quot; (800×480) &amp; 7&quot; Raspberry Pi touchscreens, keyboard-only
                navigation, and outdoor visibility.
              </p>
              <div className="mt-3 space-y-2">
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 space-y-2">
                  <div className="text-xs font-medium text-slate-100">Interface Text Size</div>
                  <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Control Center text size">
                    {(
                      [
                        ['normal', '100%'],
                        ['large', '112.5%'],
                        ['xlarge', '125%'],
                      ] as const
                    ).map(([scale, label]) => (
                      <button
                        key={scale}
                        type="button"
                        aria-pressed={a11yPrefs.textScale === scale}
                        onClick={() => onUpdateA11yPrefs((prev) => ({ ...prev, textScale: scale }))}
                        className={`rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition-colors ${
                          a11yPrefs.textScale === scale
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {(
                  [
                    [
                      'largeTouch',
                      'Large-Touch Layout',
                      'Enables larger tap targets and touch quick-dock ergonomics.',
                    ],
                    [
                      'highContrast',
                      'Readable High-Contrast Mode',
                      'Boosts foreground/border contrast for bright field light or low vision.',
                    ],
                    [
                      'reducedMotion',
                      'Reduced-Motion Mode',
                      'Disables non-essential animations and transitions across all tabs.',
                    ],
                    [
                      'readableSpacing',
                      'Enhanced Readability Spacing',
                      'Increases letter, word, and line spacing across panels for easier scanning.',
                    ],
                    [
                      'strongFocus',
                      'Always-Visible Strong Focus Rings',
                      'Displays a 3px high-visibility keyboard focus outline on every control.',
                    ],
                    [
                      'screenReaderAnnouncements',
                      'Screen-Reader Live Announcements',
                      'Announces workspace changes, tool launches, and settings via ARIA live regions.',
                    ],
                    [
                      'optInLocalDiagnostics',
                      'Opt-In Local-First Diagnostics',
                      'Keeps diagnostic summaries strictly on this machine for Copy Diagnostics; never sends cloud analytics.',
                    ],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                  >
                    <div>
                      <div className="text-xs font-medium text-slate-100">{title}</div>
                      <div className="text-[11px] text-slate-400">{desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={a11yPrefs[key]}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        onUpdateA11yPrefs((prev) => ({ ...prev, [key]: checked }));
                      }}
                      className="h-4 w-4 accent-emerald-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Troubleshooting & Quick Repair */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Guided Troubleshooting &amp; Diagnostic Bundle
                </h2>
                <button
                  type="button"
                  onClick={() => void runVerification()}
                  className="font-mono text-xs text-emerald-400 hover:underline"
                >
                  Run Check Now
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-300">{aiExplanation.plainSummary}</p>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
                {aiExplanation.findings.map((finding, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <span>{finding}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setSubTab('integrity')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Inspect Release Integrity
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('ai-evidence')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Open Guided Repair Plan
                </button>
                <button
                  type="button"
                  onClick={() => void onCopyDiagnostics()}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                >
                  Copy Redacted Diagnostics
                </button>
              </div>
            </div>
          </div>

          {/* Hardware & Companion Access Compatibility Matrix */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-sm font-semibold text-white">
              Raspberry Pi 5 OS, Android APK &amp; Browser Access Matrix
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              PlatyPi OS targets Raspberry Pi 5 exclusively (microSD, USB 3 SSD, or PCIe NVMe) with
              our maintained Android APK and zero-install browser access over Wi-Fi Hotspot or USB-C
              Ethernet Gadget mode.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 font-mono text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Target Platform</th>
                    <th className="py-2 pr-3">Deployment</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Local AI Backend</th>
                    <th className="py-2 pr-3">Supported Hardware</th>
                    <th className="py-2">Interface Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {OS_COMPATIBILITY_MATRIX.map((row) => (
                    <tr key={row.variant}>
                      <td className="py-2.5 pr-3 font-medium text-white">{row.variant}</td>
                      <td className="py-2.5 pr-3 font-mono text-emerald-300">{row.runOffUsb}</td>
                      <td className="py-2.5 pr-3 font-mono text-emerald-300">
                        {row.permanentInstall}
                      </td>
                      <td className="py-2.5 pr-3">{row.localAiSupport}</td>
                      <td className="py-2.5 pr-3 text-slate-400">{row.hardwarePeripherals}</td>
                      <td className="py-2.5 font-mono text-[11px] text-cyan-300">
                        {row.touchProfile}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: RELEASE INTEGRITY & ATOMIC UPDATES ==================== */}
      {subTab === 'integrity' && (
        <div className="space-y-4">
          {/* Signed Manifest Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold text-white">
                    Signed Release Manifest ({manifest?.signatureAlgorithm || 'RSA-SHA256'})
                  </h2>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-400">
                  Version {manifest?.versionName || PLATYPI_OS_VERSION} · Build Code{' '}
                  {manifest?.versionCode ?? '—'} · Built{' '}
                  {manifest?.builtAt ? new Date(manifest.builtAt).toLocaleString() : '—'}
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-500 break-all">
                  Signing Key Fingerprint: {manifest?.signingFingerprint || 'Pending build'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="control-download-pi5-kit"
                  onClick={async () => {
                    setActionFeedback({
                      tone: 'ok',
                      text: 'Packaging flagship Raspberry Pi 5 OS Kit (.zip)...',
                    });
                    const res = await downloadFromEndpoint(
                      '/api/rpi-sd-kit',
                      'PlatyPi-Pi5-OS-Kit.zip',
                      {
                        onProgress: ({ loadedBytes, totalBytes, percent }) => {
                          setActionFeedback({
                            tone: 'ok',
                            text: `Downloading PlatyPi-Pi5-OS-Kit.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
                          });
                        },
                      }
                    );
                    if (res.ok) {
                      const sizeLabel = formatDownloadSize(res.bytes);
                      setActionFeedback({
                        tone: 'ok',
                        text: `Verified valid ZIP archive and saved ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`,
                      });
                    } else {
                      setActionFeedback({ tone: 'warn', text: res.error });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download Pi 5 OS Kit
                </button>
                <button
                  type="button"
                  data-testid="control-download-android-apk"
                  onClick={async () => {
                    setActionFeedback({
                      tone: 'ok',
                      text: 'Packaging verified signed PlatyPi.apk for Android...',
                    });
                    const res = await downloadFromEndpoint(
                      '/api/android-apk?mode=offline-static',
                      'PlatyPi.apk',
                      {
                        onProgress: ({ loadedBytes, totalBytes, percent }) => {
                          setActionFeedback({
                            tone: 'ok',
                            text: `Downloading PlatyPi.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
                          });
                        },
                      }
                    );
                    if (res.ok) {
                      const sizeLabel = formatDownloadSize(res.bytes);
                      setActionFeedback({
                        tone: 'ok',
                        text: `Verified signed APK ready: ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`,
                      });
                    } else {
                      setActionFeedback({ tone: 'warn', text: res.error });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download Android APK
                </button>
                <button
                  type="button"
                  data-testid="control-download-watch-apk"
                  onClick={async () => {
                    setActionFeedback({
                      tone: 'ok',
                      text: 'Packaging verified signed PlatyPi-GalaxyWatch.apk (Wear OS Port 3000 Host)...',
                    });
                    const res = await downloadFromEndpoint(
                      '/api/watch-apk',
                      'PlatyPi-GalaxyWatch.apk',
                      {
                        onProgress: ({ loadedBytes, totalBytes, percent }) => {
                          setActionFeedback({
                            tone: 'ok',
                            text: `Downloading PlatyPi-GalaxyWatch.apk: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
                          });
                        },
                      }
                    );
                    if (res.ok) {
                      const sizeLabel = formatDownloadSize(res.bytes);
                      setActionFeedback({
                        tone: 'ok',
                        text: `Verified signed Watch APK ready: ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`,
                      });
                    } else {
                      setActionFeedback({ tone: 'warn', text: res.error });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/50 bg-teal-500/15 px-3.5 py-2 text-xs font-semibold text-teal-200 hover:bg-teal-500/25 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download Galaxy Watch APK
                </button>
                <button
                  type="button"
                  onClick={() => void runVerification()}
                  disabled={verifyLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
                >
                  <FileCheck2 className="h-4 w-4" />
                  {verifyLoading ? 'Verifying SHA-256…' : 'Verify Installation'}
                </button>
              </div>
            </div>
            <InlineVerifiedSaveLinks
              filenames={[
                'PlatyPi-Pi5-OS-Kit.zip',
                'PlatyPi.apk',
                'PlatyPi-GalaxyWatch.apk',
              ]}
              className="mt-3"
            />

            <div className="mt-3 grid gap-3 border-t border-slate-800 pt-3 sm:grid-cols-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Supported Hardware Targets
                </div>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                  {(manifest?.supportedHardware || PLATYPI_SUPPORTED_HARDWARE).map((hw, i) => (
                    <li key={i}>· {hw}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Manifest Model Compatibility
                </div>
                <div className="mt-1.5 space-y-1 text-xs text-slate-300">
                  {(manifest?.modelCompatibility || []).slice(0, 5).map((mc) => (
                    <div key={mc.id} className="flex justify-between font-mono text-[11px]">
                      <span className="truncate text-slate-200">{mc.label}</span>
                      <span className="shrink-0 tabular-nums text-slate-400">
                        {mc.sizeGb} GB · {mc.minRamGb} GB RAM
                      </span>
                    </div>
                  ))}
                  {(!manifest?.modelCompatibility || manifest.modelCompatibility.length === 0) && (
                    <div className="text-slate-400">
                      6 local GGUF / Whisper models registered in Model Vault catalog.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Verify Installation Results */}
          {verification && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    {verification.overallStatus === 'healthy' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    <h3 className="text-sm font-semibold text-white">
                      Verification Report — {verification.overallStatus.toUpperCase()}
                    </h3>
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                    Signature: {verification.signatureValid ? 'VALID' : 'INVALID'} · Verified{' '}
                    {verification.summary.verified} · Missing {verification.summary.missing} ·
                    Modified {verification.summary.modified} · Outdated{' '}
                    {verification.summary.outdated}
                  </div>
                </div>
                <div className="flex gap-1 font-mono text-[11px]">
                  {(['all', 'verified', 'missing', 'modified', 'outdated'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setVerifyFilter(f)}
                      className={`rounded px-2 py-1 capitalize ${
                        verifyFilter === f
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 max-h-72 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 font-mono text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Component</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Detail / Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredVerifyItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 font-mono text-slate-100">{item.name}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] uppercase text-slate-400">
                          {item.category}
                        </td>
                        <td
                          className={`py-2 pr-3 font-mono uppercase ${
                            item.status === 'verified'
                              ? 'text-emerald-400'
                              : item.status === 'modified'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {item.status}
                        </td>
                        <td className="py-2 text-slate-300">{item.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Atomic Updates with Rollback */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Atomic Updates &amp; Instant Rollback
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Stages and validates signed release hashes before switching active slots. Roll
                  back to the previous verified snapshot at any time (works inside Safe Mode).
                </p>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs">
                <span className="text-slate-400">Channel:</span>
                {(['stable', 'beta'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    disabled={updateBusy}
                    onClick={() => void executeAtomicUpdate('set-channel', ch)}
                    className={`rounded px-2.5 py-1 capitalize ${
                      (updateState?.channel || 'stable') === ch
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3 font-mono text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase text-slate-400">Active Slot</div>
                <div className="mt-1 text-emerald-300">
                  {updateState?.activeRelease?.versionName || manifest?.versionName || '1.1.0'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Phase: {updateState?.phase || 'idle'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase text-slate-400">Staged &amp; Validated</div>
                <div className="mt-1 text-cyan-300">
                  {updateState?.stagedRelease?.versionName || 'None staged'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {updateState?.stagedRelease
                    ? `${updateState.stagedRelease.artifactCount} artifacts verified`
                    : 'Run Stage & Validate first'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase text-slate-400">Rollback Snapshot</div>
                <div className="mt-1 text-slate-200">
                  {updateState?.previousRelease?.versionName || 'No prior snapshot'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {updateState?.previousRelease ? 'Ready for 1-click rollback' : 'Created on commit'}
                </div>
              </div>
            </div>

            {updateState?.lastMessage && (
              <p className="mt-2.5 font-mono text-xs text-slate-300">
                Status: {updateState.lastMessage}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={updateBusy}
                onClick={() =>
                  runGuardedAction({
                    permission: 'filesystemWrites',
                    isRecoveryAction: true,
                    confirmation: {
                      title: 'Stage & Validate Release Update',
                      actionKindLabel: 'Filesystem Write',
                      summary:
                        'Copies the current signed release manifest into .platypi-updates/staged/ and validates RSA-SHA256 + every package hash before switching.',
                      expectedImpact:
                        'Writes staging metadata to .platypi-updates/. Active version remains untouched.',
                      reversible: true,
                      rollbackHint: 'Staging never alters the active release slot.',
                      confirmLabel: 'Stage & Validate',
                      onConfirm: () => executeAtomicUpdate('stage', updateState?.channel || 'stable'),
                    },
                  })
                }
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
              >
                1. Stage &amp; Validate Release
              </button>

              <button
                type="button"
                disabled={updateBusy || !updateState?.stagedRelease}
                onClick={() =>
                  runGuardedAction({
                    permission: 'filesystemWrites',
                    isRecoveryAction: true,
                    confirmation: {
                      title: 'Commit Validated Release Slot',
                      actionKindLabel: 'System Configuration Change',
                      summary:
                        'Atomically promotes the validated staged release to active and saves the current release as your rollback snapshot.',
                      expectedImpact: 'Switches active release pointer after checksum validation.',
                      reversible: true,
                      rollbackHint: 'Click "Roll Back to Previous" anytime to restore the prior slot.',
                      confirmLabel: 'Switch to Validated Release',
                      onConfirm: () => executeAtomicUpdate('commit'),
                    },
                  })
                }
                className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                2. Switch to Validated Release
              </button>

              <button
                type="button"
                disabled={updateBusy || !updateState?.previousRelease}
                onClick={() =>
                  runGuardedAction({
                    permission: 'filesystemWrites',
                    isRecoveryAction: true,
                    confirmation: {
                      title: 'Roll Back to Previous Verified Release',
                      actionKindLabel: 'System Configuration Change',
                      summary:
                        'Restores the previous verified release snapshot immediately without wiping captures or user notes.',
                      expectedImpact: 'Reverts active release slot to the previous verified snapshot.',
                      reversible: true,
                      rollbackHint: 'You can stage and switch forward again anytime.',
                      confirmLabel: 'Roll Back Now',
                      onConfirm: () => executeAtomicUpdate('rollback'),
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Roll Back to Previous
              </button>
            </div>
          </div>

          {/* Signed Release Artifacts Table */}
          {manifest?.artifacts && manifest.artifacts.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Signed Release Files ({manifest.artifacts.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Every artifact below is hashed with SHA-256 inside the RSA-signed release manifest.
                  </p>
                </div>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 font-mono text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">File</th>
                      <th className="py-2 pr-3">Target</th>
                      <th className="py-2 pr-3">Size</th>
                      <th className="py-2 pr-3">SHA-256</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {manifest.artifacts.map((art) => (
                      <tr key={art.filename}>
                        <td className="py-2 pr-3 text-slate-100">{art.filename}</td>
                        <td className="py-2 pr-3 text-slate-400">{art.os}</td>
                        <td className="py-2 pr-3 tabular-nums text-slate-300">
                          {formatDownloadSize(art.bytes) || `${art.bytes} B`}
                        </td>
                        <td className="py-2 pr-3 text-[11px] text-slate-400">
                          {art.sha256 ? `${art.sha256.slice(0, 16)}…` : '—'}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              setActionFeedback({
                                tone: 'ok',
                                text: `Downloading ${art.filename} via authenticated chunked transfer...`,
                              });
                              const res = await downloadFromEndpoint(
                                `/api/release/file/${encodeURIComponent(art.filename)}`,
                                art.filename,
                                {
                                  onProgress: ({ loadedBytes, totalBytes, percent }) => {
                                    if (totalBytes > 4 * 1024 * 1024) {
                                      setActionFeedback({
                                        tone: 'ok',
                                        text: `Downloading ${art.filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`,
                                      });
                                    }
                                  },
                                }
                              );
                              if (res.ok) {
                                const sizeLabel = formatDownloadSize(res.bytes);
                                setActionFeedback({
                                  tone: 'ok',
                                  text: `Verified and saved ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}.`,
                                });
                              } else {
                                setActionFeedback({ tone: 'warn', text: res.error });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 font-sans text-[11px] font-medium text-emerald-300 hover:bg-slate-700 whitespace-nowrap"
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: MODEL VAULT & STORAGE PLANNER ==================== */}
      {subTab === 'vault' && (
        <div className="space-y-4">
          {/* Curated Profiles */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {CURATED_OFFLINE_PROFILES.map((prof) => {
              const active = selectedProfile === prof.id;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => applyProfilePreset(prof.id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{prof.name}</span>
                    <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                      {prof.recommendedDriveGb} GB+
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{prof.audience}</div>
                  <p className="mt-1.5 text-xs text-slate-300">{prof.summary}</p>
                </button>
              );
            })}
          </div>

          {/* Storage Planner + Unified Script Download */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Storage Planner &amp; Unified Model Vault Script
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Replaces scattered model download scripts with one cross-platform{' '}
                  <code className="text-cyan-300">platypi-vault.sh</code> (resume via{' '}
                  <code className="text-slate-300">curl -C -</code>, SHA-256 verification, import
                  from another drive, cleanup).
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const endpoint = `/api/models/vault/script?models=${encodeURIComponent(plannerModels.join(','))}`;
                  setActionFeedback({ tone: 'ok', text: 'Downloading platypi-vault.sh...' });
                  const res = await downloadFromEndpoint(endpoint, 'platypi-vault.sh');
                  setActionFeedback(
                    res.ok
                      ? { tone: 'ok', text: `Saved ${res.filename} for ${plannerModels.length} model(s).` }
                      : { tone: 'warn', text: res.error }
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Download platypi-vault.sh ({plannerModels.length} models)
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Drive Capacity:</span>
              {[16, 32, 64, 128, 256].map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => setVaultDriveGb(gb)}
                  className={`rounded px-2.5 py-1 font-mono tabular-nums ${
                    vaultDriveGb === gb
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {gb} GB
                </button>
              ))}
              <span className="ml-auto font-mono tabular-nums text-slate-300">
                Required {storagePlan.totalRequiredGb.toFixed(2)} GB · Free{' '}
                <span
                  className={
                    !storagePlan.fitsOnDrive
                      ? 'text-rose-400'
                      : storagePlan.lowStorageWarning
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }
                >
                  {storagePlan.projectedFreeGb.toFixed(2)} GB
                </span>
              </span>
            </div>

            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full ${
                  !storagePlan.fitsOnDrive
                    ? 'bg-rose-500'
                    : storagePlan.lowStorageWarning
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((storagePlan.totalRequiredGb / Math.max(1, vaultDriveGb)) * 100)
                  )}%`,
                }}
              />
            </div>

            <p className="mt-2 text-xs text-slate-300">{storagePlan.recommendation}</p>

            {/* Model selection checkboxes */}
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {VAULT_MODEL_CATALOG.map((m) => {
                const selected = plannerModels.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 text-xs ${
                      selected
                        ? 'border-cyan-500/50 bg-cyan-500/10'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium text-white">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() =>
                            setPlannerModels((prev) =>
                              prev.includes(m.id)
                                ? prev.filter((x) => x !== m.id)
                                : [...prev, m.id]
                            )
                          }
                          className="accent-cyan-400"
                        />
                        {m.name}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-cyan-300">
                        {m.sizeGb.toFixed(2)} GB
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{m.role}</p>
                    <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                      Min {m.minRamGb} GB RAM · {m.latencyTier} latency
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Optional Packs */}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
              {OPTIONAL_OFFLINE_PACKS.map((pk) => {
                const active = plannerPacks.includes(pk.id);
                return (
                  <label
                    key={pk.id}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-200"
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() =>
                        setPlannerPacks((prev) =>
                          prev.includes(pk.id)
                            ? prev.filter((x) => x !== pk.id)
                            : [...prev, pk.id]
                        )
                      }
                      className="accent-emerald-400"
                    />
                    <span>{pk.label}</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {pk.sizeGb.toFixed(2)} GB
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Local Vault Files & Drive Import */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">Installed Models on Disk</h3>
                  <div className="font-mono text-[11px] text-slate-400">
                    {vaultState?.modelsDir || 'models/'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runGuardedAction({
                      permission: 'filesystemWrites',
                      isRecoveryAction: true,
                      confirmation: {
                        title: 'Clean Incomplete .part Model Downloads',
                        actionKindLabel: 'Filesystem Write',
                        summary: 'Deletes unfinished *.part model files inside models/ to reclaim disk space.',
                        expectedImpact: 'Removes only incomplete .part files; completed .gguf/.bin models are preserved.',
                        reversible: true,
                        rollbackHint: 'Run ./platypi-vault.sh sync to resume any download later.',
                        confirmLabel: 'Clean Partials',
                        onConfirm: () => executeVaultAction('clean-partial'),
                      },
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                >
                  Clean .part ({vaultState?.partialFiles.length || 0})
                </button>
              </div>

              {vaultState && vaultState.installedFiles.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {vaultState.installedFiles.map((file) => (
                    <div
                      key={file.filename}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono text-slate-100">{file.filename}</div>
                        <div className="font-mono text-[11px] tabular-nums text-slate-400">
                          {file.sizeGb} GB ·{' '}
                          {file.sha256Prefix ? `SHA-256 ${file.sha256Prefix}…` : 'Not hashed yet'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void executeVaultAction('verify', { filename: file.filename })
                          }
                          className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/25"
                        >
                          Verify SHA-256
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runGuardedAction({
                              permission: 'filesystemWrites',
                              confirmation: {
                                title: `Delete Local Model ${file.filename}`,
                                actionKindLabel: 'Filesystem Write',
                                summary: `Permanently removes ${file.filename} (${file.sizeGb} GB) from your local models/ vault.`,
                                expectedImpact: `Frees ${file.sizeGb} GB on disk. Offline AI profiles referencing this file will fall back to smaller models.`,
                                reversible: false,
                                rollbackHint: 'Re-download anytime via ./platypi-vault.sh sync.',
                                confirmLabel: 'Delete Model File',
                                onConfirm: () =>
                                  executeVaultAction('delete', { filename: file.filename }),
                              },
                            })
                          }
                          className="rounded border border-rose-500/40 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                          aria-label={`Delete ${file.filename}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
                  {vaultState?.note ||
                    'No local .gguf or .bin model weights found in models/ yet. Download platypi-vault.sh above or import an existing model from another drive.'}
                </div>
              )}
            </div>

            {/* Import Model from Another Drive */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2">
                <FolderInput className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  Import Model From Another Drive (Offline Copy)
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Already downloaded a GGUF file on another USB stick, NAS, or workstation? Copy it
                atomically into PlatyPi&apos;s <code className="text-slate-200">models/</code> folder
                without re-downloading from the internet.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={importPath}
                  onChange={(e) => setImportPath(e.target.value)}
                  placeholder="/media/usb/gemma-4-E4B-it-Q4_K_M.gguf or E:\models\..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!importPath.trim()}
                  onClick={() =>
                    runGuardedAction({
                      permission: 'filesystemWrites',
                      confirmation: {
                        title: 'Import Model File into Vault',
                        actionKindLabel: 'Filesystem Write',
                        summary: `Atomically copies "${importPath.trim()}" into models/ via a temporary .part file and renames only on completion.`,
                        expectedImpact: 'Copies the model file into PlatyPi models/ without modifying the source drive.',
                        reversible: true,
                        rollbackHint: 'Delete the imported copy from Model Vault anytime.',
                        confirmLabel: 'Import Model',
                        onConfirm: () =>
                          executeVaultAction('import-local', { sourcePath: importPath.trim() }),
                      },
                    })
                  }
                  className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  Import
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: SECURITY, PERMISSIONS & SAFE MODE ==================== */}
      {subTab === 'security' && (
        <div className="space-y-4">
          {/* Gotchi Boot Splash, Desktop Lock & Persistent Memory Card */}
          <div
            data-testid="desktop-boot-security-settings-card"
            className="rounded-xl border border-[#1E293B] bg-[#0F141B] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#5EEAD4]">
                  PlatyPi OS Desktop Startup &amp; Lock
                </div>
                <h2 className="text-sm font-semibold text-white mt-0.5">
                  Gotchi Boot Splash, Passphrase Lock &amp; Persistent Memory
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  Control the animated Platygotchi boot screen, optional PBKDF2 passphrase lock,
                  auto-lock idle timer, and whether workspace data persists across reboots.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onReplayBootSplash && (
                  <button
                    type="button"
                    onClick={onReplayBootSplash}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#24303D] bg-[#161E28] hover:bg-[#1F2B39] text-xs font-semibold text-[#5EEAD4] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replay Boot Splash</span>
                  </button>
                )}
                {desktopSecurity.passwordProtectEnabled && onLockDesktopNow && (
                  <button
                    type="button"
                    onClick={onLockDesktopNow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:opacity-90 text-xs font-semibold text-[#042F2E] whitespace-nowrap shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lock Desktop Now</span>
                  </button>
                )}
              </div>
            </div>

            {/* Boot Splash & Persistent Memory Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-[#1E293B] bg-[#090D12] p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopSecurity.bootSplashEnabled}
                    onChange={(e) =>
                      onUpdateDesktopSecurity?.({
                        ...desktopSecurity,
                        bootSplashEnabled: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-[#14B8A6]"
                  />
                  <div>
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      <span>Animated Gotchi Boot Splash on Startup</span>
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      Displays the animated anime cyberpunk Platygotchi boot loader when booting
                      PlatyPi OS.
                    </div>
                  </div>
                </label>

                {desktopSecurity.bootSplashEnabled && (
                  <div className="space-y-2 pt-2 border-t border-[#1E293B]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-400 mr-1">Theme:</span>
                      {(
                        [
                          ['cyber-rain', 'Cyber Rain'],
                          ['holo-bill', 'Holo Bill'],
                          ['arcade-grid', 'Arcade Grid'],
                        ] as Array<[BootSplashTheme, string]>
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            onUpdateDesktopSecurity?.({ ...desktopSecurity, bootSplashTheme: id })
                          }
                          className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                            desktopSecurity.bootSplashTheme === id
                              ? 'bg-[#14B8A6] text-[#042F2E]'
                              : 'bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-400 mr-1">Duration:</span>
                      {(
                        [
                          [1600, 'Quick (1.6s)'],
                          [2800, 'Standard (2.8s)'],
                          [4500, 'Extended (4.5s)'],
                        ] as Array<[number, string]>
                      ).map(([ms, label]) => (
                        <button
                          key={ms}
                          type="button"
                          onClick={() =>
                            onUpdateDesktopSecurity?.({
                              ...desktopSecurity,
                              bootSplashDurationMs: ms,
                            })
                          }
                          className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                            Math.abs(desktopSecurity.bootSplashDurationMs - ms) < 400
                              ? 'bg-[#1E293B] text-[#5EEAD4] border border-[#14B8A6]/60'
                              : 'bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[#1E293B] bg-[#090D12] p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopSecurity.persistentMemoryEnabled}
                    onChange={(e) => {
                      const nextVal = e.target.checked;
                      if (onToggleSessionPersistentMemory) {
                        onToggleSessionPersistentMemory(nextVal);
                      } else {
                        onUpdateDesktopSecurity?.({
                          ...desktopSecurity,
                          persistentMemoryEnabled: nextVal,
                        });
                      }
                      setBootSecurityMsg({
                        tone: 'ok',
                        text: nextVal
                          ? 'Persistent Memory enabled: workspace state, captures, and companion progress will save locally.'
                          : 'Ephemeral RAM Mode active: new edits remain strictly in memory until wiped on exit.',
                      });
                    }}
                    className="mt-0.5 accent-[#14B8A6]"
                  />
                  <div>
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      <span>
                        Persistent Memory:{' '}
                        {desktopSecurity.persistentMemoryEnabled
                          ? 'ON (Save Locally)'
                          : 'OFF (Ephemeral RAM)'}
                      </span>
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      Turn off for volatile field sessions where captures, Gotchi XP, and notes
                      must not be written to persistent browser storage.
                    </div>
                  </div>
                </label>

                {onWipePersistentMemory && (
                  <div className="pt-2 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-400">
                      Purge saved browser workspace &amp; caches:
                    </span>
                    {confirmWipeSavedArmed ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onWipePersistentMemory();
                            setConfirmWipeSavedArmed(false);
                            setBootSecurityMsg({
                              tone: 'ok',
                              text: 'Wiped all saved workspace data and reset PlatyPi OS memory.',
                            });
                          }}
                          className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold whitespace-nowrap"
                        >
                          Confirm Wipe Data
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmWipeSavedArmed(false)}
                          className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:text-white whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmWipeSavedArmed(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-rose-500/40 text-rose-200 hover:bg-rose-950/40 font-medium whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Wipe Saved Data</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Passphrase Lock Configuration */}
            <div className="rounded-lg border border-[#1E293B] bg-[#090D12] p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  {desktopSecurity.passwordProtectEnabled ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  )}
                  <span>
                    Optional Desktop Passphrase Lock:{' '}
                    {desktopSecurity.passwordProtectEnabled
                      ? 'ARMED (PBKDF2-SHA256)'
                      : 'DISABLED (Direct Boot)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-400">Auto-lock idle:</span>
                  {([0, 5, 15, 30] as AutoLockMinutes[]).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        onUpdateDesktopSecurity?.({ ...desktopSecurity, autoLockMinutes: mins })
                      }
                      className={`px-2 py-1 rounded font-mono text-[11px] transition-colors whitespace-nowrap ${
                        desktopSecurity.autoLockMinutes === mins
                          ? 'bg-[#14B8A6] text-[#042F2E] font-semibold'
                          : 'bg-[#11161D] border border-[#24303D] text-slate-300 hover:text-white'
                      }`}
                    >
                      {mins === 0 ? 'Never' : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                {desktopSecurity.passwordProtectEnabled && (
                  <div className="md:col-span-3 relative">
                    <input
                      type={showPassFields ? 'text' : 'password'}
                      value={currentPassphrase}
                      onChange={(e) => setCurrentPassphrase(e.target.value)}
                      placeholder="Current passphrase..."
                      aria-label="Current desktop passphrase"
                      className="w-full bg-[#11161D] border border-[#24303D] rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                )}
                <div
                  className={`${desktopSecurity.passwordProtectEnabled ? 'md:col-span-3' : 'md:col-span-4'} relative`}
                >
                  <input
                    type={showPassFields ? 'text' : 'password'}
                    value={newPassphrase}
                    onChange={(e) => setNewPassphrase(e.target.value)}
                    placeholder="New passphrase (min 6 chars)..."
                    aria-label="New desktop passphrase"
                    className="w-full bg-[#11161D] border border-[#24303D] rounded-lg px-3 py-2 pr-8 text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassFields((v) => !v)}
                    aria-label={showPassFields ? 'Hide passphrase' : 'Show passphrase'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className={desktopSecurity.passwordProtectEnabled ? 'md:col-span-3' : 'md:col-span-4'}>
                  <input
                    type={showPassFields ? 'text' : 'password'}
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Confirm passphrase..."
                    aria-label="Confirm desktop passphrase"
                    className="w-full bg-[#11161D] border border-[#24303D] rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500"
                  />
                </div>
                <div className={desktopSecurity.passwordProtectEnabled ? 'md:col-span-3' : 'md:col-span-4'}>
                  <input
                    type="text"
                    value={draftHint}
                    onChange={(e) => setDraftHint(e.target.value)}
                    placeholder="Hint (optional, non-sensitive)"
                    aria-label="Passphrase hint"
                    className="w-full bg-[#11161D] border border-[#24303D] rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={passSaving || newPassphrase.length === 0}
                    onClick={async () => {
                      setBootSecurityMsg(null);
                      if (desktopSecurity.passwordProtectEnabled) {
                        const verified = await verifyDesktopPassphrase(
                          currentPassphrase,
                          desktopSecurity
                        );
                        if (!verified) {
                          setBootSecurityMsg({
                            tone: 'err',
                            text: 'Current passphrase did not match.',
                          });
                          return;
                        }
                      }
                      const check = validateNewPassphrase(newPassphrase);
                      if (!check.valid) {
                        setBootSecurityMsg({
                          tone: 'err',
                          text: check.error || 'Invalid passphrase.',
                        });
                        return;
                      }
                      if (newPassphrase !== confirmPassphrase) {
                        setBootSecurityMsg({
                          tone: 'err',
                          text: 'New passphrase and confirmation do not match.',
                        });
                        return;
                      }
                      setPassSaving(true);
                      try {
                        const { hashHex, saltHex, iterations } =
                          await hashDesktopPassphrase(newPassphrase);
                        onUpdateDesktopSecurity?.({
                          ...desktopSecurity,
                          passwordProtectEnabled: true,
                          passwordHashHex: hashHex,
                          passwordSaltHex: saltHex,
                          passwordIterations: iterations,
                          passwordHint: draftHint.trim(),
                        });
                        setCurrentPassphrase('');
                        setNewPassphrase('');
                        setConfirmPassphrase('');
                        setBootSecurityMsg({
                          tone: 'ok',
                          text: 'Desktop passphrase lock updated using salted PBKDF2-HMAC-SHA256.',
                        });
                      } finally {
                        setPassSaving(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17202B] hover:bg-[#1E293B] border border-[#24303D] font-semibold text-[#5EEAD4] disabled:opacity-45 whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {passSaving
                        ? 'Securing...'
                        : desktopSecurity.passwordProtectEnabled
                          ? 'Update Passphrase Lock'
                          : 'Enable Passphrase Lock'}
                    </span>
                  </button>

                  {desktopSecurity.passwordProtectEnabled && (
                    <button
                      type="button"
                      disabled={passSaving}
                      onClick={async () => {
                        setBootSecurityMsg(null);
                        const verified = await verifyDesktopPassphrase(
                          currentPassphrase,
                          desktopSecurity
                        );
                        if (!verified) {
                          setBootSecurityMsg({
                            tone: 'err',
                            text: 'Enter your current passphrase above before removing the lock.',
                          });
                          return;
                        }
                        onUpdateDesktopSecurity?.({
                          ...desktopSecurity,
                          passwordProtectEnabled: false,
                          passwordHashHex: null,
                          passwordSaltHex: null,
                          passwordHint: '',
                        });
                        setCurrentPassphrase('');
                        setNewPassphrase('');
                        setConfirmPassphrase('');
                        setDraftHint('');
                        setBootSecurityMsg({
                          tone: 'ok',
                          text: 'Desktop passphrase lock removed. PlatyPi OS will boot directly to desktop.',
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-200 hover:bg-rose-950/40 font-semibold whitespace-nowrap"
                    >
                      Remove Lock
                    </button>
                  )}
                </div>

                {bootSecurityMsg && (
                  <span
                    className={`flex items-center gap-1.5 text-[11px] ${
                      bootSecurityMsg.tone === 'ok' ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {bootSecurityMsg.tone === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{bootSecurityMsg.text}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Offline-First Passphrase-Encrypted Local Snapshot Card */}
          <div
            data-testid="encrypted-snapshot-card"
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-teal-300" aria-hidden="true" />
                  <span>Encrypted Offline Workspace Snapshots</span>
                </h4>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                  Export your entire PlatyPi workspace (companions, vitals, captures, CTF progress, and themes) as a locally encrypted <code className="text-teal-300">.platypi.enc.json</code> file sealed with AES-256-GCM. No cloud account required.
                </p>
              </div>
              <span className="font-mono text-[11px] text-teal-300">
                AES-256-GCM · PBKDF2 100k
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 relative">
                <label
                  htmlFor="encrypted-snapshot-passphrase"
                  className="block text-[11px] text-slate-300 mb-1"
                >
                  Snapshot Passphrase (min 6 chars)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="encrypted-snapshot-passphrase"
                    data-testid="encrypted-snapshot-passphrase-input"
                    type={showSnapshotPassphrase ? 'text' : 'password'}
                    value={snapshotPassphrase}
                    onChange={(e) => {
                      setSnapshotPassphrase(e.target.value);
                      if (snapshotMsg) setSnapshotMsg(null);
                    }}
                    placeholder="Enter passphrase to seal or unlock snapshot"
                    className="w-full min-h-[44px] bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-lg px-3 py-2 pr-10 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-touch-exempt="true"
                    onClick={() => setShowSnapshotPassphrase((v) => !v)}
                    aria-label={showSnapshotPassphrase ? 'Hide snapshot passphrase' : 'Show snapshot passphrase'}
                    className="absolute right-2 p-1.5 text-slate-400 hover:text-white"
                  >
                    {showSnapshotPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="encrypted-snapshot-file"
                  className="block text-[11px] text-slate-300 mb-1"
                >
                  Restore File (.platypi.enc.json)
                </label>
                <label
                  htmlFor="encrypted-snapshot-file"
                  className="flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-lg border border-slate-700 hover:border-teal-400/70 bg-slate-950 text-xs text-slate-300 cursor-pointer truncate"
                >
                  <FolderInput className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {snapshotFileName || 'Choose encrypted snapshot...'}
                  </span>
                </label>
                <input
                  id="encrypted-snapshot-file"
                  type="file"
                  accept=".json,.enc.json"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const text = await file.text();
                      setSnapshotFileText(text);
                      setSnapshotFileName(file.name);
                      setSnapshotMsg({
                        tone: 'ok',
                        text: `Loaded "${file.name}". Enter its passphrase and click Restore.`,
                      });
                    } catch {
                      setSnapshotMsg({
                        tone: 'err',
                        text: 'Could not read the selected snapshot file.',
                      });
                    }
                  }}
                />
              </div>

              <div className="md:col-span-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="btn-export-encrypted-snapshot"
                  disabled={snapshotBusy || !onGetWorkspaceSnapshotJson}
                  onClick={async () => {
                    setSnapshotMsg(null);
                    const check = validateNewPassphrase(snapshotPassphrase);
                    if (!check.valid) {
                      setSnapshotMsg({
                        tone: 'err',
                        text: check.error || 'Enter a passphrase (at least 6 characters).',
                      });
                      return;
                    }
                    if (!onGetWorkspaceSnapshotJson) return;
                    setSnapshotBusy(true);
                    try {
                      const rawJson = onGetWorkspaceSnapshotJson();
                      const envelope = await encryptWorkspaceSnapshot(rawJson, snapshotPassphrase);
                      const dateStamp = new Date().toISOString().slice(0, 10);
                      const fileName = `platypi-snapshot-${dateStamp}.platypi.enc.json`;
                      downloadTextFile(
                        JSON.stringify(envelope, null, 2),
                        fileName,
                        'application/json;charset=utf-8'
                      );
                      setSnapshotMsg({
                        tone: 'ok',
                        text: `Encrypted snapshot saved as ${fileName}. Store it somewhere safe offline.`,
                      });
                    } catch (err) {
                      setSnapshotMsg({
                        tone: 'err',
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Failed to encrypt workspace snapshot.',
                      });
                    } finally {
                      setSnapshotBusy(false);
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{snapshotBusy ? 'Working...' : 'Export'}</span>
                </button>

                <button
                  type="button"
                  data-testid="btn-restore-encrypted-snapshot"
                  disabled={snapshotBusy || !snapshotFileText || !onApplyWorkspaceSnapshot}
                  onClick={async () => {
                    setSnapshotMsg(null);
                    if (!snapshotFileText || !onApplyWorkspaceSnapshot) return;
                    if (snapshotPassphrase.length === 0) {
                      setSnapshotMsg({
                        tone: 'err',
                        text: 'Enter the passphrase used to encrypt this snapshot file.',
                      });
                      return;
                    }
                    setSnapshotBusy(true);
                    try {
                      const dec = await decryptWorkspaceSnapshot(snapshotFileText, snapshotPassphrase);
                      if (!dec.ok) {
                        setSnapshotMsg({ tone: 'err', text: dec.error });
                        return;
                      }
                      const parsed = parseWorkspaceBackup(dec.plaintextJson);
                      if (!parsed.ok) {
                        setSnapshotMsg({
                          tone: 'err',
                          text: `Decrypted, but backup structure was invalid: ${parsed.error}`,
                        });
                        return;
                      }
                      onApplyWorkspaceSnapshot(parsed.data);
                      setSnapshotPassphrase('');
                      setSnapshotFileText(null);
                      setSnapshotFileName('');
                      setSnapshotMsg({
                        tone: 'ok',
                        text: 'Encrypted snapshot verified and restored into your workspace.',
                      });
                    } finally {
                      setSnapshotBusy(false);
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-xs disabled:opacity-50 whitespace-nowrap"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Restore</span>
                </button>
              </div>
            </div>

            {snapshotMsg && (
              <div
                role={snapshotMsg.tone === 'err' ? 'alert' : 'status'}
                className={`flex items-center gap-2 text-xs rounded-lg px-3 py-2 border ${
                  snapshotMsg.tone === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                }`}
              >
                {snapshotMsg.tone === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{snapshotMsg.text}</span>
              </div>
            )}
          </div>

          {/* Safe / Recovery Mode Card */}
          <div
            className={`rounded-xl border p-4 ${
              safeMode
                ? 'border-amber-500/60 bg-amber-500/10'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert
                  className={`mt-0.5 h-5 w-5 ${safeMode ? 'text-amber-300' : 'text-slate-400'}`}
                />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Safe / Recovery Mode {safeMode ? '— ACTIVE' : '— OFF'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Pauses continuous background scans, radio probes, and optional external services
                    so you can safely inspect logs, verify installation hashes, and roll back updates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleSafeMode(!safeMode);
                  appendLog(
                    !safeMode
                      ? 'Entered Safe / Recovery Mode: paused background scans and restricted optional actions.'
                      : 'Exited Safe / Recovery Mode: normal workspace permissions restored.'
                  );
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  safeMode
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'border border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                }`}
              >
                {safeMode ? 'Exit Safe Mode' : 'Enter Safe / Recovery Mode'}
              </button>
            </div>
          </div>

          {/* Permission Center */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Permission Center</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Control what PlatyPi is allowed to access on this host or network. Read-only
                  informational views always remain accessible.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onEnableFullToolAccess && (
                  <button
                    type="button"
                    onClick={onEnableFullToolAccess}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Enable Full Tool Access (6/6)
                  </button>
                )}
                {onOpenToolsHub && (
                  <button
                    type="button"
                    onClick={() => onOpenToolsHub('tools')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                  >
                    <Wrench className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    Open All Tools Hub
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
                  <input
                    type="checkbox"
                    checked={permissionPolicy.requireConfirmForMutations}
                    onChange={(e) =>
                      onUpdatePermissions({
                        ...permissionPolicy,
                        requireConfirmForMutations: e.target.checked,
                      })
                    }
                    className="accent-emerald-400"
                  />
                  <span>Confirm system / network actions</span>
                </label>
              </div>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {PERMISSION_SPECS.map((spec) => {
                const enabled = permissionPolicy[spec.key];
                const pausedBySafeMode = safeMode && !spec.safeModeAllowed;
                return (
                  <label
                    key={spec.key}
                    className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{spec.label}</span>
                        <span className="font-mono text-[10px] uppercase text-slate-400">
                          · {spec.riskLevel}
                          {pausedBySafeMode ? ' · paused in safe mode' : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{spec.scope}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => {
                        onUpdatePermissions({ ...permissionPolicy, [spec.key]: e.target.checked });
                        appendLog(
                          `Permission "${spec.label}" set to ${e.target.checked ? 'ENABLED' : 'DISABLED'}.`
                        );
                      }}
                      className="mt-0.5 h-4 w-4 accent-emerald-400"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Provenance & Session Recovery Log */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">
                  Signed Extension &amp; Module Provenance
                </h3>
              </div>
              <div className="mt-3 space-y-2">
                {VERSIONED_MODULE_CONTRACTS.map((mod) => (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-white">
                        {mod.name} <span className="font-mono text-slate-400">v{mod.version}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        Publisher: {mod.publisher} · {mod.signingKeyHint}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[11px] uppercase ${
                        mod.signatureStatus === 'verified-core'
                          ? 'text-emerald-400'
                          : 'text-cyan-300'
                      }`}
                    >
                      {mod.signatureStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="text-sm font-semibold text-white">Recovery &amp; Audit Log</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Inspectable local-only log of verifications, permission changes, and atomic update
                actions during this session.
              </p>
              <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/80 p-3 font-mono text-[11px]">
                {actionLogs.length > 0 ? (
                  actionLogs.map((entry, idx) => (
                    <div key={idx} className="text-slate-300">
                      <span className="text-slate-500">[{entry.time}]</span> {entry.message}
                    </div>
                  ))
                ) : (
                  <div className="text-slate-500">
                    No privileged actions recorded yet in this session.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: USEFUL LOCAL AI & EVIDENCE WORKSPACE ==================== */}
      {subTab === 'ai-evidence' && (
        <div className="space-y-4">
          {/* Explain This Status + Guided Repair Plan */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Explain This Status</h2>
                <span
                  className={`font-mono text-[11px] uppercase ${
                    aiExplanation.severity === 'critical'
                      ? 'text-rose-400'
                      : aiExplanation.severity === 'attention'
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {aiExplanation.severity}
                </span>
              </div>
              <div className="text-base font-medium text-white">{aiExplanation.headline}</div>
              <p className="text-xs leading-relaxed text-slate-300">{aiExplanation.plainSummary}</p>

              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Guided Reversible Repair Plan ({aiExplanation.repairPlan.length} step
                  {aiExplanation.repairPlan.length === 1 ? '' : 's'})
                </div>
                {aiExplanation.repairPlan.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    No repair steps needed — all verified checks passed.
                  </div>
                ) : (
                  aiExplanation.repairPlan.map((stepItem) => {
                    const approved = Boolean(approvedSteps[stepItem.id]);
                    return (
                      <div
                        key={stepItem.id}
                        className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-white">{stepItem.title}</div>
                          <span className="shrink-0 font-mono text-[10px] text-emerald-400">
                            {stepItem.reversible ? 'REVERSIBLE' : 'PERMANENT'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-cyan-300">
                          {stepItem.commandOrAction}
                        </div>
                        <div className="mt-1 text-slate-400">
                          Impact: {stepItem.expectedImpact}
                        </div>
                        <div className="mt-0.5 text-slate-500">
                          Rollback: {stepItem.rollbackHint}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (stepItem.id === 'run-first-verify') {
                                void runVerification();
                              } else if (stepItem.id === 'exit-safe-mode') {
                                onToggleSafeMode(false);
                              } else {
                                setApprovedSteps((prev) => ({
                                  ...prev,
                                  [stepItem.id]: !prev[stepItem.id],
                                }));
                              }
                            }}
                            className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                              approved
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            }`}
                          >
                            {stepItem.id === 'run-first-verify'
                              ? 'Run Read-Only Verification'
                              : approved
                                ? 'Marked Approved'
                                : 'Approve Step'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Auto Model Router + Transparent AI Panel */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Automatic Local Model Router &amp; Transparency Panel
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Picks the smallest adequate local model based on task, host RAM ({availableRamGb} GB),
                privacy setting, and latency target.
              </p>

              <div className="grid gap-2 sm:grid-cols-3 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-slate-400">
                    Task Type
                  </label>
                  <select
                    value={aiTask}
                    onChange={(e) => setAiTask(e.target.value as LocalTaskKind)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="status-explain">Explain Status</option>
                    <option value="log-triage">Log Triage</option>
                    <option value="script-convert">Script Conversion</option>
                    <option value="repair-plan">Guided Repair Plan</option>
                    <option value="deep-forensics">Deep Forensics</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-slate-400">
                    Privacy Mode
                  </label>
                  <select
                    value={aiPrivacy}
                    onChange={(e) => setAiPrivacy(e.target.value as PrivacyPreference)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="strict-local">Strict Local Only</option>
                    <option value="hybrid-redacted">Hybrid (Redacted)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-slate-400">
                    Latency Target
                  </label>
                  <select
                    value={aiLatency}
                    onChange={(e) => setAiLatency(e.target.value as LatencyTarget)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="instant">Instant</option>
                    <option value="balanced">Balanced</option>
                    <option value="thorough">Thorough</option>
                  </select>
                </div>
              </div>

              {/* Transparent AI Provenance Box */}
              <div className="rounded-lg border border-cyan-500/30 bg-slate-950/80 p-3.5 space-y-2 font-mono text-xs">
                <div className="text-[11px] uppercase tracking-wider text-cyan-300">
                  Transparent AI Execution Record
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[10px] text-slate-500">MODEL SELECTED</div>
                    <div className="text-slate-100">{liveRouteDecision.selectedModelName}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">EXECUTION LOCATION</div>
                    <div className="text-emerald-300 uppercase">{liveRouteDecision.location}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">DATA LEFT DEVICE?</div>
                    <div
                      className={
                        liveRouteDecision.dataLeftDevice ? 'text-amber-300' : 'text-emerald-400'
                      }
                    >
                      {liveRouteDecision.dataLeftDevice ? 'YES (Cloud API)' : 'NO — 100% On-Device'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">ESTIMATED LATENCY</div>
                    <div className="text-slate-200">{liveRouteDecision.estimatedLatencyLabel}</div>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">TOOLS USED</div>
                  <div className="text-slate-300">{liveRouteDecision.toolsUsed.join(' · ')}</div>
                </div>
                <p className="font-sans text-xs text-slate-300">{liveRouteDecision.rationale}</p>
              </div>
            </div>
          </div>

          {/* Evidence-Aware Research Workspace */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-sm font-semibold text-white">
              Evidence-Aware Research Workspace
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Separates verified results from working hypotheses with source references, timestamps,
              confidence levels, and operator notes.
            </p>

            <form onSubmit={handleAddEvidence} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={evClass}
                onChange={(e) => setEvClass(e.target.value as EvidenceClassification)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="verified-result">Verified Result</option>
                <option value="hypothesis">Hypothesis</option>
              </select>
              <input
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Observation title"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <input
                type="text"
                value={evSource}
                onChange={(e) => setEvSource(e.target.value)}
                placeholder="Source link or file ref"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <select
                value={evConfidence}
                onChange={(e) => setEvConfidence(e.target.value as 'high' | 'medium' | 'low')}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="high">Confidence: High</option>
                <option value="medium">Confidence: Medium</option>
                <option value="low">Confidence: Low</option>
              </select>
              <input
                type="text"
                value={evDetail}
                onChange={(e) => setEvDetail(e.target.value)}
                placeholder="Finding details or verification evidence"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 sm:col-span-2"
              />
              <input
                type="text"
                value={evUserNote}
                onChange={(e) => setEvUserNote(e.target.value)}
                placeholder="Operator note (optional)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Add Record
              </button>
            </form>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {(['verified-result', 'hypothesis'] as const).map((kind) => {
                const items = evidenceNotes.filter((n) => n.classification === kind);
                return (
                  <div key={kind} className="space-y-2">
                    <div className="font-mono text-xs uppercase tracking-wider text-slate-400">
                      {kind === 'verified-result'
                        ? `Verified Results (${items.length})`
                        : `Hypotheses & Open Checks (${items.length})`}
                    </div>
                    {items.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-white">{note.title}</div>
                          <button
                            type="button"
                            onClick={() =>
                              setEvidenceNotes((prev) => prev.filter((x) => x.id !== note.id))
                            }
                            aria-label={`Remove ${note.title}`}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-slate-300">{note.detail}</p>
                        {note.userNote && (
                          <p className="mt-1 italic text-slate-400">Note: {note.userNote}</p>
                        )}
                        <div className="mt-2 font-mono text-[10px] text-slate-500">
                          Source: {note.sourceRef} · Confidence: {note.confidence.toUpperCase()} ·{' '}
                          {new Date(note.timestamp).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: VERSIONED MODULES & RELEASE NOTES ==================== */}
      {subTab === 'modules' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-sm font-semibold text-white">
              Versioned Module Contracts &amp; Feature Flags
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Each capability exposes an explicit versioned contract so upgrades stay isolated and
              reversible.
            </p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {VERSIONED_MODULE_CONTRACTS.map((mod) => {
                const enabled = featureFlags[mod.featureFlag] ?? mod.enabledByDefault;
                return (
                  <div
                    key={mod.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {mod.name}{' '}
                        <span className="font-mono text-emerald-400">v{mod.version}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {mod.contractApi} · flag: {mod.featureFlag} ·{' '}
                        {mod.safeModeLoaded ? 'Safe-Mode Core' : 'Optional Runtime'}
                      </div>
                      <p className="mt-1 text-slate-300">{mod.summary}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={mod.safeModeLoaded}
                      onChange={(e) => onToggleFeatureFlag(mod.featureFlag, e.target.checked)}
                      className="mt-1 h-4 w-4 accent-emerald-400 disabled:opacity-50"
                      aria-label={`Toggle ${mod.name}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Release Notes & Known Issues */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Release Notes, Known Issues &amp; Support Reports
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Track every PlatyPi OS milestone, known hardware caveat, and attach redacted
                  diagnostics when filing an issue.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onCopyDiagnostics()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                Copy Support Report
              </button>
            </div>

            {RELEASE_NOTES_HISTORY.map((rel) => (
              <div
                key={rel.version}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{rel.version}</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {rel.date} · {rel.channel}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-slate-300">
                  {rel.highlights.map((h, i) => (
                    <li key={i}>· {h}</li>
                  ))}
                </ul>
                {rel.knownIssues.length > 0 && (
                  <div className="mt-2.5 border-t border-slate-800 pt-2">
                    <div className="font-mono text-[10px] uppercase text-amber-300">
                      Known Issues
                    </div>
                    <ul className="mt-1 space-y-1 text-slate-400">
                      {rel.knownIssues.map((ki, i) => (
                        <li key={i}>· {ki}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Explicit Action Confirmation Modal */}
      <ActionConfirmModal
        pending={pendingConfirm}
        busy={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => void handleConfirmExecute()}
      />
    </div>
  );
};
