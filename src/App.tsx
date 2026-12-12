/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClipboardCopy,
  Coins,
  HardDriveDownload,
  LayoutGrid,
  Menu,
  Palette,
  Power,
  Radio,
  ShieldAlert,
  TabletSmartphone,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type { PublicAiWalletSnapshot } from './utils/aiCoinWalletLogic';
import { UrbanPoacherTokenModal } from './components/UrbanPoacherTokenModal';
import { TabErrorBoundary } from './components/TabErrorBoundary';
import { SystemControlCenter } from './components/SystemControlCenter';
import { FirstBootWizardModal } from './components/FirstBootWizardModal';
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
import { Gotchi3DStage } from './components/Gotchi3DStage';
import { CapturesLab } from './components/CapturesLab';
import { BleAudioLab } from './components/BleAudioLab';
import { DefenseLab } from './components/DefenseLab';
import { ScriptAssistantLab } from './components/ScriptAssistantLab';
import { UserGuideLab } from './components/UserGuideLab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { VerifiedDownloadDock } from './components/VerifiedDownloadDock';
import { RadarSkymapLab } from './components/RadarSkymapLab';
import { WardriveKeysLab } from './components/WardriveKeysLab';
import {
  CONTINUOUS_WIFI_STORAGE_KEY,
  ContinuousWifiConfig,
  ContinuousWifiRecord,
  LiveWifiDetectionInput,
  mergeContinuousWifiSweep,
  parsePersistedContinuousState,
  togglePersistentCommandId,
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

type NavTab =
  | 'studio'
  | 'radar'
  | 'captures'
  | 'ble-audio'
  | 'defense'
  | 'assistant'
  | 'api-keys'
  | 'control-center'
  | 'guide';

const STORAGE_KEY = 'platypi_portable_state_v3';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'studio', label: 'Cockpit' },
  { id: 'radar', label: 'Radar & Sky' },
  { id: 'captures', label: 'Captures' },
  { id: 'ble-audio', label: 'Audio & BLE' },
  { id: 'defense', label: 'OSINT & Defense' },
  { id: 'assistant', label: 'Script Studio' },
  { id: 'api-keys', label: 'API Keys' },
  { id: 'control-center', label: 'Control' },
  { id: 'guide', label: 'Guide' },
];

const DEFAULT_XP: Record<CompanionId, number> = {
  platygotchi: 30,
  koalagotchi: 20,
  gatorgotchi: 35,
  dingogotchi: 25,
  echidnagotchi: 25,
  wombatgotchi: 25,
};

const DEFAULT_SUCCESSFUL_SKILL_COUNTS: Record<CompanionId, number> = {
  platygotchi: 0,
  koalagotchi: 0,
  gatorgotchi: 0,
  dingogotchi: 0,
  echidnagotchi: 0,
  wombatgotchi: 0,
};

const DEFAULT_HIGH_GRADE_OPS_COUNTS: Record<CompanionId, number> = {
  platygotchi: 0,
  koalagotchi: 0,
  gatorgotchi: 0,
  dingogotchi: 0,
  echidnagotchi: 0,
  wombatgotchi: 0,
};

const DEFAULT_OPERATION_STREAKS: Record<CompanionId, number> = {
  platygotchi: 0,
  koalagotchi: 0,
  gatorgotchi: 0,
  dingogotchi: 0,
  echidnagotchi: 0,
  wombatgotchi: 0,
};

