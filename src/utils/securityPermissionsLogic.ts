/**
 * PlatyPi OS 1.1 — Security, Permissions, Safe Mode, Provenance & Versioned Module Registry
 *
 * Clearly distinguishes informational views from actions that affect a machine or network,
 * manages explicit user permissions, Safe / Recovery Mode, signed publisher provenance,
 * and a versioned module contract + hardware compatibility matrix.
 */

export type PermissionKey =
  | 'networkAccess'
  | 'deviceAccess'
  | 'locationAccess'
  | 'filesystemWrites'
  | 'scriptExecution'
  | 'externalToolLaunches';

export type ActionKind = 'informational' | 'simulated-preview' | 'system-or-network-action';

export interface PermissionPolicy {
  networkAccess: boolean;
  deviceAccess: boolean;
  locationAccess: boolean;
  filesystemWrites: boolean;
  scriptExecution: boolean;
  externalToolLaunches: boolean;
  requireConfirmForMutations: boolean;
}

export interface PermissionSpec {
  key: PermissionKey;
  label: string;
  scope: string;
  riskLevel: 'standard' | 'elevated';
  defaultEnabled: boolean;
  safeModeAllowed: boolean;
}

export const PERMISSION_SPECS: PermissionSpec[] = [
  {
    key: 'networkAccess',
    label: 'Network Access',
    scope: 'Public OSINT lookups (DNS/RDAP), OpenSky airspace feed, and optional cloud AI escalation.',
    riskLevel: 'standard',
    defaultEnabled: true,
    safeModeAllowed: false,
  },
  {
    key: 'deviceAccess',
    label: 'Device & Radio Access',
    scope: 'Read-only Wi-Fi interface scan, Web Bluetooth, HackRF/RTL-SDR, and Heltec T114 serial link.',
    riskLevel: 'elevated',
    defaultEnabled: true,
    safeModeAllowed: false,
  },
  {
    key: 'locationAccess',
    label: 'Location & GPS Fix',
    scope: 'Browser geolocation or Heltec GPS coordinates used strictly to center live airspace/RF radar.',
    riskLevel: 'standard',
    defaultEnabled: false,
    safeModeAllowed: false,
  },
  {
    key: 'filesystemWrites',
    label: 'Filesystem Writes',
    scope: 'Saving captures, USB snapshots, Model Vault imports/deletes, and atomic release updates.',
    riskLevel: 'elevated',
    defaultEnabled: true,
    safeModeAllowed: true,
  },
  {
    key: 'scriptExecution',
    label: 'Script Execution',
    scope: 'Running verification scripts, model vault syncs, and local llama.cpp wake/sleep commands.',
    riskLevel: 'elevated',
    defaultEnabled: false,
    safeModeAllowed: false,
  },
  {
    key: 'externalToolLaunches',
    label: 'External Tool Launches',
    scope: 'Launching native Wireshark GUI, tshark capture probes, or OS terminal helpers.',
    riskLevel: 'elevated',
    defaultEnabled: false,
    safeModeAllowed: false,
  },
];

export const DEFAULT_PERMISSION_POLICY: PermissionPolicy = {
  networkAccess: true,
  deviceAccess: true,
  locationAccess: false,
  filesystemWrites: true,
  scriptExecution: false,
  externalToolLaunches: false,
  requireConfirmForMutations: true,
};

export const FULL_TOOL_ACCESS_POLICY: PermissionPolicy = {
  networkAccess: true,
  deviceAccess: true,
  locationAccess: true,
  filesystemWrites: true,
  scriptExecution: true,
  externalToolLaunches: true,
  requireConfirmForMutations: true,
};

export const PLATYPI_PERMISSIONS_STORAGE_KEY = 'platypi_permissions_v1';
export const PLATYPI_SAFE_MODE_STORAGE_KEY = 'platypi_safe_mode_v1';
export const PLATYPI_ONBOARDING_STORAGE_KEY = 'platypi_onboarding_v1';
export const PLATYPI_ACCESSIBILITY_STORAGE_KEY = 'platypi_a11y_v1';
export const PLATYPI_FEATURE_FLAGS_STORAGE_KEY = 'platypi_feature_flags_v1';

