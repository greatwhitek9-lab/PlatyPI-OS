import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import type { SignedReleaseManifest } from '../utils/releaseIntegrityLogic';
import {
  type DetectedUsbDrive,
  validateUsbMountTarget,
} from '../utils/flashDriveBuilderLogic';
import {
  downloadFromEndpoint,
  downloadFromPostEndpoint,
  formatDownloadSize,
} from '../utils/browserDownload';
import {
  computePi5StoragePlan,
  countPi5CustomDifferences,
  deleteCustomPi5Profile,
  formatPi5DirectImageFilename,
  formatPi5KitFilename,
  getPi5BrowserAccessUrls,
  getPi5PresetSpec,
  PI5_BOOT_MEDIA_SPECS,
  PI5_PRESETS,
  type CustomPi5Profile,
  type Pi5BootMedia,
  type Pi5OsBuildConfig,
  type Pi5PresetId,
  upsertCustomPi5Profile,
  validatePi5AccessConfig,
} from '../utils/pi5ImageBuilderLogic';
import {
  DEFAULT_PI5_SSH_REMOTE_CONFIG,
  normalizePi5SshRemoteConfig,
  PLATYPI_PI5_REMOTE_CFG_STORAGE_KEY,
  type Pi5SshRemoteConfig,
} from '../utils/pi5StandaloneOsAssets';
import {
  DEFAULT_PI5_ONE_SHOT_CONFIG,
  PI5_BOOTFS_BUNDLE_FILENAME,
  PI5_BUNDLED_FLASH_FILENAME,
  PI5_ONE_SHOT_FILENAME,
  type Pi5OneShotConfig,
} from '../utils/pi5OneShotInstaller';
import {
  type Pi5ProvisionReceipt,
  Pi5QuickFlashView,
} from './Pi5QuickFlashView';
import { Pi5CustomImageView } from './Pi5CustomImageView';

export interface FlashDriveBuilderPanelProps {
  releaseManifest: SignedReleaseManifest | null;
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  onMarkUsbBackupDone?: () => void;
  phoneLinkMode?: 'standalone-wifi' | 'linked-pi5-ssh';
  onOpenPi5SshLinkPopup?: (simulateOnline?: boolean) => void;
}

type Pi5StudioMode = 'quick' | 'custom';

const CUSTOM_PI5_PROFILES_STORAGE_KEY = 'platypi_pi5_custom_profiles_v1';

function loadSavedPi5Profiles(): CustomPi5Profile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PI5_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomPi5Profile[]) : [];
  } catch {
    return [];
  }
}

function loadSavedPi5SshRemoteConfig(): Pi5SshRemoteConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_PI5_SSH_REMOTE_CONFIG };
  try {
    const raw = window.localStorage.getItem(PLATYPI_PI5_REMOTE_CFG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PI5_SSH_REMOTE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<Pi5SshRemoteConfig>;
    return normalizePi5SshRemoteConfig(parsed);
  } catch {
    return { ...DEFAULT_PI5_SSH_REMOTE_CONFIG };
  }
}

