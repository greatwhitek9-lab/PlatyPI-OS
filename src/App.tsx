/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ClipboardCopy,
  Cloud,
  CloudOff,
  Coins,
  HardDriveDownload,
  LayoutGrid,
  Lock,
  Menu,
  MonitorSmartphone,
  Palette,
  Power,
  Radio,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  TabletSmartphone,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  bindSoundAutoUnlock,
  loadSoundPreferences,
  playSoundCue,
  resolveCareActionCueId,
  resolveSkillCompletionCueId,
  saveSoundPreferences,
  shouldEmitRadarWarningPulse,
  type SoundEffectsPreferences,
} from './utils/soundEffectsEngine';
import { lazyWithRetry } from './utils/lazyWithRetry';
import type { PublicAiWalletSnapshot } from './utils/aiCoinWalletLogic';
const UrbanPoacherTokenModal = lazyWithRetry(
  () => import('./components/UrbanPoacherTokenModal').then((m) => ({ default: m.UrbanPoacherTokenModal })),
  { exportName: 'UrbanPoacherTokenModal' }
);
import { TabErrorBoundary } from './components/TabErrorBoundary';
const SystemControlCenter = lazyWithRetry(
  () => import('./components/SystemControlCenter').then((m) => ({ default: m.SystemControlCenter })),
  { exportName: 'SystemControlCenter' }
);
const FirstBootWizardModal = lazyWithRetry(
  () => import('./components/FirstBootWizardModal').then((m) => ({ default: m.FirstBootWizardModal })),
  { exportName: 'FirstBootWizardModal' }
);
const PlatyPiToolsAndA11yModal = lazyWithRetry(
  () => import('./components/PlatyPiToolsAndA11yModal').then((m) => ({ default: m.PlatyPiToolsAndA11yModal })),
  { exportName: 'PlatyPiToolsAndA11yModal' }
);
import type { ToolsAndA11yModalTab } from './components/PlatyPiToolsAndA11yModal';
import type { PendingKaliCliCommand } from './components/KaliTerminalLab';
const CyberRangeMultiplayerLab = lazyWithRetry(
  () => import('./components/CyberRangeMultiplayerLab').then((m) => ({ default: m.CyberRangeMultiplayerLab })),
  { exportName: 'CyberRangeMultiplayerLab' }
);
const KaliTerminalLab = lazyWithRetry(
  () => import('./components/KaliTerminalLab').then((m) => ({ default: m.KaliTerminalLab })),
  { exportName: 'KaliTerminalLab' }
);
const TorBrowserLab = lazyWithRetry(
  () => import('./components/TorBrowserLab').then((m) => ({ default: m.TorBrowserLab })),
  { exportName: 'TorBrowserLab' }
);
const DriverManagerLab = lazyWithRetry(
  () => import('./components/DriverManagerLab').then((m) => ({ default: m.DriverManagerLab })),
  { exportName: 'DriverManagerLab' }
);
const ToolsArsenalLab = lazyWithRetry(
  () => import('./components/ToolsArsenalLab').then((m) => ({ default: m.ToolsArsenalLab })),
  { exportName: 'ToolsArsenalLab' }
);
const Pi5PineapplePanel = lazyWithRetry(
  () => import('./components/Pi5PineapplePanel').then((m) => ({ default: m.Pi5PineapplePanel })),
  { exportName: 'Pi5PineapplePanel' }
);
const Pi5SshLinkModal = lazyWithRetry(
  () => import('./components/Pi5SshLinkModal').then((m) => ({ default: m.Pi5SshLinkModal })),
  { exportName: 'Pi5SshLinkModal' }
);
const Pi5PhoneDisplayConsole = lazyWithRetry(
  () => import('./components/Pi5PhoneDisplayConsole').then((m) => ({ default: m.Pi5PhoneDisplayConsole })),
  { exportName: 'Pi5PhoneDisplayConsole' }
);
const Pi5LiveScreenTakeover = lazyWithRetry(
  () => import('./components/Pi5LiveScreenTakeover').then((m) => ({ default: m.Pi5LiveScreenTakeover })),
  { exportName: 'Pi5LiveScreenTakeover' }
);
const ScreenFitControlModal = lazyWithRetry(
  () => import('./components/ScreenFitControlModal').then((m) => ({ default: m.ScreenFitControlModal })),
  { exportName: 'ScreenFitControlModal' }
);
const CaptureExportSettingsModal = lazyWithRetry(
  () => import('./components/CaptureExportSettingsModal').then((m) => ({ default: m.CaptureExportSettingsModal })),
  { exportName: 'CaptureExportSettingsModal' }
);
import {
  type CapturesFolderExportPrefs,
  encodeUint8ArrayToBase64,
  loadCapturesExportPrefs,
  normalizeCapturesExportPrefs,
  resolvePcapBytesForCapture,
  saveCapturesExportPrefs,
} from './utils/capturesFolderEngine';
import type { CapturesFolderStats } from './utils/capturesStoreServer';
import { CyberBootSplashLock, type BootGateStage } from './components/CyberBootSplashLock';
import { CockpitQuickStartCard } from './components/CockpitQuickStartCard';
import {
  clearPersistentWorkspaceMemory,
  DEFAULT_DESKTOP_SECURITY_CONFIG,
  isPersistentMemoryActive,
  loadDesktopSecurityConfig,
  normalizeDesktopSecurityConfig,
  PLATYPI_DESKTOP_SECURITY_STORAGE_KEY,
  saveDesktopSecurityConfig,
  setEphemeralMemorySessionOverride,
  type DesktopSecurityConfig,
} from './utils/desktopBootSecurity';
import {
  loadScreenFitPreferences,
  saveScreenFitPreferences,
  resolveEffectiveScale,
  type ScreenFitPreferences,
} from './utils/screenFitEngine';
import {
  CORE_WORKSPACES,
  getNavTabLabel,
  getSubTabsForWorkspace,
  getWorkspaceForTab,
} from './utils/workspaceNavigation';
import { CategoryHubSwitcher } from './components/CategoryHubSwitcher';
import { GlobalSearchCommandBar } from './components/GlobalSearchCommandBar';
import type { UrbanPoacherModalTab } from './components/UrbanPoacherTokenModal';
import type { BigBrainPauseEstimate } from './utils/urbanPoacherStoreLogic';
import type { DevicePlatformTarget } from './utils/plainEnglishSearchEngine';
import {
  deriveDefenseEventFromCapture,
  routeCaptureToGotchiSquad,
} from './utils/gotchiCaptureRewardEngine';
import {
  buildOrderedProbeCandidates,
  buildPi5SshCommand,
  buildSimulatedPi5OnlinePresence,
  clampPort,
  DEFAULT_PI5_SSH_LINK_CONFIG,
  formatHostTargetLabel,
  inferPi5Transport,
  isAllowedPi5LinkHost,
  normalizePi5SshLinkConfig,
  PLATYPI_PI5_LINK_STORAGE_KEY,
  resolveHostLinkTargetKind,
  shouldShowPi5LinkPopup,
  type PhoneLinkMode,
  type Pi5OnlinePresence,
  type Pi5SshLinkConfig,
} from './utils/pi5SshLinkEngine';
import { resolveAdaptivePi5PollPlan } from './utils/pi5PhoneDisplayEngine';
import {
  buildHybridApiUrl,
  loadStoredOnlineServerOrigin,
  resolveHybridConnectivity,
  saveStoredOnlineServerOrigin,
} from './utils/hybridConnectivityEngine';
import { DEFAULT_ANDROID_SHARED_URL } from './utils/androidPackagingLogic';
import {
  computeSnapshotDigest,
  loadStoredCloudSyncProfile,
  saveStoredCloudSyncProfile,
  validateCloudSyncCode,
  type CloudSyncProfile,
} from './utils/cloudSyncEngine';
import {
  buildEvolutionSummaryDigest,
  createInitialGotchiEvolutionEnvelope,
  detectGotchiSyncDeviceSource,
  formatCompanionStageBadge,
  formatGotchiSyncSourceLabel,
  GOTCHI_EVOLUTION_BROADCAST_CHANNEL,
  type GotchiEvolutionSyncEnvelope,
  type GotchiSyncDeviceSource,
  mergeGotchiEvolutionEnvelopes,
  PLATYPI_EVOLUTION_SYNC_STORAGE_KEY,
} from './utils/gotchiEvolutionSyncEngine';
import {
  createFullToolAccessPolicy,
  type PlatyPiToolSpec,
} from './utils/platypiToolsAndA11y';
import {
  buildSupportDiagnosticsReport,
  PLATYPI_OS_VERSION,
  type InstallationVerificationReport,
  type SignedReleaseManifest,
} from './utils/releaseIntegrityLogic';
import type { CuratedProfileId, InstallModeId } from './utils/modelVaultLogic';
import {
  DEFAULT_A11Y_PREFERENCES,
  DEFAULT_PERMISSION_POLICY,
  normalizeAccessibilityPreferences,
  PLATYPI_ACCESSIBILITY_STORAGE_KEY,
  PLATYPI_FEATURE_FLAGS_STORAGE_KEY,
  PLATYPI_ONBOARDING_STORAGE_KEY,
  PLATYPI_PERMISSIONS_STORAGE_KEY,
  PLATYPI_SAFE_MODE_STORAGE_KEY,
  VERSIONED_MODULE_CONTRACTS,
  type AccessibilityPreferences,
  type PermissionPolicy,
} from './utils/securityPermissionsLogic';
import {
  CaptureRecord,
  COMPANION_PROFILES,
  CompanionId,
  DefenseChecklistItem,
  DefenseEvent,
  EvolutionStageNumber,
  GearSlot,
  INITIAL_CAPTURES,
  INITIAL_DEFENSE_CHECKLIST,
  INITIAL_DEFENSE_EVENTS,
  INITIAL_EQUIPPED_GEAR,
} from './data/seedData';
import {
  countEquippedTier2Gear,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
  WorkspaceBackupState,
} from './utils/workbenchLogic';
import { downloadFromEndpoint, downloadTextFile, formatDownloadSize } from './utils/browserDownload';
import {
  ACTION_COOLDOWN_MS,
  applyCareAction,
  CareActionType,
  checkCareEligibility,
  CompanionVitals,
  evaluateLabXpReward,
  getCareCooldownKey,
  getSkillCooldownKey,
  INITIAL_UNLOCKED_STAGES,
  INITIAL_VITALS,
  SkillRunRecord,
} from './utils/tamagotchiEngine';
import {
  DomainXpMap,
  evaluateDeepEvolutionReadiness,
  INITIAL_DOMAIN_XP,
  INITIAL_SKILL_MASTERY,
  OperationTallyReceipt,
} from './utils/fieldOperationsEngine';
import type { OperationWorkspaceSideEffect } from './components/FieldOperationRunner';
import { getGotchiModule } from './core/gotchi/registry';
const Gotchi3DStage = lazyWithRetry(
  () => import('./components/Gotchi3DStage').then((m) => ({ default: m.Gotchi3DStage })),
  { exportName: 'Gotchi3DStage' }
);
const CapturesLab = lazyWithRetry(
  () => import('./components/CapturesLab').then((m) => ({ default: m.CapturesLab })),
  { exportName: 'CapturesLab' }
);
const BleAudioLab = lazyWithRetry(
  () => import('./components/BleAudioLab').then((m) => ({ default: m.BleAudioLab })),
  { exportName: 'BleAudioLab' }
);
const DefenseLab = lazyWithRetry(
  () => import('./components/DefenseLab').then((m) => ({ default: m.DefenseLab })),
  { exportName: 'DefenseLab' }
);
const BugBountyLab = lazyWithRetry(
  () => import('./components/BugBountyLab').then((m) => ({ default: m.BugBountyLab })),
  { exportName: 'BugBountyLab' }
);
const ScriptAssistantLab = lazyWithRetry(
  () => import('./components/ScriptAssistantLab').then((m) => ({ default: m.ScriptAssistantLab })),
  { exportName: 'ScriptAssistantLab' }
);
const UserGuideLab = lazyWithRetry(
  () => import('./components/UserGuideLab').then((m) => ({ default: m.UserGuideLab })),
  { exportName: 'UserGuideLab' }
);
const TutorialsLab = lazyWithRetry(
  () => import('./components/TutorialsLab').then((m) => ({ default: m.TutorialsLab })),
  { exportName: 'TutorialsLab' }
);
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { VerifiedDownloadDock } from './components/VerifiedDownloadDock';
import { GotchiLiveFeedButton, GotchiLiveMonitorWindow } from './components/GotchiLiveMonitorWindow';
import { HardwareManagerButton, HardwareManagerWindow } from './components/HardwareManagerWindow';
import { PacketViewerWindow } from './components/PacketViewerWindow';
import { openPacketViewerWindow } from './utils/packetViewerEngine';
import {
  mergeDetectedAdaptersIntoInventory,
  setHardwareManagerOpen,
} from './utils/hardwareManagerLogic';
import {
  loadHardwareInventory,
  saveHardwareInventory,
} from './utils/hardwareInventoryEngine';
import {
  saveHardwareSetupStatus,
  type HardwareAutoSetupResult,
} from './utils/hardwareAutoSetupEngine';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  startGotchiRun,
} from './utils/gotchiLiveFeedEngine';
const RadarSkymapLab = lazyWithRetry(
  () => import('./components/RadarSkymapLab').then((m) => ({ default: m.RadarSkymapLab })),
  { exportName: 'RadarSkymapLab' }
);
const WardriveKeysLab = lazyWithRetry(
  () => import('./components/WardriveKeysLab').then((m) => ({ default: m.WardriveKeysLab })),
  { exportName: 'WardriveKeysLab' }
);
const DeviceImageStudio = lazyWithRetry(
  () => import('./components/DeviceImageStudio').then((m) => ({ default: m.DeviceImageStudio })),
  { exportName: 'DeviceImageStudio' }
);
const HardwareInventoryLab = lazyWithRetry(
  () => import('./components/HardwareInventoryLab').then((m) => ({ default: m.HardwareInventoryLab })),
  { exportName: 'HardwareInventoryLab' }
);
const AkademiaLab = lazyWithRetry(
  () => import('./components/AkademiaLab').then((m) => ({ default: m.AkademiaLab })),
  { exportName: 'AkademiaLab' }
);
const GalaxyWatchModeView = lazyWithRetry(
  () => import('./components/GalaxyWatchModeView').then((m) => ({ default: m.GalaxyWatchModeView })),
  { exportName: 'GalaxyWatchModeView' }
);
const CloudSyncModal = lazyWithRetry(
  () => import('./components/CloudSyncModal').then((m) => ({ default: m.CloudSyncModal })),
  { exportName: 'CloudSyncModal' }
);
import {
  CONTINUOUS_WIFI_STORAGE_KEY,
  ContinuousWifiConfig,
  ContinuousWifiRecord,
  LiveWifiDetectionInput,
  mergeContinuousWifiSweep,
  parsePersistedContinuousState,
  togglePersistentCommandId,
  WIFI_BAND_ORDER,
  WifiBandId,
} from './utils/continuousWifiLogic';
import {
  DetectedOsAdapter,
  FusedGpsFix,
  FusedRfDetection,
  fuseGpsFixes,
  fuseMultiSourceDetections,
  GpsSourceId,
} from './utils/sensorFusionEngine';
import {
  CYBERPUNK_LAYOUTS,
  CYBERPUNK_THEMES,
  CyberpunkLayoutId,
  CyberpunkThemeId,
  DEFAULT_GOTCHI_APPEARANCES,
  getCyberpunkTheme,
  GotchiAppearance,
  normalizeGotchiAppearances,
  normalizeThemePreferences,
  PLATYPI_APPEARANCE_STORAGE_KEY,
  PLATYPI_THEME_STORAGE_KEY,
} from './utils/cyberpunkThemes';
import {
  normalizeTouchDisplaySize,
  normalizeTouchModePreference,
  PLATYPI_TOUCH_MODE_STORAGE_KEY,
  PLATYPI_TOUCH_SIZE_STORAGE_KEY,
  resolveTouchProfile,
  type TouchDisplaySize,
  type TouchModePreference,
} from './utils/touchControlLogic';
import { TouchControlDock } from './components/TouchControlDock';
import {
  addCompanionMemory,
  applyBondRitual,
  BOND_RITUALS,
  type BondRitualId,
  checkBondRitualEligibility,
  type CompanionChatTurn,
  createInitialCyberBondState,
  CYBER_BOND_STORAGE_KEY,
  type CyberBondWorkspaceState,
  type CyberHatLens,
  type CyberIntelligenceDrill,
  evaluateBondTier,
  evaluateCyberDrillSubmission,
  type MemoryCategory,
  normalizeCyberBondState,
} from './utils/cyberBondEngine';
import {
  createInitialMonthlyCtfState,
  getMonthlyCtfSeason,
  type MonthlyCtfChallenge,
  type MonthlyCtfWorkspaceState,
  normalizeMonthlyCtfState,
  PLATYPI_MONTHLY_CTF_STORAGE_KEY,
  verifyCtfFlagSubmission,
} from './utils/monthlyCtfEngine';
import {
  createInitialGotchiSquadState,
  getCompanionDisplayName,
  GOTCHI_SQUAD_STORAGE_KEY,
  type GotchiSquadWorkspaceState,
  makeGotchiPairKey,
  normalizeGotchiSquadState,
  recordSquadCollaboration,
  type SquadAssemblyPlan,
  type SquadMissionReceipt,
  type SquadSizeCap,
} from './utils/gotchiSquadEngine';

type NavTab =
  | 'studio'
  | 'tools'
  | 'radar'
  | 'captures'
  | 'ble-audio'
  | 'defense'
  | 'akademia'
  | 'bounty'
  | 'arena'
  | 'tutorials'
  | 'terminal'
  | 'openwrt'
  | 'tor'
  | 'drivers'
  | 'hardware'
  | 'assistant'
  | 'api-keys'
  | 'flash-drive'
  | 'control-center'
  | 'guide';

const STORAGE_KEY = 'platypi_portable_state_v3';

const DEFAULT_XP: Record<CompanionId, number> = {
  platygotchi: 30,
  koalagotchi: 20,
  gatorgotchi: 35,
  dingogotchi: 25,
  echidnagotchi: 25,
  wombatgotchi: 25,
  tassiegotchi: 35,
  cassogotchi: 30,
  netgotchi: 30,
};