export type AccessibilityTextScale = 'normal' | 'large' | 'xlarge';

export interface AccessibilityPreferences {
  highContrast: boolean;
  reducedMotion: boolean;
  largeTouch: boolean;
  textScale: AccessibilityTextScale;
  readableSpacing: boolean;
  strongFocus: boolean;
  screenReaderAnnouncements: boolean;
  optInLocalDiagnostics: boolean;
}

export const DEFAULT_A11Y_PREFERENCES: AccessibilityPreferences = {
  highContrast: false,
  reducedMotion: false,
  largeTouch: false,
  textScale: 'normal',
  readableSpacing: false,
  strongFocus: false,
  screenReaderAnnouncements: true,
  optInLocalDiagnostics: true,
};

export function normalizeAccessibilityPreferences(
  raw: Partial<AccessibilityPreferences> | null | undefined
): AccessibilityPreferences {
  const scale =
    raw?.textScale === 'large' || raw?.textScale === 'xlarge' || raw?.textScale === 'normal'
      ? raw.textScale
      : DEFAULT_A11Y_PREFERENCES.textScale;

  return {
    highContrast: Boolean(raw?.highContrast ?? DEFAULT_A11Y_PREFERENCES.highContrast),
    reducedMotion: Boolean(raw?.reducedMotion ?? DEFAULT_A11Y_PREFERENCES.reducedMotion),
    largeTouch: Boolean(raw?.largeTouch ?? DEFAULT_A11Y_PREFERENCES.largeTouch),
    textScale: scale,
    readableSpacing: Boolean(raw?.readableSpacing ?? DEFAULT_A11Y_PREFERENCES.readableSpacing),
    strongFocus: Boolean(raw?.strongFocus ?? DEFAULT_A11Y_PREFERENCES.strongFocus),
    screenReaderAnnouncements:
      typeof raw?.screenReaderAnnouncements === 'boolean'
        ? raw.screenReaderAnnouncements
        : DEFAULT_A11Y_PREFERENCES.screenReaderAnnouncements,
    optInLocalDiagnostics:
      typeof raw?.optInLocalDiagnostics === 'boolean'
        ? raw.optInLocalDiagnostics
        : DEFAULT_A11Y_PREFERENCES.optInLocalDiagnostics,
  };
}

export interface ActionAuthorizationResult {
  allowed: boolean;
  requiresConfirmation: boolean;
  blockedBySafeMode: boolean;
  missingPermission?: PermissionKey;
  reason: string;
}

/**
 * Evaluates whether an action is permitted under current Permissions + Safe Mode.
 */
export function evaluateActionAuthorization(params: {
  policy: PermissionPolicy;
  safeMode: boolean;
  requiredPermission?: PermissionKey;
  actionKind: ActionKind;
  isRecoveryAction?: boolean;
}): ActionAuthorizationResult {
  if (params.actionKind === 'informational') {
    return {
      allowed: true,
      requiresConfirmation: false,
      blockedBySafeMode: false,
      reason: 'Read-only informational view.',
    };
  }

  if (params.safeMode && !params.isRecoveryAction) {
    const spec = PERMISSION_SPECS.find((p) => p.key === params.requiredPermission);
    if (!spec || !spec.safeModeAllowed) {
      return {
        allowed: false,
        requiresConfirmation: false,
        blockedBySafeMode: true,
        missingPermission: params.requiredPermission,
        reason: 'Blocked while Safe / Recovery Mode is active. Only log inspection and update recovery are permitted.',
      };
    }
  }

  if (params.requiredPermission && !params.policy[params.requiredPermission]) {
    const spec = PERMISSION_SPECS.find((p) => p.key === params.requiredPermission);
    return {
      allowed: false,
      requiresConfirmation: false,
      blockedBySafeMode: false,
      missingPermission: params.requiredPermission,
      reason: `Enable "${spec?.label ?? params.requiredPermission}" in the Permission Center before running this action.`,
    };
  }

  return {
    allowed: true,
    requiresConfirmation:
      params.actionKind === 'system-or-network-action' && params.policy.requireConfirmForMutations,
    blockedBySafeMode: false,
    reason: 'Authorized under current permission policy.',
  };
}