const DEFAULT_LAST_SKILL_IDS: Record<CompanionId, string | null> = {
  platygotchi: null,
  koalagotchi: null,
  gatorgotchi: null,
  dingogotchi: null,
  echidnagotchi: null,
  wombatgotchi: null,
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
  const restored = loadInitialState();

  const [activeTab, setActiveTab] = useState<NavTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // PlatyPi OS 1.1: Release Manifest, Permissions, Safe Mode, Accessibility, Onboarding & Feature Flags
  const [releaseManifest, setReleaseManifest] = useState<SignedReleaseManifest | null>(null);
  const [lastVerification, setLastVerification] = useState<InstallationVerificationReport | null>(null);
  const [diagCopied, setDiagCopied] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [permissionPolicy, setPermissionPolicy] = useState<PermissionPolicy>(() => {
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
      return window.localStorage.getItem(PLATYPI_SAFE_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [a11yPrefs, setA11yPrefs] = useState<AccessibilityPreferences>(() => {
    try {
      const raw = window.localStorage.getItem(PLATYPI_ACCESSIBILITY_STORAGE_KEY);
      if (raw) return { ...DEFAULT_A11Y_PREFERENCES, ...JSON.parse(raw) };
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
    try {
      const raw = window.localStorage.getItem(PLATYPI_FEATURE_FLAGS_STORAGE_KEY);
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const initialOnboarding = (() => {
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
  const [appearances, setAppearances] = useState<Record<CompanionId, GotchiAppearance>>(() => {
    if (restored?.appearances) {
      return mergeCompanionRecord(DEFAULT_GOTCHI_APPEARANCES, restored.appearances);
    }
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
    try {
      return normalizeThemePreferences(window.localStorage.getItem(PLATYPI_THEME_STORAGE_KEY));
    } catch {
      return { themeId: 'outback-chrome' as CyberpunkThemeId, layoutId: 'canopy' as CyberpunkLayoutId };
    }
  })();
  const [cyberThemeId, setCyberThemeId] = useState<CyberpunkThemeId>(initialThemePrefs.themeId);
  const [layoutId, setLayoutId] = useState<CyberpunkLayoutId>(initialThemePrefs.layoutId);
  const [touchModePref, setTouchModePref] = useState<TouchModePreference>(() => {
    try {
      return normalizeTouchModePreference(window.localStorage.getItem(PLATYPI_TOUCH_MODE_STORAGE_KEY));
    } catch {
      return 'auto';
    }
  });
  const [touchSizePref, setTouchSizePref] = useState<TouchDisplaySize>(() => {
    try {
      return normalizeTouchDisplaySize(window.localStorage.getItem(PLATYPI_TOUCH_SIZE_STORAGE_KEY));
    } catch {
      return 'auto';
    }
  });
  const [touchDismissedInSession, setTouchDismissedInSession] = useState(false);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const [vitals, setVitals] = useState<Record<CompanionId, CompanionVitals>>(
    mergeCompanionRecord(INITIAL_VITALS, restored?.vitals)
  );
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
  const [tokenModalTab, setTokenModalTab] = useState<'store' | 'owner'>('store');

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

  const openTokenStore = useCallback((tab: 'store' | 'owner' = 'store') => {
    setTokenModalTab(tab);
    setTokenModalOpen(true);
  }, []);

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
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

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
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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
    try {
      window.localStorage.setItem(PLATYPI_TOUCH_SIZE_STORAGE_KEY, nextSize);
    } catch {
      // Ignore storage errors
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
      try {
        window.localStorage.setItem(PLATYPI_TOUCH_MODE_STORAGE_KEY, 'off');
      } catch {
        // Ignore storage errors
      }
      setRecentLog('Touchscreen controls hidden (tap Touch in top bar or footer anytime to re-enable).');
    } else {
      setTouchDismissedInSession(false);
      setTouchModePref('on');
      try {
        window.localStorage.setItem(PLATYPI_TOUCH_MODE_STORAGE_KEY, 'on');
      } catch {
        // Ignore storage errors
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
  }, [isTouchModeActive, touchProfile.panelSize, a11yPrefs]);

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

  const handleUpdatePermissions = useCallback((next: PermissionPolicy) => {
    setPermissionPolicy(next);
    try {
      window.localStorage.setItem(PLATYPI_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleToggleSafeMode = useCallback((next: boolean) => {
    setSafeMode(next);
    try {
      window.localStorage.setItem(PLATYPI_SAFE_MODE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    if (next) {
      setContinuousConfig((prev) => ({ ...prev, enabled: false }));
      setRecentLog('Safe / Recovery Mode enabled: continuous scans paused; log inspection and update rollback active.');
    } else {
      setRecentLog('Safe / Recovery Mode disabled: normal PlatyPi modules restored.');
    }
  }, []);

  const handleUpdateA11yPrefs = useCallback((next: AccessibilityPreferences) => {
    setA11yPrefs(next);
    try {
      window.localStorage.setItem(PLATYPI_ACCESSIBILITY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleToggleFeatureFlag = useCallback((flagKey: string, enabled: boolean) => {
    setFeatureFlags((prev) => {
      const next = { ...prev, [flagKey]: enabled };
      try {
        window.localStorage.setItem(PLATYPI_FEATURE_FLAGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleUpdateProfileSelection = useCallback((mode: InstallModeId, profile: CuratedProfileId) => {
    setInstallMode(mode);
    setSelectedProfile(profile);
    try {
      window.localStorage.setItem(
        PLATYPI_ONBOARDING_STORAGE_KEY,
        JSON.stringify({ completed: true, installMode: mode, profileId: profile })
      );
    } catch {
      // ignore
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
      downloadTextFile('platypi-diagnostics.txt', report, 'text/plain');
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

  useEffect(() => {
    document.documentElement.setAttribute('data-cp-theme', cyberThemeId);
    document.documentElement.setAttribute('data-cp-layout', layoutId);
    try {
      window.localStorage.setItem(
        PLATYPI_THEME_STORAGE_KEY,
        JSON.stringify({ themeId: cyberThemeId, layoutId })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cyberThemeId, layoutId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLATYPI_APPEARANCE_STORAGE_KEY, JSON.stringify(appearances));
    } catch {
      // Ignore storage quota errors
    }
  }, [appearances]);

  useEffect(() => {
    const snapshot: WorkspaceBackupState = {
      version: '3.0',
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
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeWorkspaceBackup(snapshot));
    } catch {
      // Ignore storage quota errors
    }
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
    });

    if (!readiness.canEvolve || !readiness.nextStage) {
      setRecentLog(
        `${profile.name} has not met all Stage ${currentStage + 1} evolution gates yet.`
      );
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
    setRecentLog(`Equipped upgraded ${slot} module on ${mod.profile.name}.`);
  };

  const handleAddSampleCapture = useCallback(
    (capture: CaptureRecord, templateKey: string): number => {
      setCaptures((prev) => [capture, ...prev]);
      return awardGuardedLabXp(
        'platygotchi',
        `capture:${templateKey}`,
        15,
        'one-time',
        `Logged ${capture.filename} to ${capture.folder} (+15 XP one-time discovery).`
      );
    },
    [rewardedKeys, cooldowns]
  );

  // Persist Continuous Wi-Fi ON/OFF toggle, armed captive commands & collected records
  useEffect(() => {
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
  }, [continuousConfig, continuousRecords, continuousSweepCount]);

  const runLiveWifiSweep = useCallback(async () => {
    if (sweepInFlightRef.current) return;
    sweepInFlightRef.current = true;
    setContinuousIsSweeping(true);
    const nowIso = new Date().toISOString();
    try {
      const res = await fetch('/api/live/wifi-scan');
      const data = (await res.json()) as {
        hardwareAvailable?: boolean;
        detections?: LiveWifiDetectionInput[];
        note?: string;
      };
      const incoming = Array.isArray(data.detections) ? data.detections : [];
      const merged = mergeContinuousWifiSweep(continuousRecordsRef.current, incoming, nowIso);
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
          timestamp: stamp,
          summary: `Continuous scan collected ${merged.newlyDiscovered.length} new Wi-Fi AP(s) (${captiveNew} open/captive)`,
          sizeBytes: Math.max(512, merged.newlyDiscovered.length * 420),
          frequency: '2.4 / 5 / 6 GHz',
          sourceLabel: 'Continuous Passive Wi-Fi Collector',
          framePreview: preview,
          wiresharkFilter: 'http.response.code == 302 || dns.qry.name contains "captive" || wlan.fc.type == 0',
          educationalNotes:
            'Collected automatically by PlatyPi Continuous Passive Wi-Fi & Captive-Portal Scanner (stays ON until turned off).',
        };
        setCaptures((prev) => [autoCapture, ...prev]);
      }

      setContinuousLastSweepNote(
        incoming.length > 0
          ? `Sweep collected ${incoming.length} live Wi-Fi BSSID(s) (${merged.newlyDiscovered.length} new · ${merged.captiveCount} open/captive flagged).`
          : data.note || 'Sweep completed — no live host Wi-Fi radio detected (zero fake APs added).'
      );
    } catch {
      setContinuousSweepCount((c) => c + 1);
      setContinuousLastSweepIso(nowIso);
      setContinuousLastSweepNote('Could not reach /api/live/wifi-scan on host backend.');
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

  const handleSaveToUsb = () => {
    const snapshot: WorkspaceBackupState = {
      version: '3.0',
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
    };

    const json = serializeWorkspaceBackup(snapshot);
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
      setActiveCompanion(
        COMPANION_PROFILES.some((p) => p.id === result.data.activeCompanion)
          ? result.data.activeCompanion
          : 'platygotchi'
      );
      setCompanionXp(mergeCompanionRecord(DEFAULT_XP, result.data.companionXp));
      setUnlockedStages(mergeCompanionRecord(INITIAL_UNLOCKED_STAGES, result.data.unlockedStages));
      if (result.data.equippedGear) {
        setEquippedGear(mergeCompanionRecord(INITIAL_EQUIPPED_GEAR, result.data.equippedGear));
      }
      if (result.data.appearances) {
        setAppearances(mergeCompanionRecord(DEFAULT_GOTCHI_APPEARANCES, result.data.appearances));
      }
      if (result.data.themeId) setCyberThemeId(result.data.themeId);
      if (result.data.layoutId) setLayoutId(result.data.layoutId);
      if (result.data.vitals) {
        setVitals(mergeCompanionRecord(INITIAL_VITALS, result.data.vitals));
      }
      if (result.data.skillRuns) setSkillRuns(result.data.skillRuns);
      setSuccessfulSkillCounts(
        mergeCompanionRecord(DEFAULT_SUCCESSFUL_SKILL_COUNTS, result.data.successfulSkillCounts)
      );
      setHighGradeOpsCounts(
        mergeCompanionRecord(DEFAULT_HIGH_GRADE_OPS_COUNTS, result.data.highGradeOpsCounts)
      );
      setOperationStreaks(
        mergeCompanionRecord(DEFAULT_OPERATION_STREAKS, result.data.operationStreaks)
      );
      setDomainXp(mergeCompanionRecord(INITIAL_DOMAIN_XP, result.data.domainXp));
      setSkillMastery(result.data.skillMastery ?? INITIAL_SKILL_MASTERY);
      setOperationReceipts(result.data.operationReceipts ?? []);
      setLastSkillIds(mergeCompanionRecord(DEFAULT_LAST_SKILL_IDS, result.data.lastSkillIds));
      setCooldowns(result.data.cooldowns ?? {});
      setRewardedKeys(result.data.rewardedKeys ?? []);
      setCaptures(result.data.captures);
      setChecklist(result.data.checklist);
      setEvents(result.data.events);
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
      window.localStorage.removeItem(PLATYPI_APPEARANCE_STORAGE_KEY);
      window.localStorage.removeItem(PLATYPI_THEME_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const containerWidthClass =
    layoutId === 'tactical-hud' ? 'max-w-[1520px]' : 'max-w-7xl';
  const isLeftRail = layoutId === 'left-rail';

  return (
    <div
      data-cp-theme={cyberThemeId}
      data-cp-layout={layoutId}
      data-touch-mode={isTouchModeActive || a11yPrefs.largeTouch ? 'on' : 'off'}
      data-touch-size={touchProfile.panelSize}
      data-contrast={a11yPrefs.highContrast ? 'high' : 'normal'}
      data-reduced-motion={a11yPrefs.reducedMotion ? 'on' : 'off'}
      className={`min-h-screen flex ${
        isLeftRail ? 'flex-col md:flex-row' : 'flex-col'
      } cockpit-canvas text-[var(--cp-text)]`}
    >
      {/* Top Bar (used in Canopy & Tactical HUD, and on mobile viewports for Left Rail) */}
      <header
        className={`sticky top-0 z-30 bg-[var(--cp-surface-alt)]/92 backdrop-blur-md border-b border-[var(--cp-border)] ${
          isLeftRail ? 'md:hidden' : ''
        }`}
      >
        <div
          className={`${containerWidthClass} mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8`}
        >
          {/* Zone 1: Single-element Brand Wordmark + Official Firmware Crest */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)]"
          >
            <img
              src="/src/assets/images/platypi_firmware_logo_1796663874803.jpg"
              alt="PlatyPi Firmware Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-[var(--cp-border)] shrink-0"
            />
            <span>PlatyPi</span>
          </button>

          {/* Zone 2: Concise single-line text nav links */}
          <nav
            aria-label="Primary workspace navigation"
            className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  style={isActive ? { borderColor: 'var(--cp-accent)' } : undefined}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--cp-accent)] ${
                    isActive
                      ? 'text-[#F8FAFC] font-semibold'
                      : 'border-transparent text-[var(--cp-muted)] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Touch Mode toggle + conditional PWA / APK install + primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="toggle-touch-mode"
              onClick={handleToggleTouchMode}
              aria-pressed={isTouchModeActive}
              title={
                isTouchModeActive
                  ? `${touchProfile.label} active — click to hide Touch Dock`
                  : 'Enable Pi Touch Display 2 & Android Touchscreen Controls'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                isTouchModeActive
                  ? 'bg-[#0B2A27] border-[#14B8A6] text-[#5EEAD4]'
                  : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[#3A4B5E]'
              }`}
            >
              <TabletSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{isTouchModeActive ? 'Touch ON' : 'Touch'}</span>
            </button>
            <PWAInstallButton
              compact
              onOpenAndroidPackager={() => setActiveTab('guide')}
            />
            <button
              type="button"
              onClick={handleSaveToUsb}
              style={{
                backgroundColor: 'var(--cp-accent)',
                color: 'var(--cp-accent-fg)',
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)]"
            >
              <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
              Save to USB
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-lg text-[#CBD5E1] hover:bg-[#1A232E]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile workspace navigation"
            className="md:hidden border-t border-[var(--cp-border)] bg-[var(--cp-surface-alt)] px-4 py-3 flex flex-wrap gap-2"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                style={
                  activeTab === item.id
                    ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                    : undefined
                }
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  activeTab === item.id
                    ? ''
                    : 'bg-[#161E28] text-[#CBD5E1] hover:bg-[#1F2B39]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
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
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    style={
                      isActive
                        ? { backgroundColor: 'var(--cp-accent)', color: 'var(--cp-accent-fg)' }
                        : undefined
                    }
                    className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'font-semibold'
                        : 'text-[var(--cp-muted)] hover:text-[#F8FAFC] hover:bg-white/5'
                    }`}
                  >
                    {item.label}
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
        <main className={`flex-1 ${containerWidthClass} w-full mx-auto px-4 sm:px-6 lg:px-8 py-8`}>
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

          <TabErrorBoundary
            key={activeTab}
            tabLabel={NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? activeTab}
          >
            {activeTab === 'studio' && (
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
              />
            )}

            {activeTab === 'radar' && (
              <RadarSkymapLab
                continuousEnabled={continuousConfig.enabled}
                continuousRecords={continuousRecords}
                continuousSweepCount={continuousSweepCount}
                continuousIntervalSec={continuousConfig.intervalSec}
                continuousIsSweeping={continuousIsSweeping}
                onToggleContinuousEnabled={handleToggleContinuousEnabled}
                onRunContinuousWifiSweep={() => void runLiveWifiSweep()}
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
                onManualContinuousSweep={() => void runLiveWifiSweep()}
                onClearContinuousCollected={handleClearContinuousCollected}
                onSaveContinuousToCaptures={handleSaveContinuousToCaptures}
              />
            )}

            {activeTab === 'ble-audio' && (
              <BleAudioLab
                onCaptureCollected={handleAddSampleCapture}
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
              />
            )}

            {activeTab === 'guide' && <UserGuideLab />}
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
            </div>

            <div className="flex flex-wrap items-center gap-4">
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
                onClick={() => void handleDownloadPortableZip()}
                className="inline-flex items-center gap-1.5 text-[var(--cp-secondary)] hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
                Download PlatyPi-USB.zip
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleLoadFromUsb}
                className="sr-only"
                aria-label="Load portable USB snapshot file"
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-[#CBD5E1] hover:text-[var(--cp-secondary)] font-medium transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Load USB Snapshot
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

      <UrbanPoacherTokenModal
        open={tokenModalOpen}
        initialTab={tokenModalTab}
        wallet={aiWallet}
        onClose={() => setTokenModalOpen(false)}
        onWalletUpdated={setAiWallet}
      />
      <OfflineIndicator />
      <VerifiedDownloadDock />
      {(isTouchModeActive || a11yPrefs.largeTouch) && (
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
        />
      )}
    </div>
  );
}