export function FlashDriveBuilderPanel({
  releaseManifest,
  captures,
  getWorkspaceSnapshotJson,
  onMarkUsbBackupDone,
  phoneLinkMode = 'standalone-wifi',
  onOpenPi5SshLinkPopup,
}: FlashDriveBuilderPanelProps) {
  const [studioMode, setStudioMode] = useState<Pi5StudioMode>('quick');
  const [oneShotConfig, setOneShotConfig] = useState<Pi5OneShotConfig>(() => ({
    ...DEFAULT_PI5_ONE_SHOT_CONFIG,
  }));
  const [isBuildingBundledFlash, setIsBuildingBundledFlash] = useState(false);
  const [bundledFlashStatus, setBundledFlashStatus] = useState<string | null>(null);
  const [isBuildingBootfsBundle, setIsBuildingBootfsBundle] = useState(false);
  const [isBuildingOneShot, setIsBuildingOneShot] = useState(false);
  const [oneShotStatus, setOneShotStatus] = useState<string | null>(null);

  const [config, setConfig] = useState<Pi5OsBuildConfig>(() => ({
    ...PI5_PRESETS['pi5-field'].defaultConfig,
  }));
  const [savedProfiles, setSavedProfiles] = useState<CustomPi5Profile[]>(loadSavedPi5Profiles);
  const [sshRemoteConfig, setSshRemoteConfig] = useState<Pi5SshRemoteConfig>(
    loadSavedPi5SshRemoteConfig
  );

  const [mountPathInput, setMountPathInput] = useState('');
  const [detectedDrives, setDetectedDrives] = useState<DetectedUsbDrive[]>([]);
  const [isScanningDrives, setIsScanningDrives] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const [isBuildingKit, setIsBuildingKit] = useState(false);
  const [kitDownloadStatus, setKitDownloadStatus] = useState<string | null>(null);
  const [isBuildingDirectImage, setIsBuildingDirectImage] = useState(false);
  const [directImageStatus, setDirectImageStatus] = useState<string | null>(null);

  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [apkDownloadStatus, setApkDownloadStatus] = useState<string | null>(null);
  const [isDownloadingSshPack, setIsDownloadingSshPack] = useState(false);
  const [sshPackStatus, setSshPackStatus] = useState<string | null>(null);

  const [isProvisioning, setIsProvisioning] = useState(false);
  const [provisionProgressText, setProvisionProgressText] = useState<string | null>(null);
  const [provisionReceipt, setProvisionReceipt] = useState<Pi5ProvisionReceipt | null>(null);
  const [provisionError, setProvisionError] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activePreset = useMemo(() => getPi5PresetSpec(config.presetId), [config.presetId]);
  const customDiffCount = useMemo(
    () => countPi5CustomDifferences(config, activePreset.defaultConfig),
    [config, activePreset]
  );
  const validation = useMemo(() => validatePi5AccessConfig(config), [config]);
  const storagePlan = useMemo(
    () => computePi5StoragePlan(config, captures.length),
    [config, captures.length]
  );
  const urls = useMemo(() => getPi5BrowserAccessUrls(config), [config]);
  const activeMedia = PI5_BOOT_MEDIA_SPECS[config.bootMedia];

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PI5_PROFILES_STORAGE_KEY, JSON.stringify(savedProfiles));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedProfiles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLATYPI_PI5_REMOTE_CFG_STORAGE_KEY,
        JSON.stringify(normalizePi5SshRemoteConfig(sshRemoteConfig))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [sshRemoteConfig]);

  const handleUpdateSshRemoteConfig = (patch: Partial<Pi5SshRemoteConfig>) => {
    setSshRemoteConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectPreset = (presetId: Pi5PresetId) => {
    const spec = getPi5PresetSpec(presetId);
    setConfig({ ...spec.defaultConfig });
  };

  const handleSelectBootMedia = (media: Pi5BootMedia) => {
    setConfig((prev) => ({
      ...prev,
      bootMedia: media,
      enablePcieGen3: media === 'nvme' ? true : prev.enablePcieGen3,
    }));
  };

  const handleUpdateField = <K extends keyof Pi5OsBuildConfig>(
    key: K,
    value: Pi5OsBuildConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetToPresetDefaults = () => {
    setConfig({ ...activePreset.defaultConfig });
  };

  const handleSaveProfile = (name: string) => {
    setSavedProfiles((prev) => upsertCustomPi5Profile(prev, { name, config }));
  };

  const handleLoadProfile = (profile: CustomPi5Profile) => {
    setConfig({ ...profile.config });
    setKitDownloadStatus(
      `Loaded Pi 5 profile "${profile.name}" (${PI5_BOOT_MEDIA_SPECS[profile.config.bootMedia].shortLabel}).`
    );
  };

  const handleDeleteProfile = (profileId: string) => {
    setSavedProfiles((prev) => deleteCustomPi5Profile(prev, profileId));
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2200);
  };

  const buildPayloadSnapshotAndCaptures = () => {
    const snapshotJson = config.includeWorkspaceSnapshot ? getWorkspaceSnapshotJson() : null;
    const captureExports = config.includeCapturesFolder
      ? captures.map((c) => ({
          filename:
            c.filename ||
            `${c.id}_${c.protocol.toLowerCase().replace(/[^a-z0-9]/g, '_')}.json`,
          content: JSON.stringify(c, null, 2),
        }))
      : [];
    return { snapshotJson, captureExports };
  };

  const fetchDrives = async () => {
    setIsScanningDrives(true);
    setScanNote(null);
    try {
      const res = await fetch('/api/flash-drive/drives');
      const data = (await res.json()) as {
        ok: boolean;
        drives: DetectedUsbDrive[];
        note?: string;
        error?: string;
      };
      if (data.ok) {
        setDetectedDrives(data.drives || []);
        setScanNote(data.note || null);
        if (data.drives && data.drives.length > 0 && !mountPathInput) {
          setMountPathInput(data.drives[0].mountPath);
        }
      } else {
        setScanNote(data.error || 'Failed to scan removable storage.');
      }
    } catch {
      setScanNote('Could not query host drives (preview environment active).');
    } finally {
      setIsScanningDrives(false);
    }
  };

  useEffect(() => {
    void fetchDrives();
  }, []);

  const handleUpdateOneShotConfig = (patch: Partial<Pi5OneShotConfig>) => {
    setOneShotConfig((prev) => ({ ...prev, ...patch }));
  };

  const buildOneShotSnapshotAndCaptures = () => {
    const snapshotJson = oneShotConfig.includeWorkspaceSnapshot
      ? getWorkspaceSnapshotJson()
      : null;
    const captureExports = oneShotConfig.includeCapturesFolder
      ? captures.map((c) => ({
          filename:
            c.filename ||
            `${c.id}_${c.protocol.toLowerCase().replace(/[^a-z0-9]/g, '_')}.json`,
          content: JSON.stringify(c, null, 2),
        }))
      : [];
    return { snapshotJson, captureExports };
  };

  const handleDownloadBundledFlash = async () => {
    setIsBuildingBundledFlash(true);
    setBundledFlashStatus(
      `Packaging ${PI5_BUNDLED_FLASH_FILENAME} (Pi OS 64-bit + PlatyPi OS + Kali & Parrot repos)...`
    );
    try {
      const { snapshotJson, captureExports } = buildOneShotSnapshotAndCaptures();
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/bundled-flash',
        PI5_BUNDLED_FLASH_FILENAME,
        {
          config: oneShotConfig,
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setBundledFlashStatus(
              `Downloading ${PI5_BUNDLED_FLASH_FILENAME}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setBundledFlashStatus(
        `Ready: ${result.filename} (${formatDownloadSize(result.bytes)}). Run "sudo bash ./${PI5_BUNDLED_FLASH_FILENAME}" to output a single Custom Pi 5 .img.xz (or pass --flash=/dev/sdX) — no bare-metal bake required.`
      );
      if (oneShotConfig.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setBundledFlashStatus(
        `Error: ${err instanceof Error ? err.message : 'Failed to package Custom Pi 5 Imager.'}`
      );
    } finally {
      setIsBuildingBundledFlash(false);
    }
  };

  const handleDownloadBootfsBundle = async () => {
    setIsBuildingBootfsBundle(true);
    setBundledFlashStatus(`Packaging ${PI5_BOOTFS_BUNDLE_FILENAME} for Raspberry Pi Imager bootfs...`);
    try {
      const { snapshotJson, captureExports } = buildOneShotSnapshotAndCaptures();
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/bootfs-bundle',
        PI5_BOOTFS_BUNDLE_FILENAME,
        {
          config: oneShotConfig,
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setBundledFlashStatus(
              `Downloading ${PI5_BOOTFS_BUNDLE_FILENAME}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setBundledFlashStatus(
        `Ready: ${result.filename} (${formatDownloadSize(result.bytes)}). Unzip & run inject-bootfs.ps1 (Windows) or bash ./inject-bootfs.sh (macOS/Linux) on your freshly flashed bootfs drive.`
      );
      if (oneShotConfig.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setBundledFlashStatus(
        `Error: ${err instanceof Error ? err.message : 'Failed to build bootfs bundle.'}`
      );
    } finally {
      setIsBuildingBootfsBundle(false);
    }
  };

  const handleDownloadOneShotInstaller = async () => {
    setIsBuildingOneShot(true);
    setOneShotStatus(`Packaging self-contained ${PI5_ONE_SHOT_FILENAME}...`);
    try {
      const { snapshotJson, captureExports } = buildOneShotSnapshotAndCaptures();
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/one-shot-installer',
        PI5_ONE_SHOT_FILENAME,
        {
          config: oneShotConfig,
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setOneShotStatus(
              `Downloading ${PI5_ONE_SHOT_FILENAME}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setOneShotStatus(
        `Ready: ${result.filename} (${formatDownloadSize(result.bytes)}). Copy to your Pi 5 and run: bash ./${PI5_ONE_SHOT_FILENAME}`
      );
      if (oneShotConfig.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setOneShotStatus(
        `Error: ${err instanceof Error ? err.message : 'Failed to build Pi 5 one-shot installer.'}`
      );
    } finally {
      setIsBuildingOneShot(false);
    }
  };

  const handleDirectProvisionAlongsidePios = async () => {
    const val = validateUsbMountTarget(mountPathInput);
    if (!val.valid) {
      setProvisionError(val.error || 'Invalid target bootfs mount path.');
      return;
    }

    setIsProvisioning(true);
    setProvisionError(null);
    setProvisionReceipt(null);
    setProvisionProgressText(
      `Bundling PlatyPi OS alongside Raspberry Pi OS onto ${val.normalizedPath}...`
    );

    try {
      const { snapshotJson, captureExports } = buildOneShotSnapshotAndCaptures();
      const res = await fetch('/api/pi5-os/provision-bootfs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'alongside-pios',
          targetPath: val.normalizedPath,
          oneShotConfig,
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<Pi5ProvisionReceipt>;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Bootfs bundling failed with HTTP ${res.status}`);
      }
      setProvisionReceipt({
        targetDir: data.targetDir || val.normalizedPath,
        filesWritten: data.filesWritten ?? 0,
        totalBytes: data.totalBytes ?? 0,
        verifiedChecksums: data.verifiedChecksums ?? 0,
        checksumMismatches: data.checksumMismatches ?? [],
        snapshotWritten: Boolean(data.snapshotWritten),
        capturesWritten: data.capturesWritten ?? 0,
        builtVersion: data.builtVersion || releaseManifest?.versionName || '1.1.0',
      });
      setProvisionProgressText(
        'Bundled onto bootfs (SHA-256 verified). Insert into your Pi 5 — Raspberry Pi OS will boot and auto-start PlatyPi OS.'
      );
      if (oneShotConfig.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setProvisionError(err instanceof Error ? err.message : 'Bootfs bundling failed.');
      setProvisionProgressText(null);
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleDownloadKit = async () => {
    if (!validation.valid) {
      setKitDownloadStatus(`Fix configuration errors first: ${validation.errors.join(' ')}`);
      return;
    }
    const filename = formatPi5KitFilename(config);
    setIsBuildingKit(true);
    setKitDownloadStatus(`Packaging Unified Bare-Metal & Quick-Flash Kit (${filename})...`);
    try {
      const { snapshotJson, captureExports } = buildPayloadSnapshotAndCaptures();
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/build-kit',
        filename,
        {
          config,
          sshConfig: normalizePi5SshRemoteConfig(sshRemoteConfig),
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setKitDownloadStatus(
              `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setKitDownloadStatus(
        `Ready: ${result.filename} (${formatDownloadSize(result.bytes)}). Includes standalone OS baker + standard-drive first-boot converter for ${activeMedia.shortLabel}.`
      );
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setKitDownloadStatus(
        `Error: ${err instanceof Error ? err.message : 'Failed to build Raspberry Pi 5 OS kit.'}`
      );
    } finally {
      setIsBuildingKit(false);
    }
  };

  const handleDownloadDirectImage = async () => {
    if (!validation.valid) {
      setDirectImageStatus(`Fix configuration errors first: ${validation.errors.join(' ')}`);
      return;
    }
    const filename = formatPi5DirectImageFilename(config);
    setIsBuildingDirectImage(true);
    setDirectImageStatus(`Building Free-Standing PlatyPiOS direct-flash image (${filename})...`);
    try {
      const { snapshotJson, captureExports } = buildPayloadSnapshotAndCaptures();
      const result = await downloadFromPostEndpoint(
        '/api/pi5-os/build-direct-image',
        filename,
        {
          config,
          sshConfig: normalizePi5SshRemoteConfig(sshRemoteConfig),
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setDirectImageStatus(
              `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (!result.ok) {
        throw new Error(result.error);
      }
      setDirectImageStatus(
        `Ready: ${result.filename} (${formatDownloadSize(result.bytes)} compressed · 69 MB MBR + FAT32 bootfs + full PlatyPiOS runtime). Open Raspberry Pi Imager → Choose OS → Use custom to flash ${activeMedia.shortLabel}.`
      );
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setDirectImageStatus(
        `Error: ${err instanceof Error ? err.message : 'Failed to build direct-flash Raspberry Pi 5 OS image.'}`
      );
    } finally {
      setIsBuildingDirectImage(false);
    }
  };

  const handleDownloadStandaloneBaker = async () => {
    if (!validation.valid) {
      setDirectImageStatus(`Fix configuration errors first: ${validation.errors.join(' ')}`);
      return;
    }
    setDirectImageStatus('Generating Zero-Pi-OS bare-metal Debian 12 + Pi 5 kernel baker script...');
    const res = await downloadFromPostEndpoint(
      '/api/pi5-os/standalone-baker',
      'build-platypi-standalone-os.sh',
      { config, sshConfig: normalizePi5SshRemoteConfig(sshRemoteConfig) },
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setDirectImageStatus(
            `Downloading build-platypi-standalone-os.sh: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
          );
        },
      }
    );
    if (res.ok) {
      setDirectImageStatus(
        `Saved ${res.filename} (${formatDownloadSize(res.bytes)}). Run "sudo bash ./build-platypi-standalone-os.sh" on Linux/WSL2 to bake a full bare-metal ARM64 Debian + Kali .img.xz without Raspberry Pi OS.`
      );
    } else {
      setDirectImageStatus(`Error: ${res.error}`);
    }
  };

  const handleDownloadClientSshPack = async () => {
    setIsDownloadingSshPack(true);
    setSshPackStatus('Packaging Multi-Device Laptop & Termux SSH Connect Pack (.zip)...');
    try {
      const res = await downloadFromPostEndpoint(
        '/api/pi5-os/client-ssh-pack',
        'PlatyPi-Remote-SSH-Pack.zip',
        { config, sshConfig: normalizePi5SshRemoteConfig(sshRemoteConfig) },
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setSshPackStatus(
              `Downloading PlatyPi-Remote-SSH-Pack.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (res.ok) {
        setSshPackStatus(
          `Ready: ${res.filename} (${formatDownloadSize(res.bytes)}) — includes ~/.ssh/config aliases, Windows PowerShell tunnel script, and macOS/Linux/Termux tunnel script.`
        );
      } else {
        setSshPackStatus(`Error: ${res.error}`);
      }
    } finally {
      setIsDownloadingSshPack(false);
    }
  };

  const handleDownloadImagerManifest = async () => {
    setBundledFlashStatus('Generating Raspberry Pi Imager repository manifest (platypi-pi5-imager.json)...');
    const res = await downloadFromEndpoint(
      '/api/pi5-os/imager-manifest?download=1',
      'platypi-pi5-imager.json',
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setBundledFlashStatus(
            `Downloading platypi-pi5-imager.json: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
          );
        },
      }
    );
    if (res.ok) {
      const msg = `Saved platypi-pi5-imager.json (${formatDownloadSize(res.bytes)}) with live SHA-256 checksums for Raspberry Pi Imager (--repo).`;
      setDirectImageStatus(msg);
      setBundledFlashStatus(msg);
    } else {
      const errMsg = `Error: ${res.error}`;
      setDirectImageStatus(errMsg);
      setBundledFlashStatus(errMsg);
    }
  };

  const handleDownloadAndroidApk = async () => {
    setIsDownloadingApk(true);
    const filename = 'PlatyPi.apk';
    setApkDownloadStatus(
      `Packaging unified standalone + Pi 5 SSH auto-link ${filename}...`
    );
    try {
      const res = await downloadFromEndpoint(
        '/api/android-apk?mode=offline-static',
        filename,
        {
          onProgress: ({ loadedBytes, totalBytes, percent }) => {
            setApkDownloadStatus(
              `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
            );
          },
        }
      );
      if (res.ok) {
        setApkDownloadStatus(
          `Ready: ${res.filename} (${formatDownloadSize(res.bytes)}). Standalone Online + Offline Android companion — uses phone Wi-Fi / cell data automatically plus Pi 5 SSH linking.`
        );
      } else {
        setApkDownloadStatus(`Error: ${res.error}`);
      }
    } finally {
      setIsDownloadingApk(false);
    }
  };

  const handleDownloadAndroidKit = async () => {
    setApkDownloadStatus('Packaging unified Android Studio APK Project Kit (.zip)...');
    const res = await downloadFromEndpoint(
      '/api/android-apk-kit?mode=offline-static',
      'PlatyPi-Android-APK-Kit.zip',
      {
        onProgress: ({ loadedBytes, totalBytes, percent }) => {
          setApkDownloadStatus(
            `Downloading PlatyPi-Android-APK-Kit.zip: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)`
          );
        },
      }
    );
    if (res.ok) {
      setApkDownloadStatus(
        `Ready: ${res.filename} (${formatDownloadSize(res.bytes)}) — unified standalone + Pi 5 SSH auto-link Android Studio source kit.`
      );
    } else {
      setApkDownloadStatus(`Error: ${res.error}`);
    }
  };

  const handleDirectProvision = async () => {
    if (!validation.valid) {
      setProvisionError(validation.errors.join(' '));
      return;
    }
    const val = validateUsbMountTarget(mountPathInput);
    if (!val.valid) {
      setProvisionError(val.error || 'Invalid target bootfs mount path.');
      return;
    }

    setIsProvisioning(true);
    setProvisionError(null);
    setProvisionReceipt(null);
    setProvisionProgressText(
      `Injecting PlatyPi OS for Raspberry Pi 5 (${activeMedia.shortLabel}) to ${val.normalizedPath}...`
    );

    try {
      const { snapshotJson, captureExports } = buildPayloadSnapshotAndCaptures();
      const res = await fetch('/api/pi5-os/provision-bootfs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPath: val.normalizedPath,
          config,
          sshConfig: normalizePi5SshRemoteConfig(sshRemoteConfig),
          workspaceSnapshotJson: snapshotJson,
          captureExports,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<Pi5ProvisionReceipt>;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Injection failed with HTTP ${res.status}`);
      }
      setProvisionReceipt({
        targetDir: data.targetDir || val.normalizedPath,
        filesWritten: data.filesWritten ?? 0,
        totalBytes: data.totalBytes ?? 0,
        verifiedChecksums: data.verifiedChecksums ?? 0,
        checksumMismatches: data.checksumMismatches ?? [],
        snapshotWritten: Boolean(data.snapshotWritten),
        capturesWritten: data.capturesWritten ?? 0,
        builtVersion: data.builtVersion || releaseManifest?.versionName || '1.1.0',
      });
      setProvisionProgressText(
        'Standard drive converted & armed for autonomous PlatyPiOS boot (SHA-256 verified).'
      );
      if (config.includeWorkspaceSnapshot && onMarkUsbBackupDone) {
        onMarkUsbBackupDone();
      }
    } catch (err: unknown) {
      setProvisionError(err instanceof Error ? err.message : 'Pi 5 overlay injection failed.');
      setProvisionProgressText(null);
    } finally {
      setIsProvisioning(false);
    }
  };

  return (
    <div className="space-y-6 pb-12" data-testid="pi5-os-studio">
      {/* TOP WORKSPACE HEADER + CLEAN TWO-MODE SWITCHER */}
      <section className="bg-[#11161D] border border-[var(--cp-border)] rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span>Raspberry Pi 5</span>
              <span aria-hidden="true">·</span>
              <span>Custom OS Imager</span>
              <span aria-hidden="true">·</span>
              <span>Kali &amp; Parrot Tool Repos</span>
            </div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[#F8FAFC]">
              PlatyPi OS for Raspberry Pi 5
            </h2>
            <p className="text-xs md:text-sm text-[var(--cp-muted)] max-w-2xl leading-relaxed">
              Flash a complete Custom Pi 5 OS (64-bit Pi OS + PlatyPi OS + Kali Linux &amp; Parrot
              OS tool repos) ready for full usage on first boot—no separate bare-metal bake needed.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Raspberry Pi 5 OS builder mode"
            data-testid="pi5-mode-switcher"
            className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-[#090D12] border border-[#1E293B] rounded-xl self-start lg:self-auto max-w-full shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'quick'}
              data-testid="pi5-mode-quick"
              onClick={() => setStudioMode('quick')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                studioMode === 'quick'
                  ? 'bg-[#14B8A6] text-[#042F2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Custom Pi 5 Imager</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'custom'}
              data-testid="pi5-mode-custom"
              onClick={() => setStudioMode('custom')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                studioMode === 'custom'
                  ? 'bg-[#14B8A6] text-[#042F2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                Hardware &amp; Partition Profile
                {customDiffCount > 0 ? ` (${customDiffCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Clean Single-Row Live Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-4 border-t border-[var(--cp-border)] text-xs">
          <div className="min-w-0">
            <div className="text-slate-400">Imager Mode</div>
            <div className="text-xs sm:text-sm font-semibold text-[#F8FAFC] mt-0.5 break-words">
              {studioMode === 'quick' ? (
                <>
                  Pi OS + PlatyPi OS
                  <span className="font-mono text-xs text-[#5EEAD4] ml-1.5">· No Bake</span>
                </>
              ) : (
                <>
                  {activePreset.name}
                  <span className="font-mono text-xs text-[#5EEAD4] ml-1.5">
                    · {activeMedia.shortLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-slate-400">
              {studioMode === 'quick' ? 'Security Tool Repos' : 'Storage Footprint'}
            </div>
            <div className="text-xs sm:text-sm font-semibold font-mono text-[#F8FAFC] tabular-nums mt-0.5 break-words">
              {studioMode === 'quick' ? (
                [
                  oneShotConfig.enableKaliToolRepo ? 'Kali' : null,
                  oneShotConfig.enableParrotToolRepo ? 'Parrot' : null,
                ]
                  .filter(Boolean)
                  .join(' + ') || 'Pi OS Base'
              ) : (
                <>
                  ~{storagePlan.totalRequiredGb.toFixed(1)} GB
                  <span className="text-xs font-normal text-slate-400 ml-1">
                    / {storagePlan.usableStorageGb.toFixed(1)} GB
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-slate-400">LAN / mDNS Access</div>
            <div className="text-xs sm:text-sm font-semibold font-mono text-[#5EEAD4] mt-0.5 break-all sm:break-words">
              {studioMode === 'quick'
                ? oneShotConfig.keepExistingHostname
                  ? `raspberrypi.local:${oneShotConfig.appPort}`
                  : `${oneShotConfig.hostname}.local:${oneShotConfig.appPort}`
                : urls.mdnsUrl.replace('http://', '')}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-slate-400">Safety &amp; Fit Check</div>
            <div className="text-xs sm:text-sm font-semibold mt-0.5 flex items-center gap-1.5 min-w-0">
              {studioMode === 'quick' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400 break-words">Non-Destructive · Ready</span>
                </>
              ) : validation.valid && storagePlan.fitsStorage && !storagePlan.ramFitWarning ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400 break-words">Ready ({config.ramTierGb} GB Pi 5)</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-amber-400 break-words">Review Settings</span>
                </>
              )}
            </div>
          </div>
        </div>

        {studioMode === 'custom' && storagePlan.storageWarning && (
          <div
            role="alert"
            className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-lg text-xs text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-amber-300">Storage Notice: </span>
              {storagePlan.storageWarning}
            </div>
          </div>
        )}
      </section>

      {/* ACTIVE MODE WORKSPACE */}
      {studioMode === 'quick' ? (
        <Pi5QuickFlashView
          oneShotConfig={oneShotConfig}
          onUpdateOneShotConfig={handleUpdateOneShotConfig}
          isBuildingBundledFlash={isBuildingBundledFlash}
          bundledFlashStatus={bundledFlashStatus}
          onDownloadBundledFlash={() => void handleDownloadBundledFlash()}
          isBuildingBootfsBundle={isBuildingBootfsBundle}
          onDownloadBootfsBundle={() => void handleDownloadBootfsBundle()}
          onDirectProvisionAlongsidePios={() => void handleDirectProvisionAlongsidePios()}
          isBuildingOneShot={isBuildingOneShot}
          oneShotStatus={oneShotStatus}
          onDownloadOneShot={() => void handleDownloadOneShotInstaller()}
          config={config}
          capturesCount={captures.length}
          isBuildingDirectImage={isBuildingDirectImage}
          directImageStatus={directImageStatus}
          onDownloadDirectImage={() => void handleDownloadDirectImage()}
          onDownloadStandaloneBaker={() => void handleDownloadStandaloneBaker()}
          isBuildingKit={isBuildingKit}
          kitDownloadStatus={kitDownloadStatus}
          onDownloadKit={() => void handleDownloadKit()}
          onDownloadImagerManifest={() => void handleDownloadImagerManifest()}
          isDownloadingApk={isDownloadingApk}
          apkDownloadStatus={apkDownloadStatus}
          onDownloadAndroidApk={() => void handleDownloadAndroidApk()}
          onDownloadAndroidKit={() => void handleDownloadAndroidKit()}
          phoneLinkMode={phoneLinkMode}
          onOpenPi5SshLinkPopup={onOpenPi5SshLinkPopup}
          sshRemoteConfig={sshRemoteConfig}
          onUpdateSshRemoteConfig={handleUpdateSshRemoteConfig}
          isDownloadingSshPack={isDownloadingSshPack}
          sshPackStatus={sshPackStatus}
          onDownloadClientSshPack={() => void handleDownloadClientSshPack()}
          detectedDrives={detectedDrives}
          isScanningDrives={isScanningDrives}
          scanNote={scanNote}
          onRefreshDrives={() => void fetchDrives()}
          mountPathInput={mountPathInput}
          onMountPathChange={setMountPathInput}
          isProvisioning={isProvisioning}
          provisionProgressText={provisionProgressText}
          provisionError={provisionError}
          provisionReceipt={provisionReceipt}
          onDirectProvision={() => void handleDirectProvision()}
          copiedId={copiedId}
          onCopy={copyText}
          onOpenCustomBuilder={() => setStudioMode('custom')}
        />
      ) : (
        <Pi5CustomImageView
          config={config}
          onSelectPreset={handleSelectPreset}
          onUpdateField={handleUpdateField}
          customDiffCount={customDiffCount}
          onResetToPresetDefaults={handleResetToPresetDefaults}
          validation={validation}
          storagePlan={storagePlan}
          capturesCount={captures.length}
          savedProfiles={savedProfiles}
          onSaveProfile={handleSaveProfile}
          onLoadProfile={handleLoadProfile}
          onDeleteProfile={handleDeleteProfile}
          isBuildingDirectImage={isBuildingDirectImage}
          directImageStatus={directImageStatus}
          onDownloadDirectImage={() => void handleDownloadDirectImage()}
          onDownloadStandaloneBaker={() => void handleDownloadStandaloneBaker()}
          isBuildingKit={isBuildingKit}
          kitDownloadStatus={kitDownloadStatus}
          onDownloadKit={() => void handleDownloadKit()}
          onDownloadImagerManifest={() => void handleDownloadImagerManifest()}
          detectedDrives={detectedDrives}
          isScanningDrives={isScanningDrives}
          scanNote={scanNote}
          onRefreshDrives={() => void fetchDrives()}
          mountPathInput={mountPathInput}
          onMountPathChange={setMountPathInput}
          isProvisioning={isProvisioning}
          provisionProgressText={provisionProgressText}
          provisionError={provisionError}
          provisionReceipt={provisionReceipt}
          onDirectProvision={() => void handleDirectProvision()}
          sshRemoteConfig={sshRemoteConfig}
          copiedId={copiedId}
          onCopy={copyText}
        />
      )}
    </div>
  );
}