export interface ModuleProvenanceContract {
  id: string;
  name: string;
  version: string;
  contractApi: string;
  publisher: string;
  signatureStatus: 'verified-core' | 'signed-optional' | 'unverified';
  signingKeyHint: string;
  featureFlag: string;
  enabledByDefault: boolean;
  safeModeLoaded: boolean;
  requiredPermissions: PermissionKey[];
  summary: string;
}

export const VERSIONED_MODULE_CONTRACTS: ModuleProvenanceContract[] = [
  {
    id: 'release-integrity',
    name: 'Release Integrity & Atomic Updater',
    version: '1.1.0',
    contractApi: 'platypi.release.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'verified-core',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'core.releaseIntegrity',
    enabledByDefault: true,
    safeModeLoaded: true,
    requiredPermissions: ['filesystemWrites'],
    summary: 'Signed release manifests, per-file SHA-256 verification, atomic update staging, and instant rollback.',
  },
  {
    id: 'model-vault',
    name: 'Model Vault & Storage Planner',
    version: '1.1.0',
    contractApi: 'platypi.vault.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'verified-core',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'core.modelVault',
    enabledByDefault: true,
    safeModeLoaded: true,
    requiredPermissions: ['filesystemWrites'],
    summary: 'Curated offline profiles, drive storage planning, checksum verification, drive import, and cleanup.',
  },
  {
    id: 'rf-sensor-fusion',
    name: 'Live RF, Radar & Sensor Fusion',
    version: '1.1.0',
    contractApi: 'platypi.rf.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'verified-core',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'lab.rfRadar',
    enabledByDefault: true,
    safeModeLoaded: false,
    requiredPermissions: ['deviceAccess', 'locationAccess'],
    summary: 'Zero-simulation live Wi-Fi, BLE, SDR, Heltec T114, and OpenSky ADS-B plotting.',
  },
  {
    id: 'pcap-wireshark-bridge',
    name: 'Captures & Wireshark/Npcap Bridge',
    version: '1.1.0',
    contractApi: 'platypi.pcap.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'verified-core',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'lab.wiresharkBridge',
    enabledByDefault: true,
    safeModeLoaded: false,
    requiredPermissions: ['deviceAccess', 'externalToolLaunches'],
    summary: 'Read-only packet capture inspection, driver verification, and native tshark interface discovery.',
  },
  {
    id: 'osint-defense-engine',
    name: 'Passive OSINT & Hardening Defense',
    version: '1.1.0',
    contractApi: 'platypi.osint.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'verified-core',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'lab.osintDefense',
    enabledByDefault: true,
    safeModeLoaded: false,
    requiredPermissions: ['networkAccess'],
    summary: 'Read-only DNS/SPF/DMARC, RDAP, OUI lookup, and workstation hardening audit checklists.',
  },
  {
    id: 'hybrid-ai-router',
    name: 'Task-Focused Local AI Router',
    version: '1.1.0',
    contractApi: 'platypi.ai.v1',
    publisher: 'PlatyPi Core Team',
    signatureStatus: 'signed-optional',
    signingKeyHint: 'RSA-2048 Keystore',
    featureFlag: 'ai.localRouter',
    enabledByDefault: true,
    safeModeLoaded: false,
    requiredPermissions: ['scriptExecution'],
    summary: 'Status explanations, reversible repair plans, automatic local model selection, and transparent execution logs.',
  },
];

export interface OsCompatibilityRow {
  variant: string;
  runOffUsb: string;
  permanentInstall: string;
  localAiSupport: string;
  hardwarePeripherals: string;
  touchProfile: string;
}