const DEFAULT_SUCCESSFUL_SKILL_COUNTS: Record<CompanionId, number> = {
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

const DEFAULT_HIGH_GRADE_OPS_COUNTS: Record<CompanionId, number> = {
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

const DEFAULT_OPERATION_STREAKS: Record<CompanionId, number> = {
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

const DEFAULT_LAST_SKILL_IDS: Record<CompanionId, string | null> = {
  platygotchi: null,
  koalagotchi: null,
  gatorgotchi: null,
  dingogotchi: null,
  echidnagotchi: null,
  wombatgotchi: null,
  tassiegotchi: null,
  cassogotchi: null,
  netgotchi: null,
};

function mergeCompanionRecord<T>(
  defaults: Record<CompanionId, T>,
  incoming?: Partial<Record<CompanionId, T>> | null
): Record<CompanionId, T> {
  return {
    ...defaults,
    ...(incoming ?? {}),
  };
}

function loadInitialState(): WorkspaceBackupState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseWorkspaceBackup(raw);
    return parsed.ok ? parsed.data : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [isMounted, setIsMounted] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setIsMounted(true);
    } catch (err) {
      setInitError(err instanceof Error ? err.message : String(err));
      setIsMounted(true);
    }
  }, []);

  const [desktopSecurity, setDesktopSecurity] = useState<DesktopSecurityConfig>(() =>
    loadDesktopSecurityConfig()
  );
  const [persistentMemoryActive, setPersistentMemoryActive] = useState<boolean>(() => {
    const cfg = loadDesktopSecurityConfig();
    setEphemeralMemorySessionOverride(cfg.persistentMemoryEnabled);
    return isPersistentMemoryActive(cfg);
  });
  const [watchModeActive, setWatchModeActive] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('watch') === '1';
    } catch {
      return false;
    }
  });
  const [requestedDevicePlatform, setRequestedDevicePlatform] = useState<{
    platform: DevicePlatformTarget;
    nonce: number;
  } | null>(null);
  const handleNavigateDevicePlatform = useCallback((platform: DevicePlatformTarget) => {
    setRequestedDevicePlatform({ platform, nonce: Date.now() });
    setActiveTab('flash-drive');
  }, []);
  const [bootGateStage, setBootGateStage] = useState<BootGateStage>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('watch') === '1') {
          return 'ready';
        }
        if (params.get('autostart') === '1') {
          return desktopSecurity.passwordProtectEnabled ? 'locked' : 'ready';
        }
      }
    } catch {
      // ignore
    }
    const cfg = desktopSecurity;
    if (cfg.bootSplashEnabled) return 'splash';
    if (cfg.passwordProtectEnabled) return 'locked';
    return 'ready';
  });

  const canPersistWorkspace =
    desktopSecurity.persistentMemoryEnabled && persistentMemoryActive;
  const canPersistWorkspaceRef = useRef<boolean>(canPersistWorkspace);
  canPersistWorkspaceRef.current = canPersistWorkspace;

  const restored = canPersistWorkspace ? loadInitialState() : null;

  const [activeTab, setActiveTab] = useState<NavTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hubSwitcherOpen, setHubSwitcherOpen] = useState(false);
  const [headerUtilitiesOpen, setHeaderUtilitiesOpen] = useState(false);
  const headerUtilitiesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!headerUtilitiesOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (headerUtilitiesRef.current && !headerUtilitiesRef.current.contains(e.target as Node)) {
        setHeaderUtilitiesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderUtilitiesOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [headerUtilitiesOpen]);

  // PlatyPi OS 1.1: Release Manifest, Permissions, Safe Mode, Accessibility, Onboarding & Feature Flags
  const [releaseManifest, setReleaseManifest] = useState<SignedReleaseManifest | null>(null);
  const [lastVerification, setLastVerification] = useState<InstallationVerificationReport | null>(null);
  const [diagCopied, setDiagCopied] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [pendingKaliCommand, setPendingKaliCommand] = useState<PendingKaliCliCommand | null>(null);
  const [toolsModalTab, setToolsModalTab] = useState<ToolsAndA11yModalTab>('tools');
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const srTimerRef = useRef<number | null>(null);
  const lastSrMessageRef = useRef<string>('');

  const [permissionPolicy, setPermissionPolicy] = useState<PermissionPolicy>(() => {
    if (!canPersistWorkspace) return DEFAULT_PERMISSION_POLICY;
    try {
      const raw = window.localStorage.getItem(PLATYPI_PERMISSIONS_STORAGE_KEY);
      if (raw) return { ...DEFAULT_PERMISSION_POLICY, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_PERMISSION_POLICY;
  });

  const [safeMode, setSafeMode] = useState<boolean>(() => {
    try {
      if (window.location.search.includes('safeMode=1')) {
        return true;
      }
      if (!canPersistWorkspace) return false;
      return window.localStorage.getItem(PLATYPI_SAFE_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [a11yPrefs, setA11yPrefs] = useState<AccessibilityPreferences>(() => {
    if (!canPersistWorkspace) return DEFAULT_A11Y_PREFERENCES;
    try {
      const raw = window.localStorage.getItem(PLATYPI_ACCESSIBILITY_STORAGE_KEY);
      if (raw) return normalizeAccessibilityPreferences(JSON.parse(raw));
    } catch {
      // ignore
    }
    return DEFAULT_A11Y_PREFERENCES;
  });

  const [featureFlags, setFeatureFlags] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    for (const m of VERSIONED_MODULE_CONTRACTS) {
      defaults[m.featureFlag] = m.enabledByDefault;
    }
    if (!canPersistWorkspace) return defaults;
    try {
      const raw = window.localStorage.getItem(PLATYPI_FEATURE_FLAGS_STORAGE_KEY);
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const initialOnboarding = (() => {
    if (!canPersistWorkspace) {
      return { installMode: 'portable-usb' as InstallModeId, profileId: 'field' as CuratedProfileId };
    }
    try {
      const raw = window.localStorage.getItem(PLATYPI_ONBOARDING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          installMode: (parsed.installMode || 'portable-usb') as InstallModeId,
          profileId: (parsed.profileId || 'field') as CuratedProfileId,
        };
      }
    } catch {
      // ignore
    }
    return { installMode: 'portable-usb' as InstallModeId, profileId: 'field' as CuratedProfileId };
  })();
  const [installMode, setInstallMode] = useState<InstallModeId>(initialOnboarding.installMode);
  const [selectedProfile, setSelectedProfile] = useState<CuratedProfileId>(initialOnboarding.profileId);
  const [activeCompanion, setActiveCompanion] = useState<CompanionId>(
    restored?.activeCompanion &&
      COMPANION_PROFILES.some((p) => p.id === restored.activeCompanion)
      ? restored.activeCompanion
      : 'platygotchi'
  );
  const [companionXp, setCompanionXp] = useState<Record<CompanionId, number>>(
    mergeCompanionRecord(DEFAULT_XP, restored?.companionXp)
  );
  const [unlockedStages, setUnlockedStages] = useState<Record<CompanionId, EvolutionStageNumber>>(
    mergeCompanionRecord(INITIAL_UNLOCKED_STAGES, restored?.unlockedStages)
  );
  const [evolutionSyncStatus, setEvolutionSyncStatus] = useState<{
    syncing: boolean;
    lastSyncedAt: string | null;
    lastSource: GotchiSyncDeviceSource;
    lastDeviceLabel: string;
    lastMessage: string;
  }>(() => {
    const detected = detectGotchiSyncDeviceSource();
    return {
      syncing: false,
      lastSyncedAt: null,
      lastSource: detected.source,
      lastDeviceLabel: detected.deviceLabel,
      lastMessage: 'Evolution sync ready across Android Phone, Galaxy Watch, and OS Images.',
    };
  });
  const evolutionRevisionRef = useRef<number>(1);
  const lastPushedEvoDigestRef = useRef<string>('');
  const hostLinkSocketRef = useRef<WebSocket | null>(null);
  const evoBroadcastRef = useRef<BroadcastChannel | null>(null);
  const [appearances, setAppearances] = useState<Record<CompanionId, GotchiAppearance>>(() => {
    if (restored?.appearances) {
      return mergeCompanionRecord(DEFAULT_GOTCHI_APPEARANCES, restored.appearances);
    }
    if (!canPersistWorkspace) return DEFAULT_GOTCHI_APPEARANCES;
    try {
      return normalizeGotchiAppearances(window.localStorage.getItem(PLATYPI_APPEARANCE_STORAGE_KEY));
    } catch {
      return DEFAULT_GOTCHI_APPEARANCES;
    }
  });
  const initialThemePrefs = (() => {
    if (restored?.themeId || restored?.layoutId) {
      return {
        themeId: restored.themeId ?? 'outback-chrome',
        layoutId: restored.layoutId ?? 'canopy',
      };
    }
    if (!canPersistWorkspace) {
      return { themeId: 'outback-chrome' as CyberpunkThemeId, layoutId: 'canopy' as CyberpunkLayoutId };
    }
    try {
      return normalizeThemePreferences(window.localStorage.getItem(PLATYPI_THEME_STORAGE_KEY));
    } catch {
      return { themeId: 'outback-chrome' as CyberpunkThemeId, layoutId: 'canopy' as CyberpunkLayoutId };
    }
  })();
  const [cyberThemeId, setCyberThemeId] = useState<CyberpunkThemeId>(initialThemePrefs.themeId);
  const [layoutId, setLayoutId] = useState<CyberpunkLayoutId>(initialThemePrefs.layoutId);
  const [touchModePref, setTouchModePref] = useState<TouchModePreference>(() => {
    if (!canPersistWorkspace) return 'auto';
    try {
      return normalizeTouchModePreference(window.localStorage.getItem(PLATYPI_TOUCH_MODE_STORAGE_KEY));
    } catch {
      return 'auto';
    }
  });
  const [touchSizePref, setTouchSizePref] = useState<TouchDisplaySize>(() => {
    if (!canPersistWorkspace) return 'auto';
    try {
      return normalizeTouchDisplaySize(window.localStorage.getItem(PLATYPI_TOUCH_SIZE_STORAGE_KEY));
    } catch {
      return 'auto';
    }
  });
  const [touchDismissedInSession, setTouchDismissedInSession] = useState(false);
  const [screenFitPrefs, setScreenFitPrefs] = useState<ScreenFitPreferences>(() =>
    loadScreenFitPreferences()
  );
  const [screenFitModalOpen, setScreenFitModalOpen] = useState(false);
  const [captureSettingsModalOpen, setCaptureSettingsModalOpen] = useState(false);
  const [capturesExportPrefs, setCapturesExportPrefs] = useState<CapturesFolderExportPrefs>(() =>
    loadCapturesExportPrefs()
  );
  const capturesExportPrefsRef = useRef<CapturesFolderExportPrefs>(capturesExportPrefs);
  capturesExportPrefsRef.current = capturesExportPrefs;
  const [capturesFolderStats, setCapturesFolderStats] = useState<CapturesFolderStats | null>(null);
  const [capturesFolderPath, setCapturesFolderPath] = useState<string>('./captures');
  const [capturesReexportingAll, setCapturesReexportingAll] = useState(false);
  const [capturesSettingsStatus, setCapturesSettingsStatus] = useState('');
  const [capturesSyncNonce, setCapturesSyncNonce] = useState(0);
  const [pi5PhoneDisplayOpen, setPi5PhoneDisplayOpen] = useState(false);
  const [pi5LiveTakeover, setPi5LiveTakeover] = useState<{
    url: string;
    hostLabel: string;
    deviceLabel?: string;
  } | null>(null);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockNote, setWakeLockNote] = useState<string | null>(null);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(null);
  const wakeLockWantedRef = useRef(false);
  const wakeLockSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as unknown as { wakeLock?: { request?: unknown } }).wakeLock?.request ===
      'function';

  const handleToggleWakeLock = useCallback(async () => {
    setWakeLockNote(null);
    if (wakeLockWantedRef.current) {
      wakeLockWantedRef.current = false;
      try {
        await wakeLockSentinelRef.current?.release();
      } catch {
        // Ignore release errors when browser already dropped lock
      }
      wakeLockSentinelRef.current = null;
      setWakeLockActive(false);
      return;
    }

    if (!wakeLockSupported) {
      setWakeLockNote(
        'Screen Wake Lock is not supported in this browser/WebView. Increase your Android display timeout in system settings.'
      );
      return;
    }

    try {
      const wl = (
        navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, fn: () => void) => void }> };
        }
      ).wakeLock;
      const sentinel = await wl.request('screen');
      wakeLockWantedRef.current = true;
      wakeLockSentinelRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        setWakeLockActive(false);
      });
    } catch {
      wakeLockWantedRef.current = false;
      setWakeLockActive(false);
      setWakeLockNote(
        'Could not lock the screen awake right now (battery saver or WebView policy may block Wake Lock).'
      );
    }
  }, [wakeLockSupported]);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsPageVisible(document.visibilityState === 'visible');
      if (
        document.visibilityState === 'visible' &&
        wakeLockWantedRef.current &&
        wakeLockSupported
      ) {
        const wl = (
          navigator as unknown as {
            wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock;
        void wl
          .request('screen')
          .then((sentinel) => {
            wakeLockSentinelRef.current = sentinel;
            setWakeLockActive(true);
          })
          .catch(() => {
            setWakeLockActive(false);
          });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      wakeLockWantedRef.current = false;
      void wakeLockSentinelRef.current?.release?.().catch(() => undefined);
    };
  }, [wakeLockSupported]);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [soundPrefs, setSoundPrefs] = useState<SoundEffectsPreferences>(() =>
    loadSoundPreferences()
  );
  const soundPrefsRef = useRef<SoundEffectsPreferences>(soundPrefs);
  soundPrefsRef.current = soundPrefs;
  const lastRadarPulseMsRef = useRef<number>(0);

  useEffect(() => {
    bindSoundAutoUnlock();
  }, []);

  const [vitals, setVitals] = useState<Record<CompanionId, CompanionVitals>>(
    mergeCompanionRecord(INITIAL_VITALS, restored?.vitals)
  );
  const [cyberBondState, setCyberBondState] = useState<CyberBondWorkspaceState>(() => {
    if (restored?.cyberBondState) {
      return normalizeCyberBondState(restored.cyberBondState);
    }
    if (!canPersistWorkspace) return createInitialCyberBondState();
    try {
      const raw = window.localStorage.getItem(CYBER_BOND_STORAGE_KEY);
      if (raw) return normalizeCyberBondState(JSON.parse(raw));
    } catch {
      // Ignore storage access errors
    }
    return createInitialCyberBondState();
  });
  const [monthlyCtfState, setMonthlyCtfState] = useState<MonthlyCtfWorkspaceState>(() => {
    if (restored?.monthlyCtfState) {
      return normalizeMonthlyCtfState(restored.monthlyCtfState);
    }
    if (!canPersistWorkspace) return createInitialMonthlyCtfState();
    try {
      const raw = window.localStorage.getItem(PLATYPI_MONTHLY_CTF_STORAGE_KEY);
      if (raw) return normalizeMonthlyCtfState(JSON.parse(raw));
    } catch {
      // Ignore storage access errors
    }
    return createInitialMonthlyCtfState();
  });
  const [gotchiSquadState, setGotchiSquadState] = useState<GotchiSquadWorkspaceState>(() => {
    if (restored?.gotchiSquadState) {
      return normalizeGotchiSquadState(restored.gotchiSquadState);
    }
    if (!canPersistWorkspace) return createInitialGotchiSquadState();
    try {
      const raw = window.localStorage.getItem(GOTCHI_SQUAD_STORAGE_KEY);
      if (raw) return normalizeGotchiSquadState(JSON.parse(raw));
    } catch {
      // Ignore storage access errors
    }
    return createInitialGotchiSquadState();
  });
  const [skillRuns, setSkillRuns] = useState<SkillRunRecord[]>(restored?.skillRuns ?? []);
  const [successfulSkillCounts, setSuccessfulSkillCounts] = useState<Record<CompanionId, number>>(
    mergeCompanionRecord(DEFAULT_SUCCESSFUL_SKILL_COUNTS, restored?.successfulSkillCounts)
  );
  const [highGradeOpsCounts, setHighGradeOpsCounts] = useState<Record<CompanionId, number>>(
    mergeCompanionRecord(DEFAULT_HIGH_GRADE_OPS_COUNTS, restored?.highGradeOpsCounts)
  );
  const [operationStreaks, setOperationStreaks] = useState<Record<CompanionId, number>>(
    mergeCompanionRecord(DEFAULT_OPERATION_STREAKS, restored?.operationStreaks)
  );
  const [domainXp, setDomainXp] = useState<Record<CompanionId, DomainXpMap>>(
    mergeCompanionRecord(INITIAL_DOMAIN_XP, restored?.domainXp)
  );
  const [skillMastery, setSkillMastery] = useState<Record<string, number>>(
    restored?.skillMastery ?? INITIAL_SKILL_MASTERY
  );
  const [operationReceipts, setOperationReceipts] = useState<OperationTallyReceipt[]>(
    restored?.operationReceipts ?? []
  );
  const [lastSkillIds, setLastSkillIds] = useState<Record<CompanionId, string | null>>(
    mergeCompanionRecord(DEFAULT_LAST_SKILL_IDS, restored?.lastSkillIds)
  );
  const [cooldowns, setCooldowns] = useState<Record<string, number>>(restored?.cooldowns ?? {});
  const [rewardedKeys, setRewardedKeys] = useState<string[]>(restored?.rewardedKeys ?? []);
  const [equippedGear, setEquippedGear] = useState<Record<CompanionId, Record<GearSlot, string>>>(
    mergeCompanionRecord(INITIAL_EQUIPPED_GEAR, restored?.equippedGear)
  );
  const [captures, setCaptures] = useState<CaptureRecord[]>(
    restored?.captures ?? INITIAL_CAPTURES
  );
  const [checklist, setChecklist] = useState<DefenseChecklistItem[]>(
    restored?.checklist ?? INITIAL_DEFENSE_CHECKLIST
  );
  const [events, setEvents] = useState<DefenseEvent[]>(
    restored?.events ?? INITIAL_DEFENSE_EVENTS
  );
  const [recentLog, setRecentLog] = useState(
    'Outback cockpit online. Complete skills, care cycles, and lab audits to earn evolutions.'
  );
  const [usbMessage, setUsbMessage] = useState('');
  const [incomingPrompt, setIncomingPrompt] = useState('');

  // Persistent Continuous Wi-Fi & Captive-Portal Scanner (stays ON until explicitly turned OFF)
  const restoredContinuous = (() => {
    if (!canPersistWorkspace) return parsePersistedContinuousState(null);
    try {
      return parsePersistedContinuousState(window.localStorage.getItem(CONTINUOUS_WIFI_STORAGE_KEY));
    } catch {
      return parsePersistedContinuousState(null);
    }
  })();

  const [continuousConfig, setContinuousConfig] = useState<ContinuousWifiConfig>(
    restoredContinuous.config
  );
  const [continuousRecords, setContinuousRecords] = useState<ContinuousWifiRecord[]>(
    restoredContinuous.records
  );
  const [continuousSweepCount, setContinuousSweepCount] = useState<number>(
    restoredContinuous.sweepCount
  );
  const [continuousLastSweepIso, setContinuousLastSweepIso] = useState<string | null>(null);
  const [continuousLastSweepNote, setContinuousLastSweepNote] = useState<string>(
    restoredContinuous.config.enabled
      ? 'Continuous Wi-Fi & captive-portal scanner resumed (stays ON until turned off).'
      : 'Continuous scanner is OFF. Turn it ON to scan and collect live Wi-Fi & captive-portal APs until you turn it off.'
  );
  const [continuousIsSweeping, setContinuousIsSweeping] = useState(false);

  const continuousRecordsRef = useRef<ContinuousWifiRecord[]>(continuousRecords);
  continuousRecordsRef.current = continuousRecords;
  const continuousConfigRef = useRef<ContinuousWifiConfig>(continuousConfig);
  continuousConfigRef.current = continuousConfig;
  const sweepInFlightRef = useRef(false);

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [aiWallet, setAiWallet] = useState<PublicAiWalletSnapshot | null>(null);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenModalTab, setTokenModalTab] = useState<UrbanPoacherModalTab>('store');
  const [tokenPauseNotice, setTokenPauseNotice] = useState<BigBrainPauseEstimate | null>(null);

  // Shared Multi-Source Sensor Fusion Bus (Phone/Host Wi-Fi & BLE + USB Wi-Fi/BLE + Heltec T114 v2 Platypus/Companion + Fused GPS)
  const [fusedDetections, setFusedDetections] = useState<FusedRfDetection[]>([]);
  const [fusedGpsCandidates, setFusedGpsCandidates] = useState<
    Partial<Record<GpsSourceId, FusedGpsFix>>
  >({});
  const [detectedOsAdapters, setDetectedOsAdapters] = useState<DetectedOsAdapter[]>([]);

  const activeFusedGps = fuseGpsFixes(Object.values(fusedGpsCandidates));
  const activeFusedGpsRef = useRef<FusedGpsFix | null>(activeFusedGps);
  activeFusedGpsRef.current = activeFusedGps;

  const handleIngestFusedDetections = useCallback((incoming: FusedRfDetection[]) => {
    if (incoming.length === 0) return;
    setFusedDetections((prev) =>
      fuseMultiSourceDetections(prev, incoming, activeFusedGpsRef.current)
    );
  }, []);

  const handleUpdateFusedGps = useCallback((fix: FusedGpsFix) => {
    setFusedGpsCandidates((prev) => ({
      ...prev,
      [fix.source]: fix,
    }));
  }, []);

  const handleUpdateOsAdapters = useCallback((adapters: DetectedOsAdapter[]) => {
    setDetectedOsAdapters(adapters);
  }, []);

  const openTokenStore = useCallback(
    (tab: UrbanPoacherModalTab = 'store', pauseNotice?: BigBrainPauseEstimate | null) => {
      if (pauseNotice !== undefined) {
        setTokenPauseNotice(pauseNotice);
      }
      setTokenModalTab(tab);
      setTokenModalOpen(true);
    },
    []
  );

  useEffect(() => {
    fetch('/api/ai-wallet')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.wallet) {
          setAiWallet(data.wallet);
        }
      })
      .catch(() => {
        // Non-blocking fallback until next AI query
      });

    fetch('/api/captures')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok) {
          if (data.settings) {
            const synced = normalizeCapturesExportPrefs(data.settings);
            setCapturesExportPrefs(synced);
            saveCapturesExportPrefs(synced);
          }
          if (data.stats) setCapturesFolderStats(data.stats);
          if (typeof data.folderPath === 'string') setCapturesFolderPath(data.folderPath);
        }
      })
      .catch(() => {
        // Non-blocking when offline
      });
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  useEffect(() => {
    if (bootGateStage !== 'ready') return;
    const timer = window.setTimeout(() => {
      void import('./components/Gotchi3DStage').catch(() => {
        // Handled lazily with retry if user opens Cockpit
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [bootGateStage]);

  // Gentle live Tamagotchi vital tick (every 25s subtle decay so care stays meaningful)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setVitals((prev) => {
        const next = { ...prev };
        for (const profile of COMPANION_PROFILES) {
          const cur = prev[profile.id] ?? INITIAL_VITALS[profile.id];
          next[profile.id] = {
            ...cur,
            energy: Math.max(15, cur.energy - 1),
            happiness: Math.max(25, cur.happiness - 1),
          };
        }
        return next;
      });
    }, 25000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const w = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
      const h = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
      setViewportSize({ w, h });
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  const isAndroidDevice =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '');

  const resolvedFit = resolveEffectiveScale({
    preferences: screenFitPrefs,
    viewportWidth: viewportSize.w,
    viewportHeight: viewportSize.h,
    isAndroid: isAndroidDevice,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
  });
  const effectiveScale = resolvedFit.effectiveScale;

  const handleUpdateScreenFitPrefs = useCallback((next: ScreenFitPreferences) => {
    setScreenFitPrefs(next);
    saveScreenFitPreferences(next);
    setRecentLog(
      `Screen Fit adjusted: ${next.mode} (${Math.round((next.mode === 'custom' ? next.customScale : effectiveScale) * 100)}%).`
    );
  }, [effectiveScale]);

  const touchProfile = resolveTouchProfile(
    touchModePref,
    {
      maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
      coarsePointer:
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia('(pointer: coarse)').matches
          : false,
      searchQuery: typeof window !== 'undefined' ? window.location.search : '',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      viewportWidth: viewportSize.w,
      viewportHeight: viewportSize.h,
    },
    touchSizePref
  );
  const isTouchModeActive = touchProfile.active && !touchDismissedInSession;

  const handleSelectTouchDisplaySize = useCallback((nextSize: TouchDisplaySize) => {
    setTouchSizePref(nextSize);
    if (canPersistWorkspaceRef.current) {
      try {
        window.localStorage.setItem(PLATYPI_TOUCH_SIZE_STORAGE_KEY, nextSize);
      } catch {
        // Ignore storage errors
      }
    }
    setRecentLog(
      nextSize === '5in'
        ? 'Switched Touch Controls to 5" Pi Touch Display 2 compact high-DPI ergonomics.'
        : nextSize === '7in'
          ? 'Switched Touch Controls to 7" Pi Touch Display 2 full-width ergonomics.'
          : 'Touch Display preset set to Auto (adapts between 5" Pi Touch 2, 7" Pi Touch 2, and Android).'
    );
  }, []);

  const handleToggleTouchMode = useCallback(() => {
    if (isTouchModeActive) {
      setTouchDismissedInSession(true);
      setTouchModePref('off');
      if (canPersistWorkspaceRef.current) {
        try {
          window.localStorage.setItem(PLATYPI_TOUCH_MODE_STORAGE_KEY, 'off');
        } catch {
          // Ignore storage errors
        }
      }
      setRecentLog('Touchscreen controls hidden (tap Touch in top bar or footer anytime to re-enable).');
    } else {
      setTouchDismissedInSession(false);
      setTouchModePref('on');
      if (canPersistWorkspaceRef.current) {
        try {
          window.localStorage.setItem(PLATYPI_TOUCH_MODE_STORAGE_KEY, 'on');
        } catch {
          // Ignore storage errors
        }
      }
      setRecentLog('Touchscreen control mode enabled (5" & 7" Pi Touch Display 2 + Android dock active).');
    }
  }, [isTouchModeActive]);

  useEffect(() => {
    const effectiveTouch = isTouchModeActive || a11yPrefs.largeTouch;
    document.documentElement.setAttribute('data-touch-mode', effectiveTouch ? 'on' : 'off');
    document.documentElement.setAttribute('data-touch-size', touchProfile.panelSize);
    document.documentElement.setAttribute('data-contrast', a11yPrefs.highContrast ? 'high' : 'normal');
    document.documentElement.setAttribute('data-reduced-motion', a11yPrefs.reducedMotion ? 'on' : 'off');
    document.documentElement.setAttribute('data-text-scale', a11yPrefs.textScale);
    document.documentElement.setAttribute(
      'data-readable-spacing',
      a11yPrefs.readableSpacing ? 'on' : 'off'
    );
    document.documentElement.setAttribute(
      'data-strong-focus',
      a11yPrefs.strongFocus ? 'on' : 'off'
    );
    const baseTextPercent =
      a11yPrefs.textScale === 'xlarge' ? 125 : a11yPrefs.textScale === 'large' ? 112.5 : 100;
    document.documentElement.style.fontSize =
      effectiveScale !== 1.0 ? `${(baseTextPercent * effectiveScale).toFixed(2)}%` : '';
  }, [isTouchModeActive, touchProfile.panelSize, a11yPrefs, effectiveScale]);

  useEffect(() => {
    return () => {
      if (srTimerRef.current !== null) {
        window.clearTimeout(srTimerRef.current);
      }
    };
  }, []);

  const announceToScreenReader = useCallback(
    (message: string) => {
      if (!a11yPrefs.screenReaderAnnouncements) return;
      if (srTimerRef.current !== null) {
        window.clearTimeout(srTimerRef.current);
        srTimerRef.current = null;
      }
      if (message === lastSrMessageRef.current) {
        setSrAnnouncement('');
        srTimerRef.current = window.setTimeout(() => {
          setSrAnnouncement(message);
          srTimerRef.current = null;
        }, 20);
      } else {
        lastSrMessageRef.current = message;
        setSrAnnouncement(message);
      }
    },
    [a11yPrefs.screenReaderAnnouncements]
  );

  const openToolsHubModal = useCallback(
    (tab: ToolsAndA11yModalTab = 'tools') => {
      setToolsModalTab(tab);
      setToolsModalOpen(true);
      announceToScreenReader(
        tab === 'tools'
          ? 'Opened PlatyPiOS All Tools Launcher.'
          : 'Opened PlatyPiOS Accessibility and Keyboard Settings.'
      );
    },
    [announceToScreenReader]
  );

  // Global keyboard accessibility shortcuts: Ctrl/Cmd+K (Tools), Alt+A (Accessibility), Alt+1..9 (Workspaces)
  useEffect(() => {
    const quickTabs: NavTab[] = [
      'studio',
      'tools',
      'radar',
      'captures',
      'ble-audio',
      'defense',
      'arena',
      'terminal',
      'flash-drive',
    ];
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openToolsHubModal('tools');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openToolsHubModal('accessibility');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '9') {
        const target = quickTabs[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          setActiveTab(target);
          const label = getNavTabLabel(target);
          announceToScreenReader(`Switched workspace to ${label}.`);
        }
        return;
      }
      if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [openToolsHubModal, announceToScreenReader, mobileMenuOpen]);

  // Fetch signed release manifest once on boot for visible version badge & diagnostics
  useEffect(() => {
    let active = true;
    fetch('/api/release/manifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.versionName) {
          setReleaseManifest(data as SignedReleaseManifest);
        }
      })
      .catch(() => {
        // Offline or unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate baked OS image boot splash / lock / persistent memory defaults when no user override exists
  useEffect(() => {
    let active = true;
    let hasUserOverride = false;
    try {
      hasUserOverride = Boolean(window.localStorage.getItem(PLATYPI_DESKTOP_SECURITY_STORAGE_KEY));
    } catch {
      hasUserOverride = false;
    }
    if (hasUserOverride) return undefined;

    fetch('/api/os/boot-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.bootConfig) return;
        const baked = normalizeDesktopSecurityConfig(
          data.bootConfig as Partial<DesktopSecurityConfig>
        );
        setDesktopSecurity(baked);
        setEphemeralMemorySessionOverride(baked.persistentMemoryEnabled);
        setPersistentMemoryActive(baked.persistentMemoryEnabled);
        setBootGateStage((cur) => {
          if (cur === 'splash') {
            return baked.bootSplashEnabled
              ? 'splash'
              : baked.passwordProtectEnabled
                ? 'locked'
                : 'ready';
          }
          if (baked.passwordProtectEnabled) return 'locked';
          return cur;
        });
      })
      .catch(() => {
        // Offline or unavailable
      });

    return () => {
      active = false;
    };
  }, []);

  // Idle Auto-Lock monitor when desktop passphrase lock is armed
  useEffect(() => {
    if (
      bootGateStage !== 'ready' ||
      !desktopSecurity.passwordProtectEnabled ||
      desktopSecurity.autoLockMinutes <= 0
    ) {
      return undefined;
    }
    const timeoutMs = desktopSecurity.autoLockMinutes * 60_000;
    let timerId = window.setTimeout(() => {
      setBootGateStage('locked');
    }, timeoutMs);

    const resetIdleTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setBootGateStage('locked');
      }, timeoutMs);
    };

    const eventsList: Array<keyof WindowEventMap> = [
      'mousemove',
      'keydown',
      'pointerdown',
      'touchstart',
    ];
    for (const evt of eventsList) {
      window.addEventListener(evt, resetIdleTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(timerId);
      for (const evt of eventsList) {
        window.removeEventListener(evt, resetIdleTimer);
      }
    };
  }, [bootGateStage, desktopSecurity.passwordProtectEnabled, desktopSecurity.autoLockMinutes]);

  const handleUpdatePermissions = useCallback((next: PermissionPolicy) => {
    setPermissionPolicy(next);
    if (canPersistWorkspaceRef.current) {
      try {
        window.localStorage.setItem(PLATYPI_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, []);

  const handleToggleSafeMode = useCallback((next: boolean) => {
    setSafeMode(next);
    if (canPersistWorkspaceRef.current) {
      try {
        window.localStorage.setItem(PLATYPI_SAFE_MODE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
    }
    if (next) {
      setContinuousConfig((prev) => ({ ...prev, enabled: false }));
      setRecentLog('Safe / Recovery Mode enabled: continuous scans paused; log inspection and update rollback active.');
    } else {
      setRecentLog('Safe / Recovery Mode disabled: normal PlatyPi modules restored.');
    }
  }, []);

  const handleEnableFullToolAccess = useCallback(() => {
    const unlocked = createFullToolAccessPolicy(permissionPolicy.requireConfirmForMutations);
    handleUpdatePermissions(unlocked);
    if (safeMode) {
      handleToggleSafeMode(false);
    }
    setRecentLog('Full PlatyPiOS tool access enabled across all 6 capabilities.');
    announceToScreenReader('Full PlatyPiOS tool access enabled across all 6 capabilities.');
  }, [
    permissionPolicy.requireConfirmForMutations,
    safeMode,
    handleUpdatePermissions,
    handleToggleSafeMode,
    announceToScreenReader,
  ]);

  const handleLaunchToolFromHub = useCallback(
    (tool: PlatyPiToolSpec, openInTerminal = false) => {
      const destination: NavTab = openInTerminal ? 'terminal' : tool.tabId;
      if ((openInTerminal || tool.tabId === 'terminal') && tool.cliStarterCommand) {
        setPendingKaliCommand({
          command: tool.cliStarterCommand,
          label: tool.name,
          nonce: Date.now(),
        });
      }
      setActiveTab(destination);
      setToolsModalOpen(false);
      announceToScreenReader(
        openInTerminal || tool.tabId === 'terminal'
          ? `Opened Kali CLI for ${tool.name}.`
          : `Opened ${tool.name}.`
      );
      window.setTimeout(() => {
        document.getElementById('main-content')?.focus();
      }, 40);
    },
    [announceToScreenReader]
  );

  const handleRecordToolDeploymentReward = useCallback(
    (payload: {
      toolName: string;
      mode: 'manual' | 'assisted' | 'full-gotchi';
      deployedGotchis: CompanionId[];
      xpPerGotchi: number;
      bondDelta: number;
      summary: string;
    }) => {
      if (payload.deployedGotchis.length > 0) {
        if (payload.xpPerGotchi > 0) {
          setCompanionXp((prev) => {
            const next = { ...prev };
            for (const cid of payload.deployedGotchis) {
              next[cid] = (next[cid] ?? 0) + payload.xpPerGotchi;
            }
            return next;
          });
        }
        if (payload.bondDelta > 0) {
          setVitals((prev) => {
            const next = { ...prev };
            for (const cid of payload.deployedGotchis) {
              const current = next[cid];
              if (current) {
                next[cid] = {
                  ...current,
                  bond: Math.min(100, Math.max(0, current.bond + payload.bondDelta)),
                };
              }
            }
            return next;
          });
        }
      }
      setRecentLog(payload.summary);
      announceToScreenReader(payload.summary);
      playSoundCue('skill-phase-ready', soundPrefsRef.current);
    },
    [announceToScreenReader]
  );

  const handleToggleSoundEffects = useCallback(() => {
    setSoundPrefs((prev) => {
      const next: SoundEffectsPreferences = {
        ...prev,
        enabled: !prev.enabled,
      };
      saveSoundPreferences(next);
      if (next.enabled) {
        playSoundCue('care-pat', next);
      }
      const statusMsg = next.enabled
        ? 'Web Audio API sound effects enabled for companion care, skill completions, and radar warning pulses.'
        : 'Web Audio API sound effects muted.';
      setRecentLog(statusMsg);
      announceToScreenReader(next.enabled ? 'Sound effects unmuted.' : 'Sound effects muted.');
      return next;
    });
  }, [announceToScreenReader]);

  // Unified Android APK mode: 100% standalone on phone Wi-Fi by default + auto pop-up when Pi 5 comes online with SSH
  const [phoneLinkMode, setPhoneLinkMode] = useState<PhoneLinkMode>('standalone-wifi');
  const [pi5SshConfig, setPi5SshConfig] = useState<Pi5SshLinkConfig>(() => {
    try {
      const raw = window.localStorage.getItem(PLATYPI_PI5_LINK_STORAGE_KEY);
      return raw ? normalizePi5SshLinkConfig(JSON.parse(raw)) : { ...DEFAULT_PI5_SSH_LINK_CONFIG };
    } catch {
      return { ...DEFAULT_PI5_SSH_LINK_CONFIG };
    }
  });
  const [pi5OnlinePresence, setPi5OnlinePresence] = useState<Pi5OnlinePresence | null>(null);
  const [pi5SshPopupOpen, setPi5SshPopupOpen] = useState(false);
  const [pi5PopupDismissedHost, setPi5PopupDismissedHost] = useState<string | null>(null);
  const [isProbingPi5Ssh, setIsProbingPi5Ssh] = useState(false);
  const [hostCompanionCount, setHostCompanionCount] = useState<number>(0);
  const pairHandledRef = useRef(false);

  // Hybrid Online/Offline mode: auto-promotes to online when phone has cell/Wi-Fi + reachable server
  const [isDeviceOnline, setIsDeviceOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true
  );
  const [onlineServerOrigin, setOnlineServerOrigin] = useState<string>(() =>
    loadStoredOnlineServerOrigin()
  );

  useEffect(() => {
    const handleOnline = () => setIsDeviceOnline(true);
    const handleOffline = () => setIsDeviceOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isFileProtocolRuntime =
    typeof window !== 'undefined' &&
    String(window.location?.protocol || '').toLowerCase() === 'file:';

  const linkedPi5HttpOrigin =
    phoneLinkMode === 'linked-pi5-ssh'
      ? `http://${pi5OnlinePresence?.host || pi5SshConfig.host}:${pi5SshConfig.httpPort}`
      : '';

  const [cloudSyncModalOpen, setCloudSyncModalOpen] = useState(false);
  const [cloudSyncProfile, setCloudSyncProfile] = useState<CloudSyncProfile>(() =>
    loadStoredCloudSyncProfile()
  );

  const handleUpdateCloudSyncProfile = useCallback((next: CloudSyncProfile) => {
    setCloudSyncProfile(saveStoredCloudSyncProfile(next));
  }, []);

  const hybridConnectivity = resolveHybridConnectivity({
    isFileProtocol: isFileProtocolRuntime,
    navigatorOnline: isDeviceOnline,
    linkedPi5Origin: linkedPi5HttpOrigin,
    configuredOnlineOrigin: onlineServerOrigin,
    bakedDefaultOrigin: DEFAULT_ANDROID_SHARED_URL,
  });

  useEffect(() => {
    try {
      (window as unknown as { __PLATYPI_ONLINE_BASE_URL__?: string }).__PLATYPI_ONLINE_BASE_URL__ =
        hybridConnectivity.apiBaseUrl ?? '';
    } catch {
      // ignore read-only window properties
    }
  }, [hybridConnectivity.apiBaseUrl]);

  const handleSaveOnlineServerOrigin = useCallback((rawOrigin: string) => {
    const saved = saveStoredOnlineServerOrigin(rawOrigin);
    setOnlineServerOrigin(saved);
    setRecentLog(
      saved
        ? `Online server URL saved (${saved}) — app will automatically go online on cell/Wi-Fi.`
        : 'Cleared custom online server URL — using default runtime.'
    );
  }, []);

  const handleUpdatePi5SshConfig = useCallback((patch: Partial<Pi5SshLinkConfig>) => {
    setPi5SshConfig((prev) => {
      const merged = normalizePi5SshLinkConfig({ ...prev, ...patch });
      if (canPersistWorkspaceRef.current) {
        try {
          window.localStorage.setItem(PLATYPI_PI5_LINK_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore storage errors
        }
      }
      return merged;
    });
  }, []);

  const probePi5OnlineAndSsh = useCallback(
    async (opts?: { forcePopup?: boolean; manualScan?: boolean }) => {
      setIsProbingPi5Ssh(true);
      try {
        const targetKind = resolveHostLinkTargetKind(pi5SshConfig.targetKind);
        const targetLabel = formatHostTargetLabel(targetKind);
        const candidates = buildOrderedProbeCandidates(pi5SshConfig);
        const hostsToCheck = opts?.manualScan ? candidates : candidates.slice(0, 2);
        let bestFound: Pi5OnlinePresence | null = null;

        for (const candidate of hostsToCheck) {
          try {
            const resp = await fetch('/api/pi5-os/ssh-probe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                targetKind,
                host: candidate.host,
                sshPort: pi5SshConfig.sshPort,
                httpPort: pi5SshConfig.httpPort,
                sshUser: pi5SshConfig.sshUser,
              }),
            });
            if (!resp.ok) continue;
            const data = (await resp.json()) as Pi5OnlinePresence;
            if (data.offline) {
              setPi5OnlinePresence(data);
              return;
            }
            const ready =
              targetKind === 'windows' || targetKind === 'linux'
                ? data.online && (data.httpReady || data.sshAvailable)
                : data.online && (data.sshAvailable || data.httpReady);
            if (ready) {
              bestFound = data;
              break;
            }
            if (data.online && !bestFound) {
              bestFound = data;
            }
          } catch {
            // Standalone offline / network unreachable — stay silently on phone Wi-Fi mode
          }
        }

        if (bestFound) {
          setPi5OnlinePresence(bestFound);
          if (typeof bestFound.companionCount === 'number') {
            setHostCompanionCount(bestFound.companionCount);
          }
          if (
            opts?.forcePopup ||
            shouldShowPi5LinkPopup({
              mode: phoneLinkMode,
              presence: bestFound,
              dismissedForHost: pi5PopupDismissedHost,
              autoWatchPi5: pi5SshConfig.autoWatchPi5,
              targetKind,
            })
          ) {
            setPi5SshPopupOpen(true);
          }
        } else if (opts?.manualScan) {
          setPi5OnlinePresence({
            targetKind,
            online: false,
            sshAvailable: false,
            httpReady: false,
            host: pi5SshConfig.host,
            sshPort: pi5SshConfig.sshPort,
            httpPort: pi5SshConfig.httpPort,
            sshUser: pi5SshConfig.sshUser,
            transport: pi5SshConfig.preferredTransport,
            sshCommand: buildPi5SshCommand(
              pi5SshConfig.host,
              pi5SshConfig.sshUser,
              pi5SshConfig.sshPort
            ),
            webUrl: `http://${pi5SshConfig.host}:${pi5SshConfig.httpPort}`,
            latencyMs: null,
            checkedAt: new Date().toISOString(),
            statusNote: `${targetLabel} not detected on configured host or default LAN/Hotspot/Tailscale addresses. Check power, Wi-Fi/cable, and OpenSSH/PlatyPi server status.`,
          });
        }
      } finally {
        setIsProbingPi5Ssh(false);
      }
    },
    [pi5SshConfig, phoneLinkMode, pi5PopupDismissedHost]
  );

  // One-scan QR / deep-link auto-pairing (?pair=1&host=...&port=...&kind=...)
  useEffect(() => {
    if (pairHandledRef.current || typeof window === 'undefined') return;
    pairHandledRef.current = true;
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('pair') !== '1') return;
      const rawHost = String(sp.get('host') || '').trim().toLowerCase();
      if (!rawHost || !isAllowedPi5LinkHost(rawHost)) return;
      const rawKind = resolveHostLinkTargetKind(sp.get('kind'));
      const rawPort = clampPort(sp.get('port'), 3000);
      const defaultUser =
        rawKind === 'windows'
          ? 'Administrator'
          : rawKind === 'linux'
            ? 'kali'
            : rawKind === 'galaxy-watch'
              ? 'watch'
              : 'platypi';
      handleUpdatePi5SshConfig({
        targetKind: rawKind,
        host: rawHost,
        httpPort: rawPort,
        sshUser: defaultUser,
      });
      if (isFileProtocolRuntime) {
        const originUrl = `http://${rawHost}:${rawPort}`;
        saveStoredOnlineServerOrigin(originUrl);
        setOnlineServerOrigin(originUrl);
      }
      setPhoneLinkMode('linked-pi5-ssh');
      setRecentLog(
        `Auto-paired with ${formatHostTargetLabel(rawKind)} (${rawHost}:${rawPort}) in Dual-Display mode — host screen stays live.`
      );
      void probePi5OnlineAndSsh({ manualScan: true });
    } catch {
      // Ignore malformed pair parameters
    }
  }, [handleUpdatePi5SshConfig, isFileProtocolRuntime, probePi5OnlineAndSsh]);

  // Real-time Dual-Display host-companion WebSocket bridge (/ws/host-link)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket !== 'function') return;
    let wsUrl = '';
    if (!isFileProtocolRuntime && /^https?:$/i.test(window.location.protocol)) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${proto}//${window.location.host}/ws/host-link`;
    } else if (phoneLinkMode === 'linked-pi5-ssh') {
      const targetHost = pi5OnlinePresence?.host || pi5SshConfig.host;
      if (isAllowedPi5LinkHost(targetHost)) {
        const targetPort = clampPort(pi5OnlinePresence?.httpPort || pi5SshConfig.httpPort, 3000);
        wsUrl = `ws://${targetHost}:${targetPort}/ws/host-link`;
      }
    }
    if (!wsUrl) return;

    let closed = false;
    let socket: WebSocket | null = null;
    let pingTimer: number | null = null;
    try {
      socket = new WebSocket(wsUrl);
      hostLinkSocketRef.current = socket;
      socket.onopen = () => {
        if (closed || !socket) return;
        try {
          socket.send(
            JSON.stringify({
              type: 'companion:hello',
              deviceName: isAndroidDevice ? 'Android APK Companion' : 'Host Workstation Display',
              clientKind: isFileProtocolRuntime ? 'apk' : isAndroidDevice ? 'mobile' : 'host-display',
              targetKind: resolveHostLinkTargetKind(pi5SshConfig.targetKind),
              mode: 'dual-active',
            })
          );
        } catch {
          // Ignore send failure
        }
        pingTimer = window.setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            try {
              socket.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // Ignore ping failure
            }
          }
        }, 25000);
      };
      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data || '{}')) as {
            type?: string;
            companionCount?: number;
            envelope?: GotchiEvolutionSyncEnvelope;
          };
          if (msg.type === 'host-link:state' && typeof msg.companionCount === 'number') {
            setHostCompanionCount(msg.companionCount);
          } else if (msg.type === 'gotchi:evolution-sync' && msg.envelope) {
            window.dispatchEvent(
              new CustomEvent('platypi:incoming-evolution-sync', { detail: msg.envelope })
            );
          }
        } catch {
          // Ignore malformed ws frame
        }
      };
      socket.onerror = () => {
        // Ignore transient WS errors cleanly
      };
    } catch {
      return undefined;
    }

    return () => {
      closed = true;
      if (hostLinkSocketRef.current === socket) {
        hostLinkSocketRef.current = null;
      }
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (socket) {
        try {
          socket.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [
    isFileProtocolRuntime,
    phoneLinkMode,
    pi5OnlinePresence?.host,
    pi5OnlinePresence?.httpPort,
    pi5SshConfig.host,
    pi5SshConfig.httpPort,
    pi5SshConfig.targetKind,
    isAndroidDevice,
  ]);

  const isOfflineApkRuntime =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __PLATYPI_APK_PARITY__?: unknown }).__PLATYPI_APK_PARITY__);

  const adaptivePollPlan = resolveAdaptivePi5PollPlan({
    autoWatchPi5: pi5SshConfig.autoWatchPi5,
    mode: phoneLinkMode,
    transport: inferPi5Transport(
      pi5SshConfig.host,
      resolveHostLinkTargetKind(pi5SshConfig.targetKind)
    ),
    isPageVisible,
    isDeviceOnline,
    isOfflineApkRuntime,
    wakeLockActive,
  });

  // Adaptive background polling: fast on USB-C Direct, balanced on Hotspot, gentle on LAN, paused when hidden/offline
  useEffect(() => {
    if (adaptivePollPlan.paused || !adaptivePollPlan.intervalMs) return;
    const timer = window.setInterval(() => {
      void probePi5OnlineAndSsh({ manualScan: false });
    }, adaptivePollPlan.intervalMs);
    return () => window.clearInterval(timer);
  }, [adaptivePollPlan.paused, adaptivePollPlan.intervalMs, probePi5OnlineAndSsh]);

  const handleOpenPi5SshLinkPopup = useCallback(
    (simulateOnline = false) => {
      if (simulateOnline && (!pi5OnlinePresence || !pi5OnlinePresence.sshAvailable)) {
        setPi5OnlinePresence(buildSimulatedPi5OnlinePresence(pi5SshConfig));
      }
      setPi5SshPopupOpen(true);
    },
    [pi5OnlinePresence, pi5SshConfig]
  );

  const handleSimulatePi5OnlineSsh = useCallback(() => {
    const sim = buildSimulatedPi5OnlinePresence(pi5SshConfig);
    setPi5OnlinePresence(sim);
    setPi5PopupDismissedHost(null);
    setPi5SshPopupOpen(true);
  }, [pi5SshConfig]);

  const handleLinkToPi5Os = useCallback(
    (openKaliCli = false) => {
      const targetKind = resolveHostLinkTargetKind(pi5SshConfig.targetKind);
      const targetName = formatHostTargetLabel(targetKind);
      const shortName =
        targetKind === 'windows' ? 'Windows PC' : targetKind === 'linux' ? 'Linux' : 'Pi 5';
      const targetHost = pi5OnlinePresence?.host || pi5SshConfig.host;
      const sshCmd = buildPi5SshCommand(targetHost, pi5SshConfig.sshUser, pi5SshConfig.sshPort);
      setPhoneLinkMode('linked-pi5-ssh');
      setPi5SshPopupOpen(false);
      setRecentLog(
        `Linked to PlatyPi OS on ${targetName} (${targetHost}:${pi5SshConfig.httpPort}) — Dual-Display active.`
      );
      announceToScreenReader(`Linked to PlatyPi OS on ${targetName} at ${targetHost}.`);
      if (openKaliCli) {
        setPendingKaliCommand({
          command: sshCmd,
          label: `${shortName} SSH (${targetHost})`,
          nonce: Date.now(),
        });
        setActiveTab('terminal');
      }
    },
    [pi5OnlinePresence, pi5SshConfig, announceToScreenReader]
  );

  const handleStayStandalonePhone = useCallback(() => {
    const targetHost = pi5OnlinePresence?.host || pi5SshConfig.host;
    setPi5PopupDismissedHost(targetHost);
    setPi5SshPopupOpen(false);
    setPhoneLinkMode('standalone-wifi');
    setRecentLog('Staying in 100% standalone Android mode using phone Wi-Fi.');
    announceToScreenReader('Staying in standalone mode using phone Wi-Fi.');
  }, [pi5OnlinePresence, pi5SshConfig.host, announceToScreenReader]);

  const handleUnlinkPi5Os = useCallback(() => {
    const targetName = formatHostTargetLabel(resolveHostLinkTargetKind(pi5SshConfig.targetKind));
    setPhoneLinkMode('standalone-wifi');
    setPi5SshPopupOpen(false);
    setRecentLog(`Unlinked from ${targetName} — returned to 100% standalone phone Wi-Fi mode.`);
    announceToScreenReader(`Unlinked from ${targetName}. Returned to standalone phone mode.`);
  }, [pi5SshConfig.targetKind, announceToScreenReader]);

  const handleUpdateA11yPrefs = useCallback(
    (
      updater:
        | AccessibilityPreferences
        | ((prev: AccessibilityPreferences) => AccessibilityPreferences)
    ) => {
      setA11yPrefs((prev) => {
        const candidate = typeof updater === 'function' ? updater(prev) : updater;
        const normalized = normalizeAccessibilityPreferences(candidate);
        if (canPersistWorkspaceRef.current) {
          try {
            window.localStorage.setItem(
              PLATYPI_ACCESSIBILITY_STORAGE_KEY,
              JSON.stringify(normalized)
            );
          } catch {
            // ignore
          }
        }
        return normalized;
      });
    },
    []
  );

  const handleToggleFeatureFlag = useCallback((flagKey: string, enabled: boolean) => {
    setFeatureFlags((prev) => {
      const next = { ...prev, [flagKey]: enabled };
      if (canPersistWorkspaceRef.current) {
        try {
          window.localStorage.setItem(PLATYPI_FEATURE_FLAGS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const handleUpdateProfileSelection = useCallback((mode: InstallModeId, profile: CuratedProfileId) => {
    setInstallMode(mode);
    setSelectedProfile(profile);
    if (canPersistWorkspaceRef.current) {
      try {
        window.localStorage.setItem(
          PLATYPI_ONBOARDING_STORAGE_KEY,
          JSON.stringify({ completed: true, installMode: mode, profileId: profile })
        );
      } catch {
        // ignore
      }
    }
  }, []);

  const handleCopyDiagnostics = useCallback(async () => {
    const report = buildSupportDiagnosticsReport({
      versionName: releaseManifest?.versionName || PLATYPI_OS_VERSION,
      versionCode: releaseManifest?.versionCode ?? 0,
      channel: releaseManifest?.channel || 'stable',
      safeMode,
      activeTab,
      touchMode: {
        active: isTouchModeActive || a11yPrefs.largeTouch,
        panelSize: touchProfile.panelSize,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
      },
      accessibility: {
        highContrast: a11yPrefs.highContrast,
        reducedMotion: a11yPrefs.reducedMotion,
      },
      platform: {
        userAgent: navigator.userAgent,
        online: typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
        runtimeOrigin: window.location.origin,
      },
      verificationSummary: lastVerification?.summary ?? null,
      permissions: {
        networkAccess: permissionPolicy.networkAccess,
        deviceAccess: permissionPolicy.deviceAccess,
        locationAccess: permissionPolicy.locationAccess,
        filesystemWrites: permissionPolicy.filesystemWrites,
        scriptExecution: permissionPolicy.scriptExecution,
        externalToolLaunches: permissionPolicy.externalToolLaunches,
        requireConfirmForMutations: permissionPolicy.requireConfirmForMutations,
      },
      recentEvents: [recentLog].filter(Boolean),
    });
    try {
      await navigator.clipboard.writeText(report);
    } catch {
      downloadTextFile(report, 'platypi-diagnostics.txt', 'text/plain');
    }
    setDiagCopied(true);
    setRecentLog('Copied redacted PlatyPi OS 1.1 support diagnostics to clipboard.');
    window.setTimeout(() => setDiagCopied(false), 2400);
  }, [
    releaseManifest,
    activeTab,
    isTouchModeActive,
    touchProfile.panelSize,
    a11yPrefs.largeTouch,
    a11yPrefs.highContrast,
    a11yPrefs.reducedMotion,
    safeMode,
    lastVerification,
    permissionPolicy,
    recentLog,
  ]);

  // Global Hardware Hotplug & Auto-Detection Engine
  // Automatically detects plugged-in external Wi-Fi, BLE, SDR, GPS, or serial adapters,
  // syncs them into the Hardware Checklist, and pops open the Hardware Manager Window.
  useEffect(() => {
    let isPolling = false;

    const performHardwareScan = async () => {
      if (isPolling) return;
      isPolling = true;
      try {
        const resp = await fetch('/api/hardware/scan');
        if (!resp.ok) return;
        const data = await resp.json();
        if (data?.ok && Array.isArray(data.attached)) {
          const attached = data.attached as HardwareAutoSetupResult[];
          if (attached.length > 0) {
            const currentInv = loadHardwareInventory();
            const { updatedInventory, newlyAddedItems } = mergeDetectedAdaptersIntoInventory(
              currentInv,
              attached
            );

            for (const res of attached) {
              saveHardwareSetupStatus(res);
            }

            if (newlyAddedItems.length > 0) {
              saveHardwareInventory(updatedInventory);
              const names = newlyAddedItems.map((i) => i.name).join(', ');
              setRecentLog(`⚡ Hotplug detected: ${names} added to Hardware Checklist.`);
              setHardwareManagerOpen(true, newlyAddedItems[0].id, { isAutoOpened: true });
            }
          }
        }
      } catch {
        // Dev server / offline fallback
      } finally {
        isPolling = false;
      }
    };

    void performHardwareScan();
    const interval = window.setInterval(performHardwareScan, 5500);
    const onFocus = () => void performHardwareScan();
    window.addEventListener('focus', onFocus);

    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & {
      usb?: {
        addEventListener: (type: 'connect' | 'disconnect', listener: () => void) => void;
        removeEventListener: (type: 'connect' | 'disconnect', listener: () => void) => void;
      };
    }) : undefined;

    const onUsbHotplug = () => {
      void performHardwareScan();
    };

    if (nav?.usb?.addEventListener) {
      nav.usb.addEventListener('connect', onUsbHotplug);
      nav.usb.addEventListener('disconnect', onUsbHotplug);
    }

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      if (nav?.usb?.removeEventListener) {
        nav.usb.removeEventListener('connect', onUsbHotplug);
        nav.usb.removeEventListener('disconnect', onUsbHotplug);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-cp-theme', cyberThemeId);
    document.documentElement.setAttribute('data-cp-layout', layoutId);
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(
        PLATYPI_THEME_STORAGE_KEY,
        JSON.stringify({ themeId: cyberThemeId, layoutId })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cyberThemeId, layoutId, canPersistWorkspace]);

  useEffect(() => {
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(PLATYPI_APPEARANCE_STORAGE_KEY, JSON.stringify(appearances));
    } catch {
      // Ignore storage quota errors
    }
  }, [appearances, canPersistWorkspace]);

  useEffect(() => {
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(CYBER_BOND_STORAGE_KEY, JSON.stringify(cyberBondState));
    } catch {
      // Ignore storage quota errors
    }
  }, [cyberBondState, canPersistWorkspace]);

  useEffect(() => {
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(PLATYPI_MONTHLY_CTF_STORAGE_KEY, JSON.stringify(monthlyCtfState));
    } catch {
      // Ignore storage quota errors
    }
  }, [monthlyCtfState, canPersistWorkspace]);

  useEffect(() => {
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(GOTCHI_SQUAD_STORAGE_KEY, JSON.stringify(gotchiSquadState));
    } catch {
      // Ignore storage quota errors
    }
  }, [gotchiSquadState, canPersistWorkspace]);

  useEffect(() => {
    if (!canPersistWorkspace) return;
    const snapshot: WorkspaceBackupState = {
      version: '3.3',
      exportedAt: new Date().toISOString(),
      activeCompanion,
      companionXp,
      unlockedStages,
      equippedGear,
      appearances,
      themeId: cyberThemeId,
      layoutId,
      vitals,
      skillRuns,
      successfulSkillCounts,
      highGradeOpsCounts,
      operationStreaks,
      domainXp,
      skillMastery,
      operationReceipts,
      lastSkillIds,
      cooldowns,
      rewardedKeys,
      captures,
      checklist,
      events,
      cyberBondState,
      monthlyCtfState,
      gotchiSquadState,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeWorkspaceBackup(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    canPersistWorkspace,
    activeCompanion,
    companionXp,
    unlockedStages,
    equippedGear,
    appearances,
    cyberThemeId,
    layoutId,
    vitals,
    skillRuns,
    successfulSkillCounts,
    highGradeOpsCounts,
    operationStreaks,
    domainXp,
    skillMastery,
    operationReceipts,
    lastSkillIds,
    cooldowns,
    rewardedKeys,
    captures,
    checklist,
    events,
    cyberBondState,
    monthlyCtfState,
    gotchiSquadState,
  ]);

  const awardXp = (companionId: CompanionId, amount: number, reason: string) => {
    if (amount > 0) {
      setCompanionXp((prev) => ({
        ...prev,
        [companionId]: prev[companionId] + amount,
      }));
    }
    setRecentLog(reason);
  };

  const awardGuardedLabXp = (
    companionId: CompanionId,
    rewardKey: string,
    baseXp: number,
    mode: 'one-time' | 'cooldown',
    successReason: string,
    cooldownMs?: number
  ): number => {
    const evalResult = evaluateLabXpReward({
      rewardKey,
      baseXp,
      mode,
      cooldownMs,
      rewardedKeys,
      cooldowns,
      nowMs: Date.now(),
    });

    if (evalResult.grantedXp > 0) {
      setRewardedKeys(evalResult.nextRewardedKeys);
      setCooldowns(evalResult.nextCooldowns);
      awardXp(companionId, evalResult.grantedXp, successReason);
      return evalResult.grantedXp;
    }

    setRecentLog(evalResult.blockedReason ?? 'XP throttled for this repeated action.');
    return 0;
  };

  const handleCareAction = (
    companionId: CompanionId,
    action: CareActionType
  ): { allowed: boolean; message: string } => {
    const nowMs = Date.now();
    const eligibility = checkCareEligibility({
      companionId,
      vitals: vitals[companionId],
      action,
      cooldowns,
      nowMs,
    });

    if (!eligibility.allowed) {
      const msg = eligibility.reason ?? 'Care action currently unavailable.';
      setRecentLog(msg);
      playSoundCue('care-blocked', soundPrefsRef.current);
      return { allowed: false, message: msg };
    }

    const mod = getGotchiModule(companionId);
    const result = applyCareAction(vitals[companionId], action);
    const cooldownKey = getCareCooldownKey(companionId, action);

    setVitals((prev) => ({
      ...prev,
      [companionId]: result.nextVitals,
    }));
    setCooldowns((prev) => ({
      ...prev,
      [cooldownKey]: nowMs + result.cooldownMs,
    }));
    playSoundCue(resolveCareActionCueId(action, true), soundPrefsRef.current);
    awardXp(
      companionId,
      result.xpReward,
      `${mod.profile.name} ${action} care completed (${result.summary}).`
    );
    return { allowed: true, message: result.summary };
  };

  const handleCommitOperationTally = (payload: {
    companionId: CompanionId;
    receipt: OperationTallyReceipt;
    nextVitals: CompanionVitals;
    nextStreak: number;
    nextSkillMasteryPoints: number;
    skillRunRecord: SkillRunRecord;
    sideEffect: OperationWorkspaceSideEffect;
  }) => {
    const {
      companionId,
      receipt,
      nextVitals,
      nextStreak,
      nextSkillMasteryPoints,
      skillRunRecord,
      sideEffect,
    } = payload;
    const nowMs = Date.now();
    const cooldownKey = getSkillCooldownKey(companionId, receipt.skillId);
    const profile =
      COMPANION_PROFILES.find((p) => p.id === companionId) ?? COMPANION_PROFILES[0];

    // Apply real workspace side effects generated by the operation
    if (sideEffect.newCapture) {
      const capToAdd = sideEffect.newCapture;
      setCaptures((prev) => [capToAdd, ...prev]);
    }
    if (sideEffect.resolveAlertId) {
      const alertId = sideEffect.resolveAlertId;
      setEvents((prev) =>
        prev.map((evt) => (evt.id === alertId ? { ...evt, resolved: true } : evt))
      );
    }
    if (sideEffect.completeChecklistId) {
      const itemId = sideEffect.completeChecklistId;
      setChecklist((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, completed: true } : item))
      );
    }

    setVitals((prev) => ({
      ...prev,
      [companionId]: nextVitals,
    }));
    setCooldowns((prev) => ({
      ...prev,
      [cooldownKey]: nowMs + ACTION_COOLDOWN_MS.skill,
    }));
    setLastSkillIds((prev) => ({
      ...prev,
      [companionId]: receipt.skillId,
    }));
    setOperationStreaks((prev) => ({
      ...prev,
      [companionId]: nextStreak,
    }));
    setSkillMastery((prev) => ({
      ...prev,
      [receipt.skillId]: nextSkillMasteryPoints,
    }));
    setDomainXp((prev) => ({
      ...prev,
      [companionId]: {
        analysis: prev[companionId].analysis + receipt.domainXpGained.analysis,
        wireless: prev[companionId].wireless + receipt.domainXpGained.wireless,
        defense: prev[companionId].defense + receipt.domainXpGained.defense,
      },
    }));
    if (receipt.outcome !== 'Partial') {
      setSuccessfulSkillCounts((prev) => ({
        ...prev,
        [companionId]: prev[companionId] + 1,
      }));
    }
    if (receipt.grade === 'S' || receipt.grade === 'A') {
      setHighGradeOpsCounts((prev) => ({
        ...prev,
        [companionId]: prev[companionId] + 1,
      }));
    }
    setOperationReceipts((prev) => [receipt, ...prev].slice(0, 40));
    setSkillRuns((prev) => [skillRunRecord, ...prev].slice(0, 30));

    playSoundCue(
      resolveSkillCompletionCueId(receipt.grade, receipt.outcome),
      soundPrefsRef.current
    );
    awardXp(
      companionId,
      receipt.totalXp,
      `${profile.name} tallied Grade ${receipt.grade} on ${receipt.skillName} (+${receipt.totalXp} XP · +${receipt.bondGained} Bond).`
    );
  };

  const handleTriggerEvolution = (companionId: CompanionId): boolean => {
    const profile =
      COMPANION_PROFILES.find((p) => p.id === companionId) ?? COMPANION_PROFILES[0];
    const currentStage = unlockedStages[companionId];
    const readiness = evaluateDeepEvolutionReadiness({
      profile,
      currentStage,
      xp: companionXp[companionId],
      bond: vitals[companionId].bond,
      successfulSkillRuns: successfulSkillCounts[companionId],
      highGradeOpsCount: highGradeOpsCounts[companionId],
      domainXp: domainXp[companionId],
      equippedTier2GearCount: countEquippedTier2Gear(companionId, equippedGear[companionId]),
      evolutionPoints: monthlyCtfState.evolutionPoints[companionId] ?? 0,
    });

    if (!readiness.canEvolve || !readiness.nextStage) {
      setRecentLog(
        `${profile.name} has not met all Stage ${currentStage + 1} evolution gates yet.`
      );
      playSoundCue('care-blocked', soundPrefsRef.current);
      return false;
    }

    const nextStage = readiness.nextStage;
    setUnlockedStages((prev) => ({
      ...prev,
      [companionId]: nextStage.stage,
    }));
    setVitals((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        energy: Math.min(100, prev[companionId].energy + 15),
        happiness: Math.min(100, prev[companionId].happiness + 15),
      },
    }));
    playSoundCue('evolution-unlock', soundPrefsRef.current);
    setRecentLog(`${profile.name} passed Stage ${nextStage.stage} Evolution Trial: ${nextStage.title}!`);
    return true;
  };

  const handleEquipGear = (companionId: CompanionId, slot: GearSlot, gearId: string) => {
    const mod = getGotchiModule(companionId);
    setEquippedGear((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        [slot]: gearId,
      },
    }));
    playSoundCue('care-equip', soundPrefsRef.current);
    setRecentLog(`Equipped upgraded ${slot} module on ${mod.profile.name}.`);
  };

  const persistCaptureToBackendFolder = useCallback(async (capture: CaptureRecord) => {
    try {
      const prefs = capturesExportPrefsRef.current;
      const b64 =
        capture.rawPcapBase64 && capture.rawPcapBase64.trim().length > 0
          ? capture.rawPcapBase64
          : encodeUint8ArrayToBase64(resolvePcapBytesForCapture(capture).bytes);
      const resp = await fetch('/api/captures/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: capture.filename,
          pcapBase64: b64,
          protocol: capture.protocol,
          dataKind: capture.dataKind,
          frequency: capture.frequency,
          summary: capture.summary,
          sourceLabel: capture.sourceLabel,
          handshakeCount: capture.handshakeCount,
          ssid: capture.ssid,
          bssid: capture.bssid,
          channel: capture.channel,
          rssiDbm: capture.rssiDbm,
          autoExportOnCapture: prefs.autoExportOnCapture,
          formats: prefs.formats,
        }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.stats) setCapturesFolderStats(data.stats);
        setCapturesSyncNonce((n) => n + 1);
      }
    } catch {
      // Offline / sandbox non-blocking
    }
  }, []);

  const handleUpdateCapturesExportPrefs = useCallback(
    (updater: (prev: CapturesFolderExportPrefs) => CapturesFolderExportPrefs) => {
      setCapturesExportPrefs((prev) => {
        const next = normalizeCapturesExportPrefs(updater(prev));
        saveCapturesExportPrefs(next);
        void fetch('/api/captures/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            autoExportOnCapture: next.autoExportOnCapture,
            formats: next.formats,
          }),
        }).catch(() => undefined);
        return next;
      });
    },
    []
  );

  const handleApplyAndReexportAllCaptures = useCallback(async () => {
    setCapturesReexportingAll(true);
    setCapturesSettingsStatus('');
    try {
      const prefs = capturesExportPrefsRef.current;
      const resp = await fetch('/api/captures/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoExportOnCapture: prefs.autoExportOnCapture,
          formats: prefs.formats,
          applyToExisting: true,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok) {
        if (data.stats) setCapturesFolderStats(data.stats);
        setCapturesSyncNonce((n) => n + 1);
        setCapturesSettingsStatus(
          `Saved settings and simultaneously exported checked formats for ${data.reexportedCount ?? 0} existing capture(s) inside ${capturesFolderPath}.`
        );
      } else {
        setCapturesSettingsStatus(data?.error || 'Could not apply settings on backend.');
      }
    } catch {
      setCapturesSettingsStatus('Backend /api/captures/settings unreachable.');
    } finally {
      setCapturesReexportingAll(false);
    }
  }, [capturesFolderPath]);

  const handleAddSampleCapture = useCallback(
    (capture: CaptureRecord, templateKey: string): number => {
      setCaptures((prev) => [capture, ...prev]);
      void persistCaptureToBackendFolder(capture);

      // Route XP to the matching specialist + assist Gotchi based on capture domain
      const routing = routeCaptureToGotchiSquad(capture);
      let totalAwarded = 0;
      routing.awards.forEach((award, idx) => {
        totalAwarded += awardGuardedLabXp(
          award.companionId,
          `capture:${templateKey}:${award.companionId}`,
          award.xp,
          'one-time',
          idx === 0 ? routing.summaryText : award.reason
        );
      });

      // Automatically surface passive defensive advisories for real risk indicators
      const autoDefenseEvent = deriveDefenseEventFromCapture(capture);
      if (autoDefenseEvent) {
        setEvents((prev) => {
          if (prev.some((e) => e.id === autoDefenseEvent.id)) return prev;
          return [autoDefenseEvent, ...prev].slice(0, 60);
        });
      }

      return totalAwarded;
    },
    [rewardedKeys, cooldowns, persistCaptureToBackendFolder]
  );

  // Persist Continuous Wi-Fi ON/OFF toggle, armed captive commands & collected records
  useEffect(() => {
    if (!canPersistWorkspace) return;
    try {
      window.localStorage.setItem(
        CONTINUOUS_WIFI_STORAGE_KEY,
        JSON.stringify({
          config: continuousConfig,
          records: continuousRecords.slice(0, 200),
          sweepCount: continuousSweepCount,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [continuousConfig, continuousRecords, continuousSweepCount, canPersistWorkspace]);

  const runLiveWifiSweep = useCallback(async (opts?: { autoOpen?: boolean }) => {
    if (sweepInFlightRef.current) return;
    sweepInFlightRef.current = true;
    setContinuousIsSweeping(true);
    const nowIso = new Date().toISOString();
    const activeBands = continuousConfigRef.current.sweepBands ?? WIFI_BAND_ORDER;
    const scanUrl = `/api/live/wifi-scan?bands=${encodeURIComponent(activeBands.join(','))}`;
    const runId = startGotchiRun({
      title: 'Continuous Wi-Fi Band Sweep',
      mode: 'continuous',
      gotchiName: 'Platygotchi',
      toolName: 'Continuous Wi-Fi Collector',
      command: `GET ${scanUrl}`,
      plainEnglishStep: formatPlainEnglishStep(
        'Platygotchi',
        'Continuous Wi-Fi Collector',
        'sweeping live wireless bands',
        activeBands.join(', ')
      ),
      input: {
        sweepBands: activeBands,
        pscOnly6Ghz: continuousConfigRef.current.pscOnly6Ghz,
        includeDfs5Ghz: continuousConfigRef.current.includeDfs5Ghz,
        intervalSec: continuousConfigRef.current.intervalSec,
      },
      progressTotal: 1,
      autoOpen: opts?.autoOpen ?? false,
    });
    try {
      const res = await fetch(scanUrl);
      const data = (await res.json()) as {
        hardwareAvailable?: boolean;
        detections?: LiveWifiDetectionInput[];
        bandCounts?: Record<WifiBandId, number>;
        note?: string;
      };
      const incoming = Array.isArray(data.detections) ? data.detections : [];
      const merged = mergeContinuousWifiSweep(
        continuousRecordsRef.current,
        incoming,
        nowIso,
        activeBands
      );
      setContinuousRecords(merged.records);
      setContinuousSweepCount((c) => c + 1);
      setContinuousLastSweepIso(nowIso);

      if (merged.newlyDiscovered.length > 0 && continuousConfigRef.current.autoSaveToCaptures) {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
          now.getHours()
        )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        const preview = merged.newlyDiscovered
          .slice(0, 6)
          .map(
            (r) =>
              `${r.ssid} (${r.bssid}) | ${r.security} | ${r.captiveStatus} | ${r.band} ${r.channel} | ${r.rssiDbm} dBm`
          )
          .join('\n');
        const captiveNew = merged.newlyDiscovered.filter((r) => r.captiveStatus !== 'standard-secured').length;
        const autoCapture: CaptureRecord = {
          id: `cont-wifi-${Date.now()}`,
          filename: `continuous_wifi_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.cap`,
          folder: '/captures/wifi',
          protocol: 'Wi-Fi',
          dataKind: 'wireless-data',
          timestamp: stamp,
          summary: `Continuous scan collected ${merged.newlyDiscovered.length} new Wi-Fi AP(s) (${captiveNew} open/captive)`,
          sizeBytes: Math.max(512, merged.newlyDiscovered.length * 420),
          frequency: '2.4 / 5 / 6 GHz',
          sourceLabel: 'Continuous Passive Wi-Fi Collector',
          framePreview: preview,
          wiresharkFilter: 'http.response.code == 302 || dns.qry.name contains "captive" || wlan.fc.type == 0',
          educationalNotes:
            'Collected automatically by PlatyPi Continuous Passive Wi-Fi & Captive-Portal Scanner (stays ON until turned off).',
          ssid: merged.newlyDiscovered[0]?.ssid,
          bssid: merged.newlyDiscovered[0]?.bssid,
        };
        setCaptures((prev) => [autoCapture, ...prev]);
        void persistCaptureToBackendFolder(autoCapture);
      }

      const pulseNowMs = Date.now();
      if (
        merged.captiveCount > 0 &&
        shouldEmitRadarWarningPulse(lastRadarPulseMsRef.current, pulseNowMs, 'elevated')
      ) {
        lastRadarPulseMsRef.current = pulseNowMs;
        playSoundCue('radar-warning-elevated', soundPrefsRef.current, {
          skipIfSuspended: true,
        });
      } else if (merged.newlyDiscovered.length > 0) {
        playSoundCue('radar-sweep-contact', soundPrefsRef.current, {
          skipIfSuspended: true,
        });
      }

      const noteText =
        incoming.length > 0
          ? `Sweep collected ${incoming.length} live Wi-Fi BSSID(s) (${merged.newlyDiscovered.length} new · ${merged.captiveCount} open/captive flagged).`
          : data.note || 'Sweep completed — no live host Wi-Fi radio detected (zero fake APs added).';
      setContinuousLastSweepNote(noteText);
      finishGotchiRun(runId, {
        status: incoming.length > 0 ? 'completed' : 'warning',
        summary: noteText,
        output: {
          receivedCount: incoming.length,
          newDiscoveries: merged.newlyDiscovered.length,
          captiveFlagged: merged.captiveCount,
          bandCounts: merged.bandCounts ?? data.bandCounts ?? null,
        },
      });
    } catch {
      setContinuousSweepCount((c) => c + 1);
      setContinuousLastSweepIso(nowIso);
      setContinuousLastSweepNote('Could not reach /api/live/wifi-scan on host backend.');
      finishGotchiRun(runId, {
        status: 'error',
        summary: 'Platygotchi could not reach /api/live/wifi-scan on the host backend.',
      });
    } finally {
      sweepInFlightRef.current = false;
      setContinuousIsSweeping(false);
    }
  }, []);

  // Run continuous Wi-Fi scan loop whenever enabled === true until explicitly turned OFF
  useEffect(() => {
    if (!continuousConfig.enabled) return;
    void runLiveWifiSweep();
    const timer = window.setInterval(() => {
      void runLiveWifiSweep();
    }, continuousConfig.intervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [continuousConfig.enabled, continuousConfig.intervalSec, runLiveWifiSweep]);

  const handleToggleContinuousEnabled = () => {
    setContinuousConfig((prev) => {
      const nextEnabled = !prev.enabled;
      setContinuousLastSweepNote(
        nextEnabled
          ? `Continuous Wi-Fi & captive-portal scan turned ON (every ${prev.intervalSec}s) — will stay ON until you turn it OFF.`
          : 'Continuous Wi-Fi & captive-portal scan turned OFF by user.'
      );
      return { ...prev, enabled: nextEnabled };
    });
  };

  const handleChangeContinuousInterval = (sec: 5 | 10 | 15 | 30) => {
    setContinuousConfig((prev) => ({ ...prev, intervalSec: sec }));
  };

  const handleToggleContinuousAutoSave = (checked: boolean) => {
    setContinuousConfig((prev) => ({ ...prev, autoSaveToCaptures: checked }));
  };

  const handleToggleContinuousCommand = (commandId: string) => {
    setContinuousConfig((prev) => ({
      ...prev,
      activeCommandIds: togglePersistentCommandId(prev.activeCommandIds, commandId),
    }));
  };

  const handleToggleContinuousSweepBand = (band: WifiBandId) => {
    setContinuousConfig((prev) => {
      const current = prev.sweepBands ?? WIFI_BAND_ORDER;
      const exists = current.includes(band);
      if (exists && current.length === 1) return prev;
      const next = exists
        ? current.filter((b) => b !== band)
        : WIFI_BAND_ORDER.filter((b) => b === band || current.includes(b));
      return { ...prev, sweepBands: next };
    });
  };

  const handleToggleContinuousPscOnly6Ghz = (checked: boolean) => {
    setContinuousConfig((prev) => ({ ...prev, pscOnly6Ghz: checked }));
  };

  const handleToggleContinuousIncludeDfs5Ghz = (checked: boolean) => {
    setContinuousConfig((prev) => ({ ...prev, includeDfs5Ghz: checked }));
  };

  const handleClearContinuousCollected = () => {
    setContinuousRecords([]);
    setContinuousSweepCount(0);
    setContinuousLastSweepNote('Cleared collected Wi-Fi log.');
  };

  const handleSaveContinuousToCaptures = () => {
    if (continuousRecords.length === 0) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const captiveCount = continuousRecords.filter((r) => r.captiveStatus !== 'standard-secured').length;
    const capture: CaptureRecord = {
      id: `cont-snap-${Date.now()}`,
      filename: `wifi_captive_snapshot_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.cap`,
      folder: '/captures/wifi',
      protocol: 'Wi-Fi',
      timestamp: stamp,
      summary: `Continuous Wi-Fi & captive snapshot (${continuousRecords.length} APs · ${captiveCount} captive/open)`,
      sizeBytes: Math.max(1024, continuousRecords.length * 460),
      frequency: '2.4 / 5 / 6 GHz',
      sourceLabel: 'Continuous Wi-Fi & Captive Collector',
      framePreview: continuousRecords
        .slice(0, 8)
        .map((r) => `${r.ssid} (${r.bssid}) | ${r.security} | ${r.captiveStatus} | Peak ${r.peakRssiDbm} dBm (${r.seenCount}x)`)
        .join('\n'),
      wiresharkFilter: 'http.response.code == 302 || dns.qry.name contains "captive" || dhcp',
      educationalNotes: 'Manual snapshot saved from PlatyPi Continuous Passive Wi-Fi & Captive-Portal Collector.',
    };
    const xp = handleAddSampleCapture(capture, `continuous-wifi-snap-${continuousRecords.length}`);
    setContinuousLastSweepNote(
      xp > 0
        ? `Saved ${capture.filename} to /captures (+${xp} XP Platygotchi bonus).`
        : `Saved ${capture.filename} to /captures.`
    );
  };

  const handleToggleChecklist = (id: string) => {
    const existing = checklist.find((item) => item.id === id);
    const newlyCompleted = existing ? !existing.completed : false;
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
    if (newlyCompleted) {
      awardGuardedLabXp(
        'gatorgotchi',
        `checklist:${id}`,
        18,
        'one-time',
        'Verified workstation hardening control (+18 XP one-time).'
      );
    }
  };

  const handleResolveEvent = (id: string) => {
    setEvents((prev) =>
      prev.map((evt) => (evt.id === id ? { ...evt, resolved: true } : evt))
    );
    awardGuardedLabXp(
      'gatorgotchi',
      `event:${id}`,
      15,
      'one-time',
      'Reviewed defensive hygiene advisory (+15 XP one-time).'
    );
  };

  const handleDispatchPrompt = (promptText: string) => {
    setIncomingPrompt(promptText);
    setActiveTab('assistant');
  };

  const handleNavigateTabWithCommand = (tabId: string, cliCommand?: string) => {
    if (cliCommand && tabId === 'terminal') {
      setPendingKaliCommand({
        command: cliCommand,
        label: 'Agent Playbook Command',
        nonce: Date.now(),
      });
    } else if (cliCommand) {
      setPendingKaliCommand({
        command: cliCommand,
        label: 'Suggested Gear Command',
        nonce: Date.now(),
      });
    }
    setActiveTab(tabId as NavTab);
  };

  const handleUpdateAppearance = (companionId: CompanionId, patch: Partial<GotchiAppearance>) => {
    setAppearances((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        ...patch,
      },
    }));
  };

  const handleResetAppearance = (companionId: CompanionId) => {
    setAppearances((prev) => ({
      ...prev,
      [companionId]: { ...DEFAULT_GOTCHI_APPEARANCES[companionId] },
    }));
    setRecentLog(`Reset ${companionId} skin, hair, and headwear to factory default.`);
  };

  const handleSelectCyberTheme = (nextThemeId: CyberpunkThemeId, syncLayout = false) => {
    const theme = getCyberpunkTheme(nextThemeId);
    setCyberThemeId(theme.id);
    if (syncLayout) {
      setLayoutId(theme.defaultLayout);
    }
    setRecentLog(`Applied cyberpunk theme: ${theme.name}.`);
  };

  const handleSelectLayout = (nextLayoutId: CyberpunkLayoutId) => {
    setLayoutId(nextLayoutId);
    setRecentLog(`Switched workspace layout to ${nextLayoutId}.`);
  };

  const handleUpdateCallsign = (callsign: string) => {
    const cleaned = callsign.trim().slice(0, 32) || 'Operator';
    setCyberBondState((prev) => ({ ...prev, operatorCallsign: cleaned }));
    setRecentLog(`Synced operator callsign as "${cleaned}" across all 7 cyber pets.`);
  };

  const handleSelectHatLens = (companionId: CompanionId, lens: CyberHatLens) => {
    setCyberBondState((prev) => ({
      ...prev,
      activeHatLens: { ...prev.activeHatLens, [companionId]: lens },
    }));
    setRecentLog(`Switched ${companionId} cyber intelligence lens to ${lens}.`);
  };

  const handleRunBondRitual = (
    companionId: CompanionId,
    ritualId: BondRitualId
  ): { ok: boolean; message: string } => {
    const nowMs = Date.now();
    const curVitals = vitals[companionId];
    const check = checkBondRitualEligibility({
      companionId,
      ritualId,
      vitals: curVitals,
      cooldowns,
      nowMs,
    });
    if (!check.allowed) {
      playSoundCue('care-blocked', soundPrefsRef.current);
      return { ok: false, message: check.reason };
    }
    const ritualDef = BOND_RITUALS.find((r) => r.id === ritualId) ?? BOND_RITUALS[0];
    const memories = cyberBondState.bondMemories[companionId] ?? [];
    const drills = cyberBondState.completedDrillIds[companionId] ?? [];
    const bondTier = evaluateBondTier({
      bondScore: curVitals.bond,
      memoryCount: memories.length,
      completedDrillCount: drills.length,
    });
    const applied = applyBondRitual({
      companionId,
      ritualId,
      vitals: curVitals,
      cyberIq: cyberBondState.cyberIq[companionId],
      hatLens: cyberBondState.activeHatLens[companionId],
      operatorCallsign: cyberBondState.operatorCallsign,
      memories,
      bondTier,
    });

    setVitals((prev) => ({ ...prev, [companionId]: applied.nextVitals }));
    setCooldowns((prev) => ({
      ...prev,
      [`bond:${companionId}:${ritualId}`]: nowMs + ritualDef.cooldownMs,
    }));
    setCyberBondState((prev) => ({
      ...prev,
      cyberIq: { ...prev.cyberIq, [companionId]: applied.nextCyberIq },
      bondStreaks: {
        ...prev.bondStreaks,
        [companionId]: (prev.bondStreaks[companionId] ?? 0) + 1,
      },
      ritualLogs: {
        ...prev.ritualLogs,
        [companionId]: [applied.receipt, ...(prev.ritualLogs[companionId] ?? [])].slice(0, 12),
      },
    }));
    playSoundCue('care-ritual', soundPrefsRef.current);
    awardXp(
      companionId,
      applied.xpEarned,
      `${applied.receipt.ritualLabel} with ${companionId}: +${applied.xpEarned} XP, ${applied.receipt.iqSummary}.`
    );
    return { ok: true, message: applied.receipt.companionReply };
  };

  const handleAddMemory = (
    companionId: CompanionId,
    text: string,
    category: MemoryCategory
  ): { ok: boolean; error?: string } => {
    const existing = cyberBondState.bondMemories[companionId] ?? [];
    const res = addCompanionMemory(existing, text, category);
    if (!res.ok) return { ok: false, error: res.error };

    setCyberBondState((prev) => ({
      ...prev,
      bondMemories: { ...prev.bondMemories, [companionId]: res.entries },
    }));
    setVitals((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        bond: Math.min(100, prev[companionId].bond + 2),
        happiness: Math.min(100, prev[companionId].happiness + 2),
      },
    }));
    setRecentLog(`Saved personal memory note for ${companionId} (+2 Bond).`);
    return { ok: true };
  };

  const handleRemoveMemory = (companionId: CompanionId, memoryId: string) => {
    setCyberBondState((prev) => ({
      ...prev,
      bondMemories: {
        ...prev.bondMemories,
        [companionId]: (prev.bondMemories[companionId] ?? []).filter((m) => m.id !== memoryId),
      },
    }));
  };

  const handleSubmitCyberDrill = (
    companionId: CompanionId,
    drill: CyberIntelligenceDrill,
    selectedOptionId: string
  ) => {
    const curVitals = vitals[companionId];
    const memories = cyberBondState.bondMemories[companionId] ?? [];
    const completed = cyberBondState.completedDrillIds[companionId] ?? [];
    const bondTier = evaluateBondTier({
      bondScore: curVitals.bond,
      memoryCount: memories.length,
      completedDrillCount: completed.length,
    });
    const outcome = evaluateCyberDrillSubmission({
      drill,
      selectedOptionId,
      alreadyMastered: completed.includes(drill.id),
      bondTier,
    });

    setVitals((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        bond: Math.min(100, prev[companionId].bond + outcome.bondEarned),
        happiness: Math.min(100, prev[companionId].happiness + (outcome.correct ? 4 : 1)),
      },
    }));

    setCyberBondState((prev) => {
      const curIq = prev.cyberIq[companionId];
      const nextIq = {
        red:
          drill.discipline === 'red-team'
            ? Math.min(1000, curIq.red + outcome.iqEarned)
            : curIq.red,
        blue:
          drill.discipline === 'blue-team'
            ? Math.min(1000, curIq.blue + outcome.iqEarned)
            : curIq.blue,
        ethical:
          drill.discipline === 'ethical-hacker'
            ? Math.min(1000, curIq.ethical + outcome.iqEarned)
            : curIq.ethical,
      };
      const nextCompleted =
        outcome.correct && !prev.completedDrillIds[companionId].includes(drill.id)
          ? [...prev.completedDrillIds[companionId], drill.id]
          : prev.completedDrillIds[companionId];
      const nextCodex =
        outcome.codexUnlocked && !prev.learnedCodex[companionId].includes(outcome.codexUnlocked)
          ? [outcome.codexUnlocked, ...prev.learnedCodex[companionId]]
          : prev.learnedCodex[companionId];
      return {
        ...prev,
        cyberIq: { ...prev.cyberIq, [companionId]: nextIq },
        completedDrillIds: { ...prev.completedDrillIds, [companionId]: nextCompleted },
        learnedCodex: { ...prev.learnedCodex, [companionId]: nextCodex },
      };
    });

    playSoundCue(outcome.correct ? 'drill-complete' : 'care-blocked', soundPrefsRef.current);
    awardXp(
      companionId,
      outcome.xpEarned,
      outcome.correct
        ? `${companionId} completed ${drill.mitreOrOwaspRef} drill (+${outcome.iqEarned} IQ, +${outcome.xpEarned} XP, +${outcome.bondEarned} Bond).`
        : `${companionId} reviewed ${drill.mitreOrOwaspRef} debrief (+${outcome.iqEarned} IQ).`
    );
    return outcome;
  };

  const handleRecordConversationTurn = (companionId: CompanionId, turn: CompanionChatTurn) => {
    setCyberBondState((prev) => ({
      ...prev,
      conversationHistory: {
        ...prev.conversationHistory,
        [companionId]: [...(prev.conversationHistory[companionId] ?? []), turn].slice(-12),
      },
    }));
  };

  const handleClearConversationHistory = (companionId: CompanionId) => {
    setCyberBondState((prev) => ({
      ...prev,
      conversationHistory: { ...prev.conversationHistory, [companionId]: [] },
    }));
  };

  const handleRevealCtfHint = (companionId: CompanionId, challengeId: string, level: 1 | 2) => {
    const key = `${companionId}:${challengeId}`;
    setMonthlyCtfState((prev) => ({
      ...prev,
      revealedHints: {
        ...prev.revealedHints,
        [key]: Math.max(prev.revealedHints[key] ?? 0, level) as 1 | 2,
      },
    }));
  };

  const handleSubmitCtfFlag = (
    companionId: CompanionId,
    challenge: MonthlyCtfChallenge,
    submittedFlag: string
  ) => {
    const existingSolved = monthlyCtfState.solvedByCompanion[companionId] ?? [];
    const alreadySolved = existingSolved.some((r) => r.challengeId === challenge.id);
    const hintKey = `${companionId}:${challenge.id}`;
    const usedHint2 = (monthlyCtfState.revealedHints[hintKey] ?? 0) >= 2;
    const memories = cyberBondState.bondMemories[companionId] ?? [];
    const completedDrills = cyberBondState.completedDrillIds[companionId] ?? [];
    const bondTier = evaluateBondTier({
      bondScore: vitals[companionId].bond,
      memoryCount: memories.length,
      completedDrillCount: completedDrills.length,
    });

    const progressKey = `${companionId}:${challenge.id}`;
    const currentStageIndex = monthlyCtfState.challengeProgress[progressKey] ?? 0;

    const outcome = verifyCtfFlagSubmission({
      challenge,
      submittedFlag,
      currentStageIndex,
      alreadySolved,
      usedHint2,
      bondIqBonusPercent: bondTier.iqBonusPercent,
    });

    if (!outcome.ok || outcome.alreadySolved) {
      if (!outcome.ok) {
        playSoundCue('care-blocked', soundPrefsRef.current);
      }
      return { ...outcome, seasonBonusUnlocked: false };
    }

    if (outcome.stageAdvanced) {
      setMonthlyCtfState((prev) => ({
        ...prev,
        challengeProgress: {
          ...prev.challengeProgress,
          [progressKey]: outcome.currentStageIndex,
        },
      }));
      playSoundCue('ctf-solve', soundPrefsRef.current);
      return { ...outcome, seasonBonusUnlocked: false };
    }

    const season = getMonthlyCtfSeason(challenge.monthKey);
    const nextSolvedForCompanion = [
      {
        challengeId: challenge.id,
        monthKey: challenge.monthKey,
        companionId,
        solvedAt: new Date().toISOString(),
        xpAwarded: outcome.xpAwarded,
        epAwarded: outcome.epAwarded,
        usedHint2,
      },
      ...existingSolved,
    ];
    const solvedIdsSet = new Set(nextSolvedForCompanion.map((r) => r.challengeId));
    const alreadyClaimedSeason = (monthlyCtfState.claimedMonthBonuses[companionId] ?? []).includes(
      challenge.monthKey
    );
    const seasonBonusUnlocked =
      !alreadyClaimedSeason && season.challenges.every((c) => solvedIdsSet.has(c.id));

    const totalXpAward = outcome.xpAwarded + (seasonBonusUnlocked ? season.completionBonusXp : 0);
    const totalEpAward = outcome.epAwarded + (seasonBonusUnlocked ? season.completionBonusEp : 0);

    setMonthlyCtfState((prev) => ({
      ...prev,
      evolutionPoints: {
        ...prev.evolutionPoints,
        [companionId]: (prev.evolutionPoints[companionId] ?? 0) + totalEpAward,
      },
      solvedByCompanion: {
        ...prev.solvedByCompanion,
        [companionId]: nextSolvedForCompanion,
      },
      challengeProgress: {
        ...prev.challengeProgress,
        [progressKey]: challenge.stages.length - 1,
      },
      claimedMonthBonuses: seasonBonusUnlocked
        ? {
            ...prev.claimedMonthBonuses,
            [companionId]: Array.from(
              new Set([...(prev.claimedMonthBonuses[companionId] ?? []), challenge.monthKey])
            ),
          }
        : prev.claimedMonthBonuses,
    }));

    setVitals((prev) => ({
      ...prev,
      [companionId]: {
        ...prev[companionId],
        bond: Math.min(100, prev[companionId].bond + outcome.bondAwarded),
        happiness: Math.min(100, prev[companionId].happiness + 6),
      },
    }));

    setCyberBondState((prev) => {
      const curIq = prev.cyberIq[companionId];
      const nextIq = {
        red:
          challenge.discipline === 'red-team'
            ? Math.min(1000, curIq.red + outcome.iqAwarded)
            : curIq.red,
        blue:
          challenge.discipline === 'blue-team'
            ? Math.min(1000, curIq.blue + outcome.iqAwarded)
            : curIq.blue,
        ethical:
          challenge.discipline === 'ethical-hacker'
            ? Math.min(1000, curIq.ethical + outcome.iqAwarded)
            : curIq.ethical,
      };
      return {
        ...prev,
        cyberIq: { ...prev.cyberIq, [companionId]: nextIq },
      };
    });

    playSoundCue(seasonBonusUnlocked ? 'skill-complete-s' : 'ctf-solve', soundPrefsRef.current);
    awardXp(
      companionId,
      totalXpAward,
      seasonBonusUnlocked
        ? `${companionId} swept the ${season.monthName} Monthly CTF (+${totalXpAward} XP, +${totalEpAward} EP)!`
        : `${companionId} captured ${challenge.title} (+${outcome.xpAwarded} XP, +${outcome.epAwarded} EP, +${outcome.bondAwarded} Bond).`
    );

    return {
      ...outcome,
      seasonBonusUnlocked,
    };
  };

  const handleChangePreferredSquadCap = (cap: SquadSizeCap) => {
    setGotchiSquadState((prev) => ({
      ...prev,
      preferredSquadCap: cap,
    }));
  };

  const handleDeploySquadOperation = (
    plan: SquadAssemblyPlan,
    missionTitle: string
  ): { receipt: SquadMissionReceipt; summary: string } => {
    const { nextState, receipt } = recordSquadCollaboration({
      squadState: gotchiSquadState,
      plan,
      missionTitle,
    });
    setGotchiSquadState(nextState);

    const members = receipt.squadMembers;

    // Award XP to every Gotchi in the squad
    setCompanionXp((prev) => {
      const updated = { ...prev };
      for (const id of members) {
        updated[id] = (updated[id] ?? 0) + receipt.xpPerMember;
      }
      return updated;
    });

    // Award Evolution Points (EP) to every Gotchi in the squad
    setMonthlyCtfState((prev) => {
      const nextEp = { ...prev.evolutionPoints };
      for (const id of members) {
        nextEp[id] = (nextEp[id] ?? 0) + receipt.epPerMember;
      }
      return {
        ...prev,
        evolutionPoints: nextEp,
      };
    });

    // Boost Bond & Happiness for every participating Gotchi
    setVitals((prev) => {
      const updated = { ...prev };
      for (const id of members) {
        updated[id] = {
          ...updated[id],
          bond: Math.min(100, updated[id].bond + receipt.bondPerMember),
          happiness: Math.min(100, updated[id].happiness + 5),
        };
      }
      return updated;
    });

    // Cross-train Red/Blue/Ethical IQ for every participating Gotchi
    const iqGain = 8 + members.length * 2;
    setCyberBondState((prev) => {
      const nextIq = { ...prev.cyberIq };
      for (const id of members) {
        const cur = nextIq[id] ?? { red: 30, blue: 30, ethical: 30 };
        nextIq[id] = {
          red: Math.min(1000, cur.red + iqGain),
          blue: Math.min(1000, cur.blue + iqGain),
          ethical: Math.min(1000, cur.ethical + iqGain),
        };
      }
      return {
        ...prev,
        cyberIq: nextIq,
      };
    });

    const squadLabel = members.map(getCompanionDisplayName).join(' + ');
    const summary =
      members.length > 1
        ? `${squadLabel} completed "${receipt.title}" — their pairwise chemistry grew stronger!`
        : `${getCompanionDisplayName(plan.leadCompanionId)} completed "${receipt.title}" solo!`;
    setRecentLog(summary);
    playSoundCue('skill-complete-a', soundPrefsRef.current);

    return { receipt, summary };
  };

  const handleConsultSquadInChat = (
    leadId: CompanionId,
    consultedIds: CompanionId[],
    topic: string
  ) => {
    if (consultedIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const cleanTopic = topic.trim().slice(0, 68) || 'live multi-tier chat consult';
    setGotchiSquadState((prev) => {
      const nextPairs = { ...prev.pairSynergies };
      for (const otherId of consultedIds) {
        if (otherId === leadId) continue;
        const key = makeGotchiPairKey(leadId, otherId);
        const cur = nextPairs[key];
        if (!cur) continue;
        nextPairs[key] = {
          ...cur,
          score: Math.min(100, cur.score + 4),
          sharedOps: cur.sharedOps + 1,
          lastWorkedAt: nowIso,
          sharedNote: `Consulted together in live chat: "${cleanTopic}".`,
        };
      }
      return {
        ...prev,
        pairSynergies: nextPairs,
      };
    });
  };

  const buildCurrentWorkspaceSnapshotJson = useCallback((): string => {
    const snapshot: WorkspaceBackupState = {
      version: '3.3',
      exportedAt: new Date().toISOString(),
      activeCompanion,
      companionXp,
      unlockedStages,
      equippedGear,
      appearances,
      themeId: cyberThemeId,
      layoutId,
      vitals,
      skillRuns,
      successfulSkillCounts,
      highGradeOpsCounts,
      operationStreaks,
      domainXp,
      skillMastery,
      operationReceipts,
      lastSkillIds,
      cooldowns,
      rewardedKeys,
      captures,
      checklist,
      events: events.map((e) => (e.id === 'evt-04' ? { ...e, resolved: true } : e)),
      cyberBondState,
      monthlyCtfState,
      gotchiSquadState,
    };
    return serializeWorkspaceBackup(snapshot);
  }, [
    activeCompanion,
    companionXp,
    unlockedStages,
    equippedGear,
    appearances,
    cyberThemeId,
    layoutId,
    vitals,
    skillRuns,
    successfulSkillCounts,
    highGradeOpsCounts,
    operationStreaks,
    domainXp,
    skillMastery,
    operationReceipts,
    lastSkillIds,
    cooldowns,
    rewardedKeys,
    captures,
    checklist,
    events,
    cyberBondState,
    monthlyCtfState,
    gotchiSquadState,
  ]);

  const handleSaveToUsb = () => {
    const json = buildCurrentWorkspaceSnapshotJson();
    downloadTextFile(json, 'platypi_usb_snapshot.json', 'application/json;charset=utf-8');

    setEvents((prev) => prev.map((e) => (e.id === 'evt-04' ? { ...e, resolved: true } : e)));
    setUsbMessage('Saved portable snapshot (platypi_usb_snapshot.json) ready for USB storage.');
    setRecentLog('Exported portable workspace backup for USB drive.');
  };

  const handleDownloadPortableZip = async () => {
    setUsbMessage('Downloading PlatyPi-USB.zip via verified chunked transfer...');
    const res = await downloadFromEndpoint('/api/portable-bundle', 'PlatyPi-USB.zip', {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setUsbMessage(
          `Downloading PlatyPi-USB.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    if (res.ok) {
      const sizeLabel = formatDownloadSize(res.bytes);
      setUsbMessage(
        `Verified valid PKZIP archive ${res.filename}${sizeLabel ? ` (${sizeLabel})` : ''}. Extract to your flash drive (E:\\) and double-click E:\\PlatyPi.exe — use the Save button in the Verified Downloads dock if your browser held the auto-save prompt.`
      );
    } else {
      setUsbMessage(res.error);
    }
  };

  const applyWorkspaceSnapshotObject = useCallback(
    (data: WorkspaceBackupState) => {
      setActiveCompanion(
        COMPANION_PROFILES.some((p) => p.id === data.activeCompanion)
          ? data.activeCompanion
          : 'platygotchi'
      );
      setCompanionXp(mergeCompanionRecord(DEFAULT_XP, data.companionXp));
      setUnlockedStages(mergeCompanionRecord(INITIAL_UNLOCKED_STAGES, data.unlockedStages));
      if (data.equippedGear) {
        setEquippedGear(mergeCompanionRecord(INITIAL_EQUIPPED_GEAR, data.equippedGear));
      }
      if (data.appearances) {
        setAppearances(mergeCompanionRecord(DEFAULT_GOTCHI_APPEARANCES, data.appearances));
      }
      if (data.themeId) setCyberThemeId(data.themeId);
      if (data.layoutId) setLayoutId(data.layoutId);
      if (data.vitals) {
        setVitals(mergeCompanionRecord(INITIAL_VITALS, data.vitals));
      }
      if (data.skillRuns) setSkillRuns(data.skillRuns);
      setSuccessfulSkillCounts(
        mergeCompanionRecord(DEFAULT_SUCCESSFUL_SKILL_COUNTS, data.successfulSkillCounts)
      );
      setHighGradeOpsCounts(
        mergeCompanionRecord(DEFAULT_HIGH_GRADE_OPS_COUNTS, data.highGradeOpsCounts)
      );
      setOperationStreaks(
        mergeCompanionRecord(DEFAULT_OPERATION_STREAKS, data.operationStreaks)
      );
      setDomainXp(mergeCompanionRecord(INITIAL_DOMAIN_XP, data.domainXp));
      setSkillMastery(data.skillMastery ?? INITIAL_SKILL_MASTERY);
      setOperationReceipts(data.operationReceipts ?? []);
      setLastSkillIds(mergeCompanionRecord(DEFAULT_LAST_SKILL_IDS, data.lastSkillIds));
      setCooldowns(data.cooldowns ?? {});
      setRewardedKeys(data.rewardedKeys ?? []);
      setCaptures(data.captures);
      setChecklist(data.checklist);
      setEvents(data.events);
      if (data.cyberBondState) {
        setCyberBondState(normalizeCyberBondState(data.cyberBondState));
      }
      if (data.monthlyCtfState) {
        setMonthlyCtfState(normalizeMonthlyCtfState(data.monthlyCtfState));
      }
      if (data.gotchiSquadState) {
        setGotchiSquadState(normalizeGotchiSquadState(data.gotchiSquadState));
      }
    },
    []
  );

  // Debounced background cross-device auto-sync (>= 6s) when enabled & online
  useEffect(() => {
    if (!cloudSyncProfile.autoSync || !hybridConnectivity.isOnline) return;
    const check = validateCloudSyncCode(cloudSyncProfile.syncCode);
    if (!check.valid) return;
    const snapshotJson = buildCurrentWorkspaceSnapshotJson();
    const digest = computeSnapshotDigest(snapshotJson);
    if (digest === cloudSyncProfile.lastSnapshotDigest) return;

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(buildHybridApiUrl('/api/cloud-sync/push', hybridConnectivity.apiBaseUrl), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            syncCode: check.normalized,
            deviceLabel: cloudSyncProfile.deviceLabel,
            snapshotJson,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; updatedAt?: string };
        if (data.ok && data.updatedAt) {
          handleUpdateCloudSyncProfile({
            ...cloudSyncProfile,
            lastSyncedAt: data.updatedAt,
            lastSnapshotDigest: digest,
          });
        }
      } catch {
        // Offline or unreachable — retry cleanly on next state change
      }
    }, 6000);

    return () => window.clearTimeout(timer);
  }, [
    cloudSyncProfile,
    hybridConnectivity.isOnline,
    hybridConnectivity.apiBaseUrl,
    buildCurrentWorkspaceSnapshotJson,
    handleUpdateCloudSyncProfile,
  ]);

  // Unified Monotonic Gotchi Evolution Sync (Android Phone App <-> Galaxy Watch App <-> OS Images)
  const applyIncomingEvolutionEnvelope = useCallback(
    (incomingEnv: GotchiEvolutionSyncEnvelope, originLabel?: string) => {
      const detected = detectGotchiSyncDeviceSource();
      const localEnv = createInitialGotchiEvolutionEnvelope({
        activeCompanion,
        unlockedStages,
        companionXp,
        vitals,
        source: detected.source,
        deviceLabel: detected.deviceLabel,
        revision: evolutionRevisionRef.current,
      });
      const mergedRes = mergeGotchiEvolutionEnvelopes(localEnv, incomingEnv);
      evolutionRevisionRef.current = mergedRes.merged.revision;
      if (mergedRes.localUpdated) {
        setUnlockedStages(mergedRes.merged.unlockedStages);
        setCompanionXp(mergedRes.merged.companionXp);
        setVitals(mergedRes.merged.vitals);
        if (mergedRes.promotedCompanions.length > 0) {
          const lead = mergedRes.promotedCompanions[0];
          const badge = formatCompanionStageBadge(lead.companionId, lead.toStage);
          const srcLabel = originLabel || formatGotchiSyncSourceLabel(incomingEnv.lastSource);
          const msg = `Synced evolution from ${srcLabel}: ${badge}!`;
          setRecentLog(msg);
          setEvolutionSyncStatus({
            syncing: false,
            lastSyncedAt: new Date().toISOString(),
            lastSource: incomingEnv.lastSource,
            lastDeviceLabel: incomingEnv.lastDeviceLabel || srcLabel,
            lastMessage: msg,
          });
          playSoundCue('evolution-unlock', soundPrefsRef.current);
          return mergedRes;
        }
      }
      setEvolutionSyncStatus((prev) => ({
        ...prev,
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        lastSource: mergedRes.merged.lastSource,
        lastDeviceLabel: mergedRes.merged.lastDeviceLabel,
        lastMessage: mergedRes.localUpdated
          ? `Merged latest Gotchi XP & stats from ${originLabel || formatGotchiSyncSourceLabel(incomingEnv.lastSource)}.`
          : prev.lastMessage,
      }));
      return mergedRes;
    },
    [activeCompanion, unlockedStages, companionXp, vitals]
  );

  const applyIncomingEvoRef = useRef(applyIncomingEvolutionEnvelope);
  applyIncomingEvoRef.current = applyIncomingEvolutionEnvelope;

  const pushGotchiEvolutionSync = useCallback(
    async (opts?: { manual?: boolean; forcePullOnly?: boolean }) => {
      const detected = detectGotchiSyncDeviceSource();
      const localEnv = createInitialGotchiEvolutionEnvelope({
        activeCompanion,
        unlockedStages,
        companionXp,
        vitals,
        source: detected.source,
        deviceLabel: detected.deviceLabel,
        revision: evolutionRevisionRef.current,
      });
      const digest = buildEvolutionSummaryDigest(localEnv);
      if (!opts?.manual && !opts?.forcePullOnly && digest === lastPushedEvoDigestRef.current) {
        return;
      }

      if (opts?.manual) {
        setEvolutionSyncStatus((prev) => ({
          ...prev,
          syncing: true,
          lastMessage: 'Syncing Gotchi evolutions across Phone, Watch & OS Images…',
        }));
      }

      // Persist local copy for offline APK / cross-tab handoff
      try {
        window.localStorage.setItem(PLATYPI_EVOLUTION_SYNC_STORAGE_KEY, JSON.stringify(localEnv));
      } catch {
        // Ignore quota errors
      }
      try {
        evoBroadcastRef.current?.postMessage({ type: 'gotchi:evolution-sync', envelope: localEnv });
      } catch {
        // Ignore broadcast error
      }
      if (
        !opts?.forcePullOnly &&
        hostLinkSocketRef.current &&
        hostLinkSocketRef.current.readyState === WebSocket.OPEN
      ) {
        try {
          hostLinkSocketRef.current.send(
            JSON.stringify({ type: 'gotchi:evolution-sync', envelope: localEnv })
          );
        } catch {
          // Ignore closing socket
        }
      }

      try {
        const endpointUrl = buildHybridApiUrl('/api/gotchi/evolution-sync', hybridConnectivity.apiBaseUrl);
        const res = await fetch(endpointUrl, {
          method: opts?.forcePullOnly ? 'GET' : 'POST',
          headers: opts?.forcePullOnly ? undefined : { 'Content-Type': 'application/json' },
          body: opts?.forcePullOnly ? undefined : JSON.stringify({ envelope: localEnv }),
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          envelope?: GotchiEvolutionSyncEnvelope;
        };
        if (data.ok && data.envelope) {
          lastPushedEvoDigestRef.current = buildEvolutionSummaryDigest(data.envelope);
          const mergedRes = applyIncomingEvoRef.current(
            data.envelope,
            formatGotchiSyncSourceLabel(data.envelope.lastSource)
          );
          if (opts?.manual && !mergedRes.localUpdated) {
            setEvolutionSyncStatus({
              syncing: false,
              lastSyncedAt: new Date().toISOString(),
              lastSource: data.envelope.lastSource,
              lastDeviceLabel: data.envelope.lastDeviceLabel,
              lastMessage: 'Evolutions synced across Android Phone, Galaxy Watch & OS Images.',
            });
          }
        }
      } catch {
        if (opts?.manual) {
          setEvolutionSyncStatus((prev) => ({
            ...prev,
            syncing: false,
            lastMessage: 'Saved locally — reconnect to Phone, Watch, or Host :3000 to sync remotely.',
          }));
        }
      }
    },
    [activeCompanion, unlockedStages, companionXp, vitals, hybridConnectivity.apiBaseUrl]
  );

  const pushEvoRef = useRef(pushGotchiEvolutionSync);
  pushEvoRef.current = pushGotchiEvolutionSync;

  // Listen for live WebSocket & BroadcastChannel evolution updates
  useEffect(() => {
    const onIncomingEvent = (e: Event) => {
      const env = (e as CustomEvent<GotchiEvolutionSyncEnvelope>).detail;
      if (env) applyIncomingEvoRef.current(env);
    };
    window.addEventListener('platypi:incoming-evolution-sync', onIncomingEvent);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(GOTCHI_EVOLUTION_BROADCAST_CHANNEL);
        evoBroadcastRef.current = channel;
        channel.onmessage = (evt) => {
          const data = evt.data as { type?: string; envelope?: GotchiEvolutionSyncEnvelope };
          if (data?.type === 'gotchi:evolution-sync' && data.envelope) {
            applyIncomingEvoRef.current(data.envelope, 'Paired Tab / Watch');
          }
        };
      } catch {
        // Ignore BroadcastChannel restriction
      }
    }

    // Initial pull + merge on startup
    void pushEvoRef.current({ forcePullOnly: true });

    return () => {
      window.removeEventListener('platypi:incoming-evolution-sync', onIncomingEvent);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
        evoBroadcastRef.current = null;
      }
    };
  }, []);

  // Auto-sync Gotchi evolutions whenever unlockedStages or companionXp updates
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void pushEvoRef.current({ manual: false });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [unlockedStages, companionXp, activeCompanion]);

  const handleLoadFromUsb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseWorkspaceBackup(String(reader.result ?? ''));
      if (!result.ok) {
        setUsbMessage(result.error);
        return;
      }
      applyWorkspaceSnapshotObject(result.data);
      setUsbMessage(`Restored portable snapshot from ${file.name}.`);
      setRecentLog(`Loaded USB workspace snapshot (${file.name}).`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetWorkspace = () => {
    setActiveCompanion('platygotchi');
    setCompanionXp(DEFAULT_XP);
    setUnlockedStages(INITIAL_UNLOCKED_STAGES);
    setVitals(INITIAL_VITALS);
    setCyberBondState(createInitialCyberBondState());
    setMonthlyCtfState(createInitialMonthlyCtfState());
    setGotchiSquadState(createInitialGotchiSquadState());
    setSkillRuns([]);
    setSuccessfulSkillCounts(DEFAULT_SUCCESSFUL_SKILL_COUNTS);
    setHighGradeOpsCounts(DEFAULT_HIGH_GRADE_OPS_COUNTS);
    setOperationStreaks(DEFAULT_OPERATION_STREAKS);
    setDomainXp(INITIAL_DOMAIN_XP);
    setSkillMastery(INITIAL_SKILL_MASTERY);
    setOperationReceipts([]);
    setLastSkillIds(DEFAULT_LAST_SKILL_IDS);
    setCooldowns({});
    setRewardedKeys([]);
    setEquippedGear(INITIAL_EQUIPPED_GEAR);
    setAppearances(DEFAULT_GOTCHI_APPEARANCES);
    setCyberThemeId('outback-chrome');
    setLayoutId('canopy');
    setCaptures(INITIAL_CAPTURES);
    setChecklist(INITIAL_DEFENSE_CHECKLIST);
    setEvents(INITIAL_DEFENSE_EVENTS);
    setUsbMessage('Cockpit reset to default seed state.');
    setRecentLog('Outback cockpit reset to initial defaults.');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(CYBER_BOND_STORAGE_KEY);
      window.localStorage.removeItem(PLATYPI_MONTHLY_CTF_STORAGE_KEY);
      window.localStorage.removeItem(GOTCHI_SQUAD_STORAGE_KEY);
      window.localStorage.removeItem(PLATYPI_APPEARANCE_STORAGE_KEY);
      window.localStorage.removeItem(PLATYPI_THEME_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleUpdateDesktopSecurity = useCallback((next: DesktopSecurityConfig) => {
    const saved = saveDesktopSecurityConfig(next);
    setDesktopSecurity(saved);
    setEphemeralMemorySessionOverride(saved.persistentMemoryEnabled);
    setPersistentMemoryActive(saved.persistentMemoryEnabled);
  }, []);

  const handleToggleSessionPersistentMemory = useCallback(
    (nextPersistent: boolean) => {
      setEphemeralMemorySessionOverride(nextPersistent);
      setPersistentMemoryActive(nextPersistent);
      const saved = saveDesktopSecurityConfig({
        ...desktopSecurity,
        persistentMemoryEnabled: nextPersistent,
      });
      setDesktopSecurity(saved);
      setRecentLog(
        nextPersistent
          ? 'Persistent Memory enabled: captures, XP, and workspace changes will save locally.'
          : 'Ephemeral RAM Mode active: new session edits will not persist to local storage.'
      );
    },
    [desktopSecurity]
  );

  const handleReplayBootSplash = useCallback(() => {
    setBootGateStage('splash');
  }, []);

  const handleLockDesktopNow = useCallback(() => {
    if (desktopSecurity.passwordProtectEnabled) {
      setBootGateStage('locked');
    }
  }, [desktopSecurity.passwordProtectEnabled]);

  const handleWipePersistentMemoryAndReset = useCallback(() => {
    clearPersistentWorkspaceMemory();
    handleResetWorkspace();
    const resetSecurity = saveDesktopSecurityConfig({
      ...DEFAULT_DESKTOP_SECURITY_CONFIG,
      bootSplashEnabled: desktopSecurity.bootSplashEnabled,
      bootSplashTheme: desktopSecurity.bootSplashTheme,
      bootSplashDurationMs: desktopSecurity.bootSplashDurationMs,
      persistentMemoryEnabled: true,
      passwordProtectEnabled: false,
      passwordHashHex: null,
      passwordSaltHex: null,
      passwordHint: '',
    });
    setDesktopSecurity(resetSecurity);
    setEphemeralMemorySessionOverride(true);
    setPersistentMemoryActive(true);
    setBootGateStage('ready');
    setRecentLog('Cleared all saved workspace memory and reset desktop security defaults.');
  }, [desktopSecurity]);

  const containerWidthClass =
    layoutId === 'tactical-hud' ? 'max-w-[1520px]' : 'max-w-7xl';
  const isLeftRail = layoutId === 'left-rail';

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#EDF2F7] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-[#E65C2E] border-t-transparent animate-spin mb-4" />
        <h1 className="text-xl font-bold tracking-tight mb-2">PlatyPi OS 1.1 Android Workspace</h1>
        <p className="text-sm text-slate-400 max-w-md">
          Initializing offline USB mass storage OTG flasher & cyber-companion workspace...
        </p>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#EDF2F7] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold text-red-400 mb-2">Initialization Warning</h1>
        <p className="text-sm text-slate-300 mb-4">{initError}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-[#E65C2E] text-white rounded-lg font-semibold hover:bg-orange-600 transition"
        >
          Reload Workspace
        </button>
      </div>
    );
  }

  if (watchModeActive) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#020617] text-slate-100 flex items-center justify-center p-6 text-sm">
            Loading Galaxy Watch Mode...
          </div>
        }
      >
        <GalaxyWatchModeView
          variant="standalone"
          activeCompanion={activeCompanion}
          companionXp={companionXp}
          unlockedStages={unlockedStages}
          vitals={vitals}
          cooldowns={cooldowns}
          onSelectCompanion={setActiveCompanion}
          onCareAction={handleCareAction}
          onAwardWatchXp={awardXp}
          syncStatus={evolutionSyncStatus}
          onTriggerEvolutionSync={() => void pushGotchiEvolutionSync({ manual: true })}
          onExitWatchMode={() => {
            setWatchModeActive(false);
            try {
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                if (url.searchParams.has('watch')) {
                  url.searchParams.delete('watch');
                  window.history.replaceState({}, '', url.toString());
                }
              }
            } catch {
              // ignore
            }
          }}
        />
      </Suspense>
    );
  }

  if (bootGateStage !== 'ready') {
    return (
      <CyberBootSplashLock
        stage={bootGateStage}
        config={desktopSecurity}
        versionName={releaseManifest?.versionName || PLATYPI_OS_VERSION}
        reducedMotion={a11yPrefs.reducedMotion}
        enableCrashIntro={true}
        persistentMemoryActive={persistentMemoryActive}
        soundEnabled={soundPrefs.enabled}
        onToggleSound={handleToggleSoundEffects}
        onFinishSplash={() => {
          setBootGateStage(desktopSecurity.passwordProtectEnabled ? 'locked' : 'ready');
        }}
        onUnlockSuccess={() => {
          setBootGateStage('ready');
        }}
        onReplayBootSplash={handleReplayBootSplash}
        onTogglePersistentMemory={handleToggleSessionPersistentMemory}
        onResetAndWipeMemory={handleWipePersistentMemoryAndReset}
      />
    );
  }

  return (
    <div
      data-cp-theme={cyberThemeId}
      data-cp-layout={layoutId}
      data-touch-mode={isTouchModeActive || a11yPrefs.largeTouch ? 'on' : 'off'}
      data-touch-size={touchProfile.panelSize}
      data-contrast={a11yPrefs.highContrast ? 'high' : 'normal'}
      data-reduced-motion={a11yPrefs.reducedMotion ? 'on' : 'off'}
      data-text-scale={a11yPrefs.textScale}
      data-readable-spacing={a11yPrefs.readableSpacing ? 'on' : 'off'}
      data-strong-focus={a11yPrefs.strongFocus ? 'on' : 'off'}
      data-screen-fit={resolvedFit.activeMode}
      data-screen-scale={Math.round(effectiveScale * 100)}
      style={{
        ...(screenFitPrefs.safeAreaPadding
          ? {
              paddingTop: 'max(env(safe-area-inset-top, 0px), 0px)',
              paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 0px)',
              paddingLeft: 'max(env(safe-area-inset-left, 0px), 0px)',
              paddingRight: 'max(env(safe-area-inset-right, 0px), 0px)',
            }
          : {}),
      }}
      className={`min-h-screen flex ${
        isLeftRail ? 'flex-col md:flex-row' : 'flex-col'
      } cockpit-canvas text-[var(--cp-text)] overflow-x-clip`}
    >
      {/* WCAG Skip-to-Main Link (visible on keyboard focus) */}
      <a
        href="#main-content"
        data-testid="skip-to-main-link"
        onClick={(e) => {
          e.preventDefault();
          const mainEl = document.getElementById('main-content');
          mainEl?.focus();
          mainEl?.scrollIntoView({ behavior: a11yPrefs.reducedMotion ? 'auto' : 'smooth' });
        }}
        className="skip-to-main"
      >
        Skip to main content
      </a>

      {/* Global Screen-Reader Live Region */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="sr-announcer"
        className="sr-only"
      >
        {srAnnouncement}
      </div>

      {/* Top Bar (used in Canopy & Tactical HUD, and on mobile viewports for Left Rail) */}
      <header
        className={`sticky top-0 z-30 bg-[var(--cp-surface-alt)]/92 backdrop-blur-md border-b border-[var(--cp-border)] ${
          isLeftRail ? 'md:hidden' : ''
        }`}
      >
        <div
          className={`${
            layoutId === 'tactical-hud' ? 'max-w-[1560px]' : 'max-w-[1440px]'
          } mx-auto px-3 sm:px-4 lg:px-5 h-16 flex items-center justify-between gap-2 xl:gap-3`}
        >
          {/* Zone 1: Single-element Brand Wordmark + Official Firmware Crest + Current Build */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="inline-flex items-center gap-2 font-display text-base xl:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)]"
          >
            <img
              src="/src/assets/images/platypi_firmware_logo_1796663874803.jpg"
              alt="PlatyPi Firmware Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-[var(--cp-border)] shrink-0"
            />
            <span>PlatyPi</span>
            <span
              data-testid="header-build-badge"
              className="hidden 2xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--cp-surface)] border border-[var(--cp-border)] font-mono text-[10px] font-medium text-[var(--cp-secondary)] tracking-normal"
              title={`PlatyPi OS 1.1 · v${releaseManifest?.versionName || PLATYPI_OS_VERSION}`}
            >
              v{releaseManifest?.versionName || PLATYPI_OS_VERSION}
            </span>
          </button>

          {/* Zone 2: 6 Core Workspace links (single-line, zero overflow) */}
          <nav
            aria-label="Primary workspace navigation"
            className="hidden lg:flex items-center gap-3 xl:gap-5 text-xs font-medium shrink-0"
          >
            {CORE_WORKSPACES.map((ws) => {
              const isActive = getWorkspaceForTab(activeTab).id === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  data-testid={`nav-workspace-${ws.id}`}
                  onClick={() => setActiveTab(ws.defaultTab)}
                  aria-current={isActive ? 'page' : undefined}
                  style={isActive ? { borderColor: 'var(--cp-accent)' } : undefined}
                  className={`py-2 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--cp-accent)] ${
                    isActive
                      ? 'text-[#F8FAFC] font-semibold'
                      : 'border-transparent text-[var(--cp-muted)] hover:text-[#F8FAFC]'
                  }`}
                >
                  {ws.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Streamlined primary controls + Quick Utilities popover on desktop */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="header-wifi-monitor-btn"
              onClick={() => openPacketViewerWindow({ initialView: 'packets' })}
              title="Open Unified Wi-Fi Monitor (Live Packets, Channel Hopper, Handshakes & Deauth Detector)"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-cyan-500/45 bg-cyan-950/35 hover:bg-cyan-900/50 text-cyan-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Wi-Fi Monitor</span>
            </button>

            <button
              type="button"
              data-testid="header-pi5-link-btn"
              onClick={() => handleOpenPi5SshLinkPopup(false)}
              aria-label={
                phoneLinkMode === 'linked-pi5-ssh'
                  ? `${formatHostTargetLabel(resolveHostLinkTargetKind(pi5SshConfig.targetKind))} link active — manage connection`
                  : 'Open Pi 5, Windows PC, or Linux Host Link'
              }
              title={
                phoneLinkMode === 'linked-pi5-ssh'
                  ? `Linked to ${formatHostTargetLabel(resolveHostLinkTargetKind(pi5SshConfig.targetKind))} (${pi5OnlinePresence?.host || pi5SshConfig.host}) · Dual Display Active`
                  : hostCompanionCount > 0
                    ? `${hostCompanionCount} companion(s) paired · Dual Display Active`
                    : 'Link Android to Raspberry Pi 5, Windows PC, or Linux'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                phoneLinkMode === 'linked-pi5-ssh' || hostCompanionCount > 1
                  ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                  : pi5OnlinePresence?.online && (pi5OnlinePresence?.httpReady || pi5OnlinePresence?.sshAvailable)
                    ? 'bg-[#0B2A27] border-[#14B8A6]/60 text-[#5EEAD4]'
                    : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[#3A4B5E]'
              }`}
            >
              <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">
                {(() => {
                  const tk = resolveHostLinkTargetKind(pi5SshConfig.targetKind);
                  const short = tk === 'windows' ? 'PC' : tk === 'linux' ? 'Linux' : 'Pi 5';
                  if (phoneLinkMode === 'linked-pi5-ssh') return `${short} Linked`;
                  if (hostCompanionCount > 1) return `Dual (${hostCompanionCount})`;
                  return tk === 'windows' ? 'Win PC' : short;
                })()}
              </span>
            </button>

            <HardwareManagerButton
              variant="header"
              onNavigateToChecklist={() => setActiveTab('hardware')}
            />

            {/* Grouped Quick Utilities Popover (SFX, Touch, Cloud, Scale, PWA, Live Feed, Lock) */}
            <div ref={headerUtilitiesRef} className="relative hidden sm:block shrink-0">
              <button
                type="button"
                data-testid="header-utilities-toggle"
                onClick={() => setHeaderUtilitiesOpen((v) => !v)}
                aria-expanded={headerUtilitiesOpen}
                aria-haspopup="menu"
                aria-label="Open quick desktop utilities"
                title="Quick Utilities (Audio, Touch, Cloud Sync, Scale, Gotchi Feed, Lock)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  headerUtilitiesOpen
                    ? 'bg-[#162231] border-cyan-400/60 text-white'
                    : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[#3A4B5E]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                <span className="hidden xl:inline">Tools</span>
              </button>

              {headerUtilitiesOpen && (
                <div
                  role="menu"
                  data-testid="header-utilities-popover"
                  className="absolute right-0 mt-2 w-64 rounded-xl border border-[#2B3A4E] bg-[#0B1119] shadow-[0_20px_50px_rgba(0,0,0,0.85)] p-2 space-y-1 z-50"
                >
                  <button
                    type="button"
                    data-testid="sound-effects-toggle"
                    data-touch-exempt="true"
                    onClick={handleToggleSoundEffects}
                    aria-pressed={soundPrefs.enabled}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#141E2B]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {soundPrefs.enabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      )}
                      <span>Sound Effects</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">
                      {soundPrefs.enabled ? 'ON' : 'Muted'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="toggle-touch-mode"
                    onClick={() => {
                      handleToggleTouchMode();
                      setHeaderUtilitiesOpen(false);
                    }}
                    aria-pressed={isTouchModeActive}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#141E2B]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <TabletSmartphone className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      <span>Touch Dock</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">
                      {isTouchModeActive ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="header-cloud-sync-btn"
                    onClick={() => {
                      setCloudSyncModalOpen(true);
                      setHeaderUtilitiesOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#141E2B]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {hybridConnectivity.isOnline ? (
                        <Cloud className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      ) : (
                        <CloudOff className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      )}
                      <span>Cloud &amp; Online Sync</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {cloudSyncProfile.syncCode ? 'Synced' : hybridConnectivity.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="toggle-screen-fit"
                    data-touch-exempt="true"
                    onClick={() => {
                      setScreenFitModalOpen(true);
                      setHeaderUtilitiesOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#141E2B]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LayoutGrid className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                      <span>Display Scale</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">
                      {Math.round(effectiveScale * 100)}%
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="header-capture-settings-btn"
                    onClick={() => {
                      setCaptureSettingsModalOpen(true);
                      setHeaderUtilitiesOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#141E2B]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Settings2 className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                      <span>Capture Export Settings</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#5EEAD4]">
                      /captures
                    </span>
                  </button>

                  <div className="px-1 py-1 border-t border-[#1D2838] flex items-center justify-between gap-1.5">
                    <GotchiLiveFeedButton variant="header" />
                    <PWAInstallButton
                      compact
                      onOpenAndroidPackager={() => {
                        setActiveTab('guide');
                        setHeaderUtilitiesOpen(false);
                      }}
                    />
                  </div>

                  {desktopSecurity.passwordProtectEnabled && (
                    <button
                      type="button"
                      data-testid="desktop-header-lock-btn"
                      onClick={() => {
                        setHeaderUtilitiesOpen(false);
                        handleLockDesktopNow();
                      }}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#14B8A6]/40 bg-[#0B2A27]/60 hover:bg-[#0B2A27] text-xs font-semibold text-[#5EEAD4]"
                    >
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lock Desktop Now</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSaveToUsb}
              style={{
                backgroundColor: 'var(--cp-accent)',
                color: 'var(--cp-accent-fg)',
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)]"
            >
              <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden 2xl:inline">Save to USB</span>
              <span className="2xl:hidden">Save USB</span>
            </button>

            <button
              type="button"
              data-testid="mobile-menu-toggle"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 rounded-lg border border-[var(--cp-border)] bg-[#11161D] text-[#CBD5E1] hover:bg-[#1A232E]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer — 6 Core Workspaces, active sub-tab jump, & quick controls */}
        {mobileMenuOpen && (() => {
          const activeWs = getWorkspaceForTab(activeTab);
          const activeSubTabs = getSubTabsForWorkspace(activeWs.id);
          return (
            <nav
              aria-label="Mobile workspace navigation"
              data-testid="mobile-nav-drawer"
              className="lg:hidden border-t border-[var(--cp-border)] bg-[var(--cp-surface-alt)] px-3.5 py-3.5 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0F14] border border-[#1E293B] text-[11px] font-mono">
                <span className={hybridConnectivity.isOnline ? 'text-[#5EEAD4]' : 'text-amber-300'}>
                  {hybridConnectivity.isOnline ? '● Online (Cell/Wi-Fi)' : '● Offline Local'}
                </span>
                <span className="text-slate-400 truncate">
                  {phoneLinkMode === 'linked-pi5-ssh'
                    ? `${formatHostTargetLabel(resolveHostLinkTargetKind(pi5SshConfig.targetKind))} Linked`
                    : 'Standalone'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CORE_WORKSPACES.map((ws) => {
                  const isActive = activeWs.id === ws.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      data-testid={`mobile-workspace-${ws.id}`}
                      onClick={() => {
                        setActiveTab(ws.defaultTab);
                        setMobileMenuOpen(false);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      style={
                        isActive
                          ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                          : undefined
                      }
                      className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap text-left transition-colors ${
                        isActive
                          ? ''
                          : 'bg-[#161E28] text-[#CBD5E1] hover:bg-[#1F2B39]'
                      }`}
                    >
                      {ws.label}
                    </button>
                  );
                })}
              </div>

              {activeSubTabs.length > 1 && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--cp-border)]">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--cp-muted)] px-0.5">
                    {activeWs.label} Views
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeSubTabs.map((sub) => {
                      const isSubActive = activeTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(sub.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            isSubActive
                              ? 'border-[#14B8A6] bg-[#0B2A27] text-[#5EEAD4]'
                              : 'border-[#24303D] bg-[#0B0F14] text-slate-300 hover:border-[#334155]'
                          }`}
                        >
                          {sub.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[var(--cp-border)]">
                <button
                  type="button"
                  data-testid="mobile-open-wifi-monitor-btn"
                  onClick={() => {
                    openPacketViewerWindow({ initialView: 'packets' });
                    setMobileMenuOpen(false);
                  }}
                  className="col-span-2 sm:col-span-3 min-h-[44px] px-3 py-2 rounded-lg border border-cyan-500/50 bg-cyan-950/40 text-xs font-bold text-cyan-200 inline-flex items-center justify-center gap-2"
                >
                  <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Unified Wi-Fi Monitor (Packets · Handshakes · Deauth)</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-open-pi5-screen-btn"
                  onClick={() => {
                    setPi5PhoneDisplayOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="col-span-2 sm:col-span-3 min-h-[44px] px-3 py-2 rounded-lg border border-[#14B8A6] bg-[#0B2A27] text-xs font-bold text-[#5EEAD4] inline-flex items-center justify-center gap-2"
                >
                  <MonitorSmartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Phone Dual Touchscreen (Pi 5 / Win / Linux)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenPi5SshLinkPopup(false);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-[#5EEAD4] inline-flex items-center gap-2"
                >
                  <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {phoneLinkMode === 'linked-pi5-ssh' ? 'Host Linked' : 'Host Link'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-cloud-sync-btn"
                  onClick={() => {
                    setCloudSyncModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-[#5EEAD4] inline-flex items-center gap-2"
                >
                  {hybridConnectivity.isOnline ? (
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  )}
                  <span>{cloudSyncProfile.syncCode ? 'Cloud Synced' : 'Cloud Sync'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleSoundEffects}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-slate-200 inline-flex items-center gap-2"
                >
                  {soundPrefs.enabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                  <span>{soundPrefs.enabled ? 'Sound ON' : 'Sound Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleToggleTouchMode();
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-slate-200 inline-flex items-center gap-2"
                >
                  <TabletSmartphone className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  <span>{isTouchModeActive ? 'Touch ON' : 'Touch Dock'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScreenFitModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-slate-200 inline-flex items-center gap-2"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  <span>Fit: {Math.round(effectiveScale * 100)}%</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-capture-settings-btn"
                  onClick={() => {
                    setCaptureSettingsModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-[#24303D] bg-[#0B0F14] text-xs font-semibold text-slate-200 inline-flex items-center gap-2"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#E65C2E] shrink-0" aria-hidden="true" />
                  <span>Export Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSaveToUsb();
                    setMobileMenuOpen(false);
                  }}
                  style={{
                    backgroundColor: 'var(--cp-accent)',
                    color: 'var(--cp-accent-fg)',
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2"
                >
                  <HardDriveDownload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Save to USB</span>
                </button>
                {desktopSecurity.passwordProtectEnabled && (
                  <button
                    type="button"
                    data-testid="mobile-lock-desktop-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLockDesktopNow();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-[#14B8A6]/60 bg-[#0B2A27] text-xs font-semibold text-[#5EEAD4] inline-flex items-center gap-2"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Lock Desktop</span>
                  </button>
                )}
                <div className="flex items-center">
                  <PWAInstallButton
                    compact
                    onOpenAndroidPackager={() => {
                      setActiveTab('guide');
                      setMobileMenuOpen(false);
                    }}
                  />
                </div>
              </div>
            </nav>
          );
        })()}
      </header>

      {/* Netrunner Left Sidebar Rail (desktop when layoutId === 'left-rail') */}
      {isLeftRail && (
        <aside
          data-testid="netrunner-left-rail"
          aria-label="Netrunner command sidebar"
          className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen bg-[var(--cp-surface-alt)] border-r border-[var(--cp-border)] p-5 justify-between gap-6"
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--cp-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap"
              >
                <img
                  src="/src/assets/images/platypi_firmware_logo_1796663874803.jpg"
                  alt="PlatyPi Firmware Crest"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover border border-[var(--cp-border)] shrink-0"
                />
                <span>PlatyPi</span>
              </button>
              <span className="text-[11px] font-mono text-[var(--cp-secondary)]">
                S{unlockedStages[activeCompanion]}
              </span>
            </div>

            <nav aria-label="Sidebar workspace navigation" className="space-y-1">
              {CORE_WORKSPACES.map((ws) => {
                const isActive = getWorkspaceForTab(activeTab).id === ws.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    data-testid={`rail-workspace-${ws.id}`}
                    onClick={() => setActiveTab(ws.defaultTab)}
                    aria-current={isActive ? 'page' : undefined}
                    style={
                      isActive
                        ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                        : undefined
                    }
                    className={`w-full text-left px-3 py-2.5 min-h-[44px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap flex items-center justify-between gap-2 ${
                      isActive
                        ? 'font-semibold'
                        : 'text-[var(--cp-muted)] hover:text-[#F8FAFC] hover:bg-white/5'
                    }`}
                  >
                    <span>{ws.label}</span>
                    <span className="text-[11px] font-mono opacity-65 tabular-nums">
                      {ws.subTabs.length}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Quick Theme & Layout Switcher inside Netrunner Rail */}
            <div className="pt-4 border-t border-[var(--cp-border)] space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
                <Palette className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
                <span>Cyber Theme</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {CYBERPUNK_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    title={theme.name}
                    aria-label={`Select ${theme.name} theme`}
                    onClick={() => handleSelectCyberTheme(theme.id, false)}
                    className={`h-6 rounded border transition-transform ${
                      cyberThemeId === theme.id
                        ? 'border-white scale-105'
                        : 'border-white/20 opacity-80 hover:opacity-100'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${theme.swatches.bg} 35%, ${theme.swatches.accent} 70%, ${theme.swatches.secondary} 100%)`,
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC] pt-1">
                <LayoutGrid className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
                <span>Layout Mode</span>
              </div>
              <div className="flex flex-col gap-1">
                {CYBERPUNK_LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleSelectLayout(l.id)}
                    className={`px-2.5 py-1.5 rounded text-left text-xs transition-colors ${
                      layoutId === l.id
                        ? 'bg-white/10 text-[#F8FAFC] font-semibold'
                        : 'text-[var(--cp-muted)] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleToggleTouchMode}
              aria-pressed={isTouchModeActive}
              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                isTouchModeActive
                  ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                  : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white'
              }`}
            >
              <TabletSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
              {isTouchModeActive ? 'Touch Dock ON' : 'Touch Mode'}
            </button>
            {desktopSecurity.passwordProtectEnabled && (
              <button
                type="button"
                onClick={handleLockDesktopNow}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border border-[#24303D] bg-[#11161D] hover:bg-[#17202B] text-[#5EEAD4] whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Lock Desktop
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveToUsb}
              style={{
                backgroundColor: 'var(--cp-accent)',
                color: 'var(--cp-accent-fg)',
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap"
            >
              <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
              Save to USB
            </button>
          </div>
        </aside>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Safe / Recovery Mode Persistent Banner */}
        {safeMode && (
          <div
            role="region"
            aria-label="Safe and recovery mode active"
            className="bg-amber-950/90 border-b border-amber-500/50"
          >
            <div
              className={`${containerWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs`}
            >
              <div className="flex flex-wrap items-center gap-2.5 text-amber-100">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="font-mono font-semibold text-amber-300">
                  SAFE / RECOVERY MODE ACTIVE
                </span>
                <span className="text-amber-100/90">
                  Optional services &amp; continuous scans paused. Log inspection, installation verification, and atomic update rollback remain available.
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeTab !== 'control-center' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('control-center')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-amber-400/50 text-amber-200 hover:bg-amber-500/20"
                  >
                    Open Recovery Center
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleSafeMode(false)}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                >
                  Exit Safe Mode
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Persistent Live Strip when Linked to Raspberry Pi 5, Windows PC, or Linux PlatyPi OS */}
        {phoneLinkMode === 'linked-pi5-ssh' && (() => {
          const linkedTarget = resolveHostLinkTargetKind(pi5SshConfig.targetKind);
          const linkedLabel = formatHostTargetLabel(linkedTarget);
          const activeHost = pi5OnlinePresence?.host || pi5SshConfig.host;
          return (
            <div
              role="region"
              aria-label={`Linked to ${linkedLabel} PlatyPi OS`}
              data-testid="pi5-linked-ssh-banner"
              className="bg-[#0B1E1D] border-b border-[#14B8A6]/45"
            >
              <div
                className={`${containerWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs`}
              >
                <div className="flex flex-wrap items-center gap-3 text-[#CCFBF1]">
                  <span className="font-mono font-semibold text-[#5EEAD4]">
                    {linkedTarget === 'windows'
                      ? 'LINKED TO PLATYPI OS (WINDOWS PC)'
                      : linkedTarget === 'linux'
                        ? 'LINKED TO PLATYPI OS (LINUX)'
                        : 'LINKED TO PLATYPI OS (PI 5 SSH)'}
                  </span>
                  <span className="font-mono text-[#9FB0C3]">
                    {linkedTarget === 'windows' || linkedTarget === 'linux'
                      ? `http://${activeHost}:${pi5SshConfig.httpPort}`
                      : buildPi5SshCommand(
                          activeHost,
                          pi5SshConfig.sshUser,
                          pi5SshConfig.sshPort
                        )}
                  </span>
                  <span className="font-mono text-[11px] text-[#5EEAD4]/90">
                    · Dual-Display Active (Host screen stays live{hostCompanionCount > 0 ? ` · ${hostCompanionCount} synced` : ''})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPi5LiveTakeover({
                        url: `http://${activeHost}:${pi5SshConfig.httpPort}/?touch=1&kiosk=1`,
                        hostLabel: `${activeHost}:${pi5SshConfig.httpPort}`,
                        deviceLabel: linkedLabel,
                      })
                    }
                    className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#14B8A6] text-[#042F2E] hover:bg-[#0D9488] whitespace-nowrap shrink-0"
                  >
                    Open Live Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLinkToPi5Os(true)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#14B8A6]/45 text-[#5EEAD4] hover:bg-[#14B8A6]/15 whitespace-nowrap shrink-0"
                  >
                    Open SSH in Kali CLI
                  </button>
                  <button
                    type="button"
                    data-testid="pi5-banner-unlink-btn"
                    onClick={handleUnlinkPi5Os}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded border border-slate-600 text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Return to Standalone
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Persistent Live Strip when Continuous Wi-Fi Scan is ON */}
        {continuousConfig.enabled && (
          <div
            role="region"
            aria-label="Active continuous Wi-Fi scan status"
            className="bg-[#0D1A1E] border-b border-[var(--cp-secondary)]/40"
          >
            <div
              className={`${containerWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs`}
            >
              <div className="flex flex-wrap items-center gap-3 text-[#CCFBF1]">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#2DD4BF]">
                  <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                  CONTINUOUS WI-FI SCAN ON
                </span>
                <span className="text-[#9FB0C3] font-mono tabular-nums">
                  Sweeps: {continuousSweepCount} · APs: {continuousRecords.length} · Armed Captive Cmds:{' '}
                  {continuousConfig.activeCommandIds.length} · Every {continuousConfig.intervalSec}s
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeTab !== 'captures' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('captures')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#14B8A6]/45 text-[#5EEAD4] hover:bg-[#14B8A6]/15 transition-colors"
                  >
                    Open Collector
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleContinuousEnabled}
                  style={{
                    backgroundColor: 'var(--cp-accent)',
                    color: 'var(--cp-accent-fg)',
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded transition-opacity hover:opacity-90"
                >
                  <Power className="w-3 h-3" aria-hidden="true" />
                  Turn Off
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Container */}
        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 ${containerWidthClass} w-full mx-auto ${
            screenFitPrefs.compactGutters ? 'px-2.5 sm:px-6 lg:px-8' : 'px-4 sm:px-6 lg:px-8'
          } py-4 sm:py-8 focus:outline-none`}
        >
          {usbMessage && (
            <div
              role="status"
              className="mb-6 flex items-center justify-between gap-4 px-4 py-3 rounded-lg bg-[var(--cp-surface)] border border-[var(--cp-secondary)]/45 text-xs text-[#CCFBF1]"
            >
              <span>{usbMessage}</span>
              <button
                type="button"
                onClick={() => setUsbMessage('')}
                className="text-[var(--cp-secondary)] hover:text-white font-medium whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Persistent Plain-English Search Bar at the top of every page */}
          <div className="mb-4 -mt-1">
            <GlobalSearchCommandBar
              activeTab={activeTab}
              onNavigate={(tab) => setActiveTab(tab)}
              onNavigateDevicePlatform={handleNavigateDevicePlatform}
              onOpenPacketViewer={() => openPacketViewerWindow({ initialView: 'packets' })}
              onOpenPi5Link={() => handleOpenPi5SshLinkPopup(false)}
              onOpenCaptureSettings={() => setCaptureSettingsModalOpen(true)}
              onOpenWatchMode={() => setWatchModeActive(true)}
              onOpenHubSwitcher={() => setHubSwitcherOpen(true)}
              onOpenTokenStore={(tab) => openTokenStore(tab || 'store')}
            />
          </div>

          {/* Compact Workspace Sub-Tab Bar (Android touch-friendly, zero wrapping overflow) */}
          {(() => {
            const activeWorkspace = getWorkspaceForTab(activeTab);
            const subTabs = getSubTabsForWorkspace(activeWorkspace.id);
            return (
              <nav
                aria-label={`${activeWorkspace.label} sub-navigation`}
                data-testid="workspace-subtab-bar"
                className="mb-5 -mt-2 border-b border-[var(--cp-border)] flex items-center justify-between gap-3 overflow-x-auto"
              >
                <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                  {subTabs.map((sub) => {
                    const isSubActive = activeTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`subtab-${sub.id}`}
                        onClick={() => setActiveTab(sub.id)}
                        aria-current={isSubActive ? 'page' : undefined}
                        style={isSubActive ? { borderColor: 'var(--cp-accent)' } : undefined}
                        className={`min-h-[44px] px-3 py-2 text-xs sm:text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)] ${
                          isSubActive
                            ? 'text-[#F8FAFC] font-semibold'
                            : 'border-transparent text-[var(--cp-muted)] hover:text-[#E2E8F0]'
                        }`}
                      >
                        <span className="sm:hidden">{sub.shortLabel}</span>
                        <span className="hidden sm:inline">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 shrink-0 pr-1">
                  <span className="hidden md:inline text-[11px] font-mono text-[var(--cp-muted)] whitespace-nowrap">
                    {activeWorkspace.label}
                  </span>
                  <button
                    type="button"
                    data-testid="open-category-hubs-btn"
                    onClick={() => setHubSwitcherOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border border-[var(--cp-border)] bg-[var(--cp-surface)] text-xs font-semibold text-[#E2E8F0] hover:border-[var(--cp-accent)] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
                    <span>Hubs</span>
                  </button>
                </div>
              </nav>
            );
          })()}

          <TabErrorBoundary
            key={activeTab}
            tabLabel={getNavTabLabel(activeTab)}
          >
            <Suspense
              fallback={
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-[#11161D] border border-[#222D3A] rounded-xl p-6 sm:p-8 space-y-4 animate-pulse"
                >
                  <div className="h-5 w-48 rounded bg-[#1E293B]" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="h-24 rounded-lg bg-[#0B0F14] border border-[#1E293B]" />
                    <div className="h-24 rounded-lg bg-[#0B0F14] border border-[#1E293B]" />
                    <div className="h-24 rounded-lg bg-[#0B0F14] border border-[#1E293B]" />
                  </div>
                </div>
              }
            >
            {activeTab === 'studio' && (
              <>
              <CockpitQuickStartCard
                canPersist={canPersistWorkspace}
                touchSizePref={touchSizePref}
                onSelectTouchSize={handleSelectTouchDisplaySize}
                aiWallet={aiWallet}
                onOpenPi5Studio={() => handleNavigateDevicePlatform('pi5')}
                onOpenDrivers={() => setActiveTab('drivers')}
                onOpenTokenStore={() => openTokenStore('store')}
                onOpenUserGuide={() => setActiveTab('guide')}
              />
              <Gotchi3DStage
                activeCompanion={activeCompanion}
                onSelectCompanion={setActiveCompanion}
                companionXp={companionXp}
                unlockedStages={unlockedStages}
                vitals={vitals}
                equippedGear={equippedGear}
                appearances={appearances}
                onUpdateAppearance={handleUpdateAppearance}
                onResetAppearance={handleResetAppearance}
                cyberThemeId={cyberThemeId}
                layoutId={layoutId}
                onSelectCyberTheme={handleSelectCyberTheme}
                onSelectLayout={handleSelectLayout}
                skillRuns={skillRuns}
                successfulSkillCounts={successfulSkillCounts}
                highGradeOpsCounts={highGradeOpsCounts}
                operationStreaks={operationStreaks}
                domainXp={domainXp}
                skillMastery={skillMastery}
                operationReceipts={operationReceipts}
                lastSkillIds={lastSkillIds}
                cooldowns={cooldowns}
                captures={captures}
                checklist={checklist}
                events={events}
                onCareAction={handleCareAction}
                onCommitOperationTally={handleCommitOperationTally}
                onEquipGear={handleEquipGear}
                onTriggerEvolution={handleTriggerEvolution}
                onDispatchPrompt={handleDispatchPrompt}
                onEarnGuardedXp={awardGuardedLabXp}
                onOpenSpecialtyLab={(tab) => setActiveTab(tab)}
                recentLog={recentLog}
                aiWallet={aiWallet}
                onWalletUpdated={setAiWallet}
                onOpenTokenStore={openTokenStore}
                cyberBondState={cyberBondState}
                onUpdateCallsign={handleUpdateCallsign}
                onSelectHatLens={handleSelectHatLens}
                onRunBondRitual={handleRunBondRitual}
                onAddMemory={handleAddMemory}
                onRemoveMemory={handleRemoveMemory}
                onSubmitCyberDrill={handleSubmitCyberDrill}
                onRecordConversationTurn={handleRecordConversationTurn}
                onClearConversationHistory={handleClearConversationHistory}
                monthlyCtfState={monthlyCtfState}
                onSubmitCtfFlag={handleSubmitCtfFlag}
                onRevealCtfHint={handleRevealCtfHint}
                gotchiSquadState={gotchiSquadState}
                onChangePreferredSquadCap={handleChangePreferredSquadCap}
                onDeploySquadOperation={handleDeploySquadOperation}
                onConsultSquadInChat={handleConsultSquadInChat}
                onOpenPi5Studio={() => setActiveTab('flash-drive')}
                reducedMotion={a11yPrefs.reducedMotion}
                onOpenToolsHub={openToolsHubModal}
                onNavigateTab={handleNavigateTabWithCommand}
              />
              </>
            )}

            {activeTab === 'tools' && (
              <ToolsArsenalLab
                activeCompanion={activeCompanion}
                unlockedStages={unlockedStages}
                companionXp={companionXp}
                permissionPolicy={permissionPolicy}
                safeMode={safeMode}
                onSelectCompanion={setActiveCompanion}
                onLaunchTool={handleLaunchToolFromHub}
                onEnableFullToolAccess={handleEnableFullToolAccess}
                onRecordDeploymentReward={handleRecordToolDeploymentReward}
                onLaunchCliCommand={(command, label) => {
                  setPendingKaliCommand({
                    command,
                    label: label || 'GitHub Tool Command',
                    nonce: Date.now(),
                  });
                  setActiveTab('terminal');
                }}
                onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
              />
            )}

            {activeTab === 'radar' && (
              <RadarSkymapLab
                captures={captures}
                continuousEnabled={continuousConfig.enabled}
                continuousRecords={continuousRecords}
                continuousSweepCount={continuousSweepCount}
                continuousIntervalSec={continuousConfig.intervalSec}
                continuousIsSweeping={continuousIsSweeping}
                onToggleContinuousEnabled={handleToggleContinuousEnabled}
                onRunContinuousWifiSweep={() => void runLiveWifiSweep()}
                continuousSweepBands={continuousConfig.sweepBands}
                continuousPscOnly6Ghz={continuousConfig.pscOnly6Ghz}
                continuousIncludeDfs5Ghz={continuousConfig.includeDfs5Ghz}
                onToggleContinuousSweepBand={handleToggleContinuousSweepBand}
                onOpenApiKeysPage={() => setActiveTab('api-keys')}
                sharedFusedDetections={fusedDetections}
                activeFusedGps={activeFusedGps}
                detectedOsAdapters={detectedOsAdapters}
                onIngestFusedDetections={handleIngestFusedDetections}
                onUpdateFusedGps={handleUpdateFusedGps}
                onUpdateOsAdapters={handleUpdateOsAdapters}
                onEarnGuardedXp={(rewardKey, amount, mode, reason, cooldownMs) =>
                  awardGuardedLabXp('platygotchi', rewardKey, amount, mode, reason, cooldownMs)
                }
              />
            )}

            {activeTab === 'captures' && (
              <CapturesLab
                captures={captures}
                onAddSampleCapture={handleAddSampleCapture}
                continuousConfig={continuousConfig}
                continuousRecords={continuousRecords}
                continuousSweepCount={continuousSweepCount}
                continuousLastSweepIso={continuousLastSweepIso}
                continuousLastSweepNote={continuousLastSweepNote}
                continuousIsSweeping={continuousIsSweeping}
                onToggleContinuousEnabled={handleToggleContinuousEnabled}
                onChangeContinuousInterval={handleChangeContinuousInterval}
                onToggleContinuousAutoSave={handleToggleContinuousAutoSave}
                onToggleContinuousCommand={handleToggleContinuousCommand}
                onToggleContinuousSweepBand={handleToggleContinuousSweepBand}
                onToggleContinuousPscOnly6Ghz={handleToggleContinuousPscOnly6Ghz}
                onToggleContinuousIncludeDfs5Ghz={handleToggleContinuousIncludeDfs5Ghz}
                onManualContinuousSweep={() => void runLiveWifiSweep({ autoOpen: true })}
                onClearContinuousCollected={handleClearContinuousCollected}
                onSaveContinuousToCaptures={handleSaveContinuousToCaptures}
                capturesExportPrefs={capturesExportPrefs}
                onUpdateCapturesExportPrefs={handleUpdateCapturesExportPrefs}
                onOpenCaptureSettings={() => setCaptureSettingsModalOpen(true)}
                capturesSyncNonce={capturesSyncNonce}
              />
            )}

            {activeTab === 'ble-audio' && (
              <BleAudioLab
                onCaptureCollected={handleAddSampleCapture}
                onOpenDriversFlasher={() => setActiveTab('drivers')}
                onOpenKaliCli={(cmd) => {
                  setPendingKaliCommand({
                    command: cmd || 'ubertooth-util -v',
                    label: 'Ubertooth One CLI',
                    nonce: Date.now(),
                  });
                  setActiveTab('terminal');
                }}
                activeFusedGps={activeFusedGps}
                fusedDetectionCount={fusedDetections.length}
                onIngestFusedDetections={handleIngestFusedDetections}
                onUpdateFusedGps={handleUpdateFusedGps}
                onEarnGuardedXp={(rewardKey, amount, mode, reason, cooldownMs) =>
                  awardGuardedLabXp('koalagotchi', rewardKey, amount, mode, reason, cooldownMs)
                }
              />
            )}

            {activeTab === 'defense' && (
              <DefenseLab
                checklist={checklist}
                events={events}
                rewardedKeys={rewardedKeys}
                onToggleChecklist={handleToggleChecklist}
                onResolveEvent={handleResolveEvent}
                onEarnTrainingXp={(rewardKey, amount, reason) =>
                  awardGuardedLabXp('gatorgotchi', rewardKey, amount, 'one-time', reason)
                }
                activeCompanion={activeCompanion}
                aiWallet={aiWallet}
                onWalletUpdated={setAiWallet}
                onOpenTokenStore={openTokenStore}
                onDispatchToStudio={handleDispatchPrompt}
              />
            )}

            {activeTab === 'akademia' && (
              <AkademiaLab
                activeCompanion={activeCompanion}
                vitals={vitals[activeCompanion]}
                cyberBondState={cyberBondState}
                monthlyCtfState={monthlyCtfState}
                onSubmitCtfFlag={handleSubmitCtfFlag}
                onRevealCtfHint={handleRevealCtfHint}
                onSubmitCyberDrill={handleSubmitCyberDrill}
                onEarnTrainingXp={(rewardKey, amount, reason) =>
                  awardGuardedLabXp(activeCompanion, rewardKey, amount, 'one-time', reason)
                }
                onDispatchToStudio={handleDispatchPrompt}
                onNavigateTab={handleNavigateTabWithCommand}
              />
            )}

            {activeTab === 'bounty' && (
              <BugBountyLab
                activeCompanion={activeCompanion}
                onSelectCompanion={setActiveCompanion}
                unlockedStages={unlockedStages}
                companionXp={companionXp}
                onEarnGuardedXp={awardGuardedLabXp}
                onOpenLabTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'arena' && (
              <CyberRangeMultiplayerLab operatorCallsign={cyberBondState.operatorCallsign} />
            )}

            {activeTab === 'terminal' && (
              <KaliTerminalLab
                pendingCliCommand={pendingKaliCommand}
                onConsumePendingCliCommand={() => setPendingKaliCommand(null)}
                activeCompanion={activeCompanion}
                unlockedStages={unlockedStages}
                companionXp={companionXp}
                onRecordDeploymentReward={handleRecordToolDeploymentReward}
              />
            )}

            {activeTab === 'openwrt' && (
              <Pi5PineapplePanel
                activeCompanionName="CassoGotchi"
                onOpenKaliCli={(cmd) => {
                  setPendingKaliCommand({
                    command: cmd,
                    label: 'OpenWrt Pi 5 Deploy',
                    nonce: Date.now(),
                  });
                  setActiveTab('terminal');
                }}
              />
            )}

            {activeTab === 'tor' && <TorBrowserLab />}

            {activeTab === 'drivers' && (
              <DriverManagerLab
                onOpenBleAudioTab={() => setActiveTab('ble-audio')}
                onEarnGuardedXp={(rewardKey, amount, mode, reason, cooldownMs) =>
                  awardGuardedLabXp('platygotchi', rewardKey, amount, mode, reason, cooldownMs)
                }
              />
            )}

            {activeTab === 'hardware' && (
              <HardwareInventoryLab
                onNavigateTab={handleNavigateTabWithCommand}
                onEarnGuardedXp={(rewardKey, amount, mode, reason, cooldownMs) =>
                  awardGuardedLabXp('platygotchi', rewardKey, amount, mode, reason, cooldownMs)
                }
              />
            )}

            {activeTab === 'assistant' && (
              <ScriptAssistantLab
                activeCompanion={activeCompanion}
                onSelectCompanion={setActiveCompanion}
                companionXp={companionXp}
                unlockedStages={unlockedStages}
                incomingPrompt={incomingPrompt}
                onClearIncomingPrompt={() => setIncomingPrompt('')}
                onEarnGuardedXp={awardGuardedLabXp}
                aiWallet={aiWallet}
                onWalletUpdated={setAiWallet}
                onOpenTokenStore={openTokenStore}
              />
            )}

            {activeTab === 'api-keys' && (
              <WardriveKeysLab onOpenWardrive={() => setActiveTab('radar')} />
            )}

            {activeTab === 'control-center' && (
              <SystemControlCenter
                manifest={releaseManifest}
                permissionPolicy={permissionPolicy}
                onUpdatePermissions={handleUpdatePermissions}
                safeMode={safeMode}
                onToggleSafeMode={handleToggleSafeMode}
                a11yPrefs={a11yPrefs}
                onUpdateA11yPrefs={handleUpdateA11yPrefs}
                featureFlags={featureFlags}
                onToggleFeatureFlag={handleToggleFeatureFlag}
                installMode={installMode}
                selectedProfile={selectedProfile}
                onUpdateProfileSelection={handleUpdateProfileSelection}
                onOpenWizard={() => setWizardOpen(true)}
                onCopyDiagnostics={handleCopyDiagnostics}
                touchMode={isTouchModeActive || a11yPrefs.largeTouch}
                onVerificationUpdate={setLastVerification}
                onOpenToolsHub={openToolsHubModal}
                onEnableFullToolAccess={handleEnableFullToolAccess}
                desktopSecurity={desktopSecurity}
                persistentMemoryActive={persistentMemoryActive}
                onUpdateDesktopSecurity={handleUpdateDesktopSecurity}
                onToggleSessionPersistentMemory={handleToggleSessionPersistentMemory}
                onReplayBootSplash={handleReplayBootSplash}
                onLockDesktopNow={handleLockDesktopNow}
                onWipePersistentMemory={handleWipePersistentMemoryAndReset}
                onGetWorkspaceSnapshotJson={buildCurrentWorkspaceSnapshotJson}
                onApplyWorkspaceSnapshot={applyWorkspaceSnapshotObject}
              />
            )}

            {activeTab === 'flash-drive' && (
              <DeviceImageStudio
                releaseManifest={releaseManifest}
                captures={captures}
                getWorkspaceSnapshotJson={buildCurrentWorkspaceSnapshotJson}
                phoneLinkMode={phoneLinkMode}
                defaultOnlineServerOrigin={
                  onlineServerOrigin ||
                  (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)
                    ? window.location.origin
                    : DEFAULT_ANDROID_SHARED_URL)
                }
                isDeviceOnline={isDeviceOnline}
                onOpenPi5SshLinkPopup={handleOpenPi5SshLinkPopup}
                onMarkBackupDone={(message) => {
                  setEvents((prev) => prev.map((e) => (e.id === 'evt-04' ? { ...e, resolved: true } : e)));
                  setUsbMessage(message);
                }}
                activeCompanion={activeCompanion}
                companionXp={companionXp}
                unlockedStages={unlockedStages}
                vitals={vitals}
                cooldowns={cooldowns}
                onSelectCompanion={setActiveCompanion}
                onCareAction={handleCareAction}
                onAwardWatchXp={awardXp}
                onOpenWatchMode={() => setWatchModeActive(true)}
                syncStatus={evolutionSyncStatus}
                onTriggerEvolutionSync={() => void pushGotchiEvolutionSync({ manual: true })}
                onReplayBootSplash={handleReplayBootSplash}
                requestedPlatform={requestedDevicePlatform}
              />
            )}

            {activeTab === 'tutorials' && (
              <TutorialsLab
                onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
                onOpenTokenStore={(tab) => openTokenStore(tab || 'store')}
              />
            )}

            {activeTab === 'guide' && (
              <UserGuideLab
                onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
                phoneLinkMode={phoneLinkMode}
                onOpenPi5SshLinkPopup={handleOpenPi5SshLinkPopup}
              />
            )}
            </Suspense>
          </TabErrorBoundary>
        </main>

        {/* Clean functional footer with visible Build/Version ID, Copy Diagnostics, Setup Wizard & USB actions */}
        <footer className="border-t border-[var(--cp-border)] bg-[var(--cp-surface-alt)] mt-auto touch-dock-clearance">
          <div
            className={`${containerWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--cp-muted)]`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-[11px] text-slate-200" data-testid="build-version-id">
                PlatyPi OS 1.1 · v{releaseManifest?.versionName || PLATYPI_OS_VERSION}
                {releaseManifest?.versionCode ? ` (r${releaseManifest.versionCode})` : ''}
              </span>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                data-testid="copy-diagnostics-btn"
                onClick={() => void handleCopyDiagnostics()}
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors whitespace-nowrap"
              >
                <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                {diagCopied ? 'Diagnostics Copied' : 'Copy Diagnostics'}
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                data-testid="open-setup-wizard-btn"
                onClick={() => setWizardOpen(true)}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                Setup Wizard
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                data-testid="footer-tools-hub-btn"
                onClick={() => openToolsHubModal('tools')}
                className="text-teal-300 hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                All Tools (Ctrl+K)
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                data-testid="footer-pi5-ssh-link-btn"
                onClick={() => handleOpenPi5SshLinkPopup(false)}
                className="text-sky-300 hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                {phoneLinkMode === 'linked-pi5-ssh' ? 'Pi 5 SSH Linked' : 'Pi 5 SSH Link'}
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                data-testid="footer-a11y-btn"
                onClick={() => openToolsHubModal('accessibility')}
                className="text-amber-300 hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                Accessibility (Alt+A)
              </button>
              <span className="text-slate-600">·</span>
              <GotchiLiveFeedButton variant="footer" />
              <span className="text-slate-600">·</span>
              <HardwareManagerButton
                variant="footer"
                onNavigateToChecklist={() => setActiveTab('hardware')}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                data-testid="footer-sound-toggle"
                onClick={handleToggleSoundEffects}
                aria-pressed={soundPrefs.enabled}
                className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
                  soundPrefs.enabled
                    ? 'text-[#5EEAD4] hover:text-white'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                {soundPrefs.enabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {soundPrefs.enabled ? 'SFX On' : 'SFX Muted'}
              </button>

              <div className="flex items-center gap-1.5" aria-label="Quick cyberpunk theme switcher">
                <span className="text-[11px] text-[var(--cp-muted)]">Theme:</span>
                {CYBERPUNK_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    data-touch-exempt="true"
                    title={theme.name}
                    aria-label={`Apply ${theme.name} theme`}
                    onClick={() => handleSelectCyberTheme(theme.id, true)}
                    className={`w-4 h-4 rounded-sm border transition-transform ${
                      cyberThemeId === theme.id
                        ? 'border-white scale-110'
                        : 'border-white/25 opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${theme.swatches.accent}, ${theme.swatches.secondary})`,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('flash-drive')}
                className="inline-flex items-center gap-1.5 text-[var(--cp-secondary)] hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
                Pi 5 OS &amp; Android APK
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleLoadFromUsb}
                className="sr-only"
                aria-label="Import PlatyPi snapshot file"
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-[#CBD5E1] hover:text-[var(--cp-secondary)] font-medium transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Import Snapshot
              </button>

              <button
                type="button"
                onClick={() => openTokenStore('store')}
                className="inline-flex items-center gap-1.5 text-[#FDBA74] hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                Urban Poacher AI Tokens
              </button>

              <button
                type="button"
                onClick={handleResetWorkspace}
                className="text-[var(--cp-muted)] hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                Reset Cockpit
              </button>
            </div>
          </div>
        </footer>
      </div>

      <TabErrorBoundary tabLabel="Workspace Overlay">
        <Suspense fallback={null}>
          {wizardOpen && (
            <FirstBootWizardModal
              open={wizardOpen}
              initialMode={installMode}
              initialProfile={selectedProfile}
              permissionPolicy={permissionPolicy}
              onClose={() => setWizardOpen(false)}
              onComplete={(cfg) => {
                handleUpdateProfileSelection(cfg.installMode, cfg.profileId);
                handleUpdatePermissions(cfg.permissionPolicy);
                setWizardOpen(false);
                setActiveTab('control-center');
                setRecentLog(
                  `Saved PlatyPi OS 1.1 offline profile (${cfg.profileId}) for ${cfg.installMode} (${cfg.driveCapacityGb} GB drive).`
                );
              }}
            />
          )}

          {tokenModalOpen && (
            <UrbanPoacherTokenModal
              open={tokenModalOpen}
              initialTab={tokenModalTab}
              wallet={aiWallet}
              pauseNotice={tokenPauseNotice}
              onClearPauseNotice={() => setTokenPauseNotice(null)}
              onClose={() => setTokenModalOpen(false)}
              onWalletUpdated={setAiWallet}
            />
          )}

          {toolsModalOpen && (
            <PlatyPiToolsAndA11yModal
              open={toolsModalOpen}
              initialTab={toolsModalTab}
              onClose={() => setToolsModalOpen(false)}
              activeWorkspaceTab={activeTab}
              onLaunchTool={handleLaunchToolFromHub}
              permissionPolicy={permissionPolicy}
              safeMode={safeMode}
              onEnableFullToolAccess={handleEnableFullToolAccess}
              onUpdatePermissions={handleUpdatePermissions}
              a11yPrefs={a11yPrefs}
              onUpdateA11yPrefs={handleUpdateA11yPrefs}
              onAnnounce={announceToScreenReader}
              onOpenScreenFitModal={() => setScreenFitModalOpen(true)}
            />
          )}

          {pi5SshPopupOpen && (
            <Pi5SshLinkModal
              open={pi5SshPopupOpen}
              mode={phoneLinkMode}
              config={pi5SshConfig}
              presence={pi5OnlinePresence}
              isProbing={isProbingPi5Ssh}
              onClose={() => setPi5SshPopupOpen(false)}
              onUpdateConfig={handleUpdatePi5SshConfig}
              onScanNow={() => void probePi5OnlineAndSsh({ manualScan: true })}
              onSimulateOnlineSsh={handleSimulatePi5OnlineSsh}
              onLinkToPi5={handleLinkToPi5Os}
              onStayStandalone={handleStayStandalonePhone}
              onUnlinkPi5={handleUnlinkPi5Os}
              onlineServerOrigin={onlineServerOrigin}
              onlineModeLabel={hybridConnectivity.label}
              isDeviceOnline={isDeviceOnline}
              onSaveOnlineServerOrigin={handleSaveOnlineServerOrigin}
              onOpenPhoneDisplayConsole={() => setPi5PhoneDisplayOpen(true)}
              onOpenWatchMode={() => {
                setPi5SshPopupOpen(false);
                setWatchModeActive(true);
              }}
            />
          )}
          {pi5PhoneDisplayOpen && (
            <Pi5PhoneDisplayConsole
              open={pi5PhoneDisplayOpen}
              mode={phoneLinkMode}
              config={pi5SshConfig}
              presence={pi5OnlinePresence}
              isProbing={isProbingPi5Ssh}
              effectiveScale={effectiveScale}
              touchModeActive={isTouchModeActive}
              wakeLockActive={wakeLockActive}
              wakeLockSupported={wakeLockSupported}
              wakeLockNote={wakeLockNote}
              adaptivePollPlan={adaptivePollPlan}
              onClose={() => setPi5PhoneDisplayOpen(false)}
              onUpdateConfig={handleUpdatePi5SshConfig}
              onScanNow={() => void probePi5OnlineAndSsh({ manualScan: true })}
              onSelectLabTab={(tab) => setActiveTab(tab)}
              onApplyTouchSize={handleSelectTouchDisplaySize}
              onEnableTouchMode={() => {
                if (!isTouchModeActive) handleToggleTouchMode();
              }}
              onOpenScreenFitModal={() => setScreenFitModalOpen(true)}
              onOpenSshLinkModal={() => {
                setPi5PhoneDisplayOpen(false);
                handleOpenPi5SshLinkPopup(false);
              }}
              onToggleWakeLock={() => void handleToggleWakeLock()}
              onLaunchLiveTakeover={(url, hostLabel, deviceLabel) =>
                setPi5LiveTakeover({ url, hostLabel, deviceLabel })
              }
            />
          )}
          {Boolean(pi5LiveTakeover) && (
            <Pi5LiveScreenTakeover
              open={Boolean(pi5LiveTakeover)}
              url={pi5LiveTakeover?.url || ''}
              hostLabel={pi5LiveTakeover?.hostLabel || ''}
              deviceLabel={pi5LiveTakeover?.deviceLabel}
              wakeLockActive={wakeLockActive}
              onToggleWakeLock={() => void handleToggleWakeLock()}
              onOpenConsole={() => setPi5PhoneDisplayOpen(true)}
              onExit={() => setPi5LiveTakeover(null)}
            />
          )}
          {screenFitModalOpen && (
            <ScreenFitControlModal
              open={screenFitModalOpen}
              onClose={() => setScreenFitModalOpen(false)}
              preferences={screenFitPrefs}
              onUpdatePreferences={handleUpdateScreenFitPrefs}
              effectiveScale={effectiveScale}
              viewportWidth={viewportSize.w}
              viewportHeight={viewportSize.h}
              isAndroid={isAndroidDevice}
              autoComputedScale={resolvedFit.autoComputedScale}
            />
          )}
          {cloudSyncModalOpen && (
            <CloudSyncModal
              open={cloudSyncModalOpen}
              onClose={() => setCloudSyncModalOpen(false)}
              isDeviceOnline={hybridConnectivity.isOnline}
              onlineModeLabel={hybridConnectivity.label}
              apiBaseUrl={hybridConnectivity.apiBaseUrl}
              onlineServerOrigin={onlineServerOrigin}
              onSaveOnlineServerOrigin={handleSaveOnlineServerOrigin}
              cloudProfile={cloudSyncProfile}
              onUpdateCloudProfile={handleUpdateCloudSyncProfile}
              getWorkspaceSnapshotJson={buildCurrentWorkspaceSnapshotJson}
              onApplyCloudSnapshot={(snapshot, sourceLabel) => {
                applyWorkspaceSnapshotObject(snapshot);
                setRecentLog(`Synced workspace from ${sourceLabel}.`);
              }}
            />
          )}
          {captureSettingsModalOpen && (
            <CaptureExportSettingsModal
              open={captureSettingsModalOpen}
              onClose={() => setCaptureSettingsModalOpen(false)}
              autoExportOnCapture={capturesExportPrefs.autoExportOnCapture}
              onToggleAutoExport={(checked) =>
                handleUpdateCapturesExportPrefs((prev) => ({
                  ...prev,
                  autoExportOnCapture: checked,
                }))
              }
              formats={capturesExportPrefs.formats}
              onUpdateFormats={(updater) =>
                handleUpdateCapturesExportPrefs((prev) => ({
                  ...prev,
                  formats: updater(prev.formats),
                }))
              }
              onApplyAndReexportAll={handleApplyAndReexportAllCaptures}
              reexporting={capturesReexportingAll}
              folderPath={capturesFolderPath}
              folderStats={capturesFolderStats}
              statusMessage={capturesSettingsStatus}
            />
          )}
        </Suspense>
      </TabErrorBoundary>
      <OfflineIndicator />
      <VerifiedDownloadDock />
      <GotchiLiveMonitorWindow />
      <HardwareManagerWindow
        onNavigateToChecklist={() => setActiveTab('hardware')}
        onNavigateToDrivers={() => setActiveTab('drivers')}
      />
      <PacketViewerWindow onSaveToCapturesFolder={handleAddSampleCapture} />
      <CategoryHubSwitcher
        open={hubSwitcherOpen}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onClose={() => setHubSwitcherOpen(false)}
        openAlertsCount={events.filter((e) => !e.resolved).length}
        capturesCount={captures.length}
      />
      {(isTouchModeActive || a11yPrefs.largeTouch) && (
        <TabErrorBoundary tabLabel="Touch Control Dock">
          <TouchControlDock
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            activeCompanion={activeCompanion}
            onSelectCompanion={setActiveCompanion}
            touchProfile={touchProfile}
            displaySizePref={touchSizePref}
            onSelectDisplaySize={handleSelectTouchDisplaySize}
            continuousWifiEnabled={continuousConfig.enabled}
            onToggleContinuousWifi={handleToggleContinuousEnabled}
            onSaveToUsb={handleSaveToUsb}
            onDisableTouchMode={handleToggleTouchMode}
            effectiveScale={effectiveScale}
            onOpenScreenFitModal={() => setScreenFitModalOpen(true)}
            onOpenPhoneDisplayConsole={() => setPi5PhoneDisplayOpen(true)}
          />
        </TabErrorBoundary>
      )}
    </div>
  );
}