export const OS_COMPATIBILITY_MATRIX: OsCompatibilityRow[] = [
  {
    variant: 'PlatyPi OS for Raspberry Pi 5 (microSD / USB 3 SSD)',
    runOffUsb: 'Direct Flash',
    permanentInstall: 'Flagship OS',
    localAiSupport: 'llama.cpp ARM64 (Llama 3.2 3B / Gemma 4 E4B + Whisper)',
    hardwarePeripherals: '5" & 7" Pi Touch 2 DSI, USB Wi-Fi, BLE, RTL-SDR, HackRF, GPS, Heltec T114',
    touchProfile: '5" & 7" Pi Touch 2 + Browser Console',
  },
  {
    variant: 'PlatyPi OS for Raspberry Pi 5 (PCIe NVMe HAT+ Gen 3)',
    runOffUsb: 'Direct Flash',
    permanentInstall: 'Flagship Pro',
    localAiSupport: 'llama.cpp ARM64 (Gemma 4 E4B + Qwen 2.5 Coder 7B on 16 GB)',
    hardwarePeripherals: 'PCIe Gen 3 NVMe (~850 MB/s), Full RF/SDR/Mesh/GNSS Hardware Stack',
    touchProfile: '5" & 7" Pi Touch 2 + Headless AP',
  },
  {
    variant: 'PlatyPi Android Companion App (PlatyPi.apk)',
    runOffUsb: 'Sideload APK',
    permanentInstall: 'Maintained',
    localAiSupport: '100% Offline Local WebView + Optional Pi 5 Hotspot / USB-C Pair',
    hardwarePeripherals: 'Mobile Touch Controls, Offline Labs, Direct Pi 5 Remote Pairing',
    touchProfile: 'Mobile Touch Dock (?touch=1)',
  },
  {
    variant: 'Universal Browser Access (Any Laptop / Phone / Tablet)',
    runOffUsb: 'Zero Install',
    permanentInstall: 'Browser',
    localAiSupport: 'Powered by Raspberry Pi 5 Local AI over LAN / USB-C',
    hardwarePeripherals: 'Pi 5 Built-in Wi-Fi Hotspot (10.42.0.1) & USB-C Ethernet Gadget (10.55.0.1)',
    touchProfile: 'Responsive Desktop & Mobile',
  },
];

export interface ReleaseChangelogEntry {
  version: string;
  date: string;
  channel: 'stable' | 'beta';
  highlights: string[];
  knownIssues: string[];
}

export const RELEASE_NOTES_HISTORY: ReleaseChangelogEntry[] = [
  {
    version: '1.1.0 — Reliable Offline Edition',
    date: '2026-12-11',
    channel: 'stable',
    highlights: [
      'Signed release manifests (RSA-SHA256) with per-artifact hashes, sizes, hardware targets, and 1-click Verify Installation.',
      'Atomic update staging, validation, and instant rollback to the prior verified release snapshot.',
      'Unified Model Vault Manager with curated profiles (Minimal, Field, Developer, Full Offline) and pre-install Storage Planner.',
      'First-Boot Onboarding Wizard for Portable USB, Raspberry Pi, and Permanent Host installs.',
      'Unified System Control Center, Permission Center, Safe / Recovery Mode, and Task-Focused Local AI diagnostics.',
    ],
    knownIssues: [
      'Browser WebView sandboxes cannot query native Linux thermal sensors directly; host metrics activate automatically when served by the local USB or Pi backend.',
      'Large 14B workstation GGUF models require 16 GB+ host RAM and are automatically excluded from Raspberry Pi 4/5 Field profiles.',
    ],
  },
  {
    version: '1.0.0 — Portable Companion Foundation',
    date: '2026-12-10',
    channel: 'stable',
    highlights: [
      'Zero-simulation live RF radar, captures lab, BLE/audio monitor, OSINT & defense workbench, and 100% local offline Android APK.',
      'Flagship Raspberry Pi 5 OS and multi-OS companion kits for Windows, Mac, Kali, Parrot, Raspberry Pi, and Android.',
    ],
    knownIssues: [
      'Replaced scattered per-OS model downloaders with the consolidated Model Vault Manager in 1.1.0.',
    ],
  },
];
