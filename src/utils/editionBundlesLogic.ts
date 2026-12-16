import type {
  FlashDriveAiPackId,
  FlashDriveCapacityTier,
  FlashDriveProvisionOptions,
} from './flashDriveBuilderLogic';

export type PlatyPiEditionId = 'lite' | 'os' | 'beast';

export interface PlatyPiEditionSpec {
  id: PlatyPiEditionId;
  name: string;
  folderName: string;
  zipFilename: string;
  badge: string;
  recommendedDriveLabel: string;
  minStorageGb: number;
  capacityTier: FlashDriveCapacityTier;
  aiPackId: FlashDriveAiPackId;
  aiSummary: string;
  aiSizeGb: number;
  offlineScope: string;
  bootOsList: string[];
  summary: string;
  highlights: string[];
  excludedSummary: string | null;
  provisionOptions: FlashDriveProvisionOptions;
}

export const PLATYPI_EDITION_ORDER: readonly PlatyPiEditionId[] = ['lite', 'os', 'beast'] as const;

export const PLATYPI_EDITIONS: Record<PlatyPiEditionId, PlatyPiEditionSpec> = {
  lite: {
    id: 'lite',
    name: 'PlatyPi Lite',
    folderName: 'PlatyPi-Lite',
    zipFilename: 'PlatyPi-Lite-Folder.zip',
    badge: 'Pocket USB · 16 GB+',
    recommendedDriveLabel: '16 GB+ USB Stick / microSD',
    minStorageGb: 16,
    capacityTier: '16gb',
    aiPackId: 'edge-4b',
    aiSummary: 'Smallest On-Board LLM (Gemma 4 E4B · ~5 GB)',
    aiSizeGb: 5.0,
    offlineScope: 'Boots from USB on Android, macOS, Windows, Kali & Parrot with compact on-board AI',
    bootOsList: ['Android', 'macOS', 'Windows', 'Kali', 'Parrot OS'],
    summary:
      'Just enough to boot PlatyPi straight off a pocket USB stick across Android, macOS, Windows, Kali, and Parrot OS with the smallest local on-board LLM.',
    highlights: [
      'One complete folder (PlatyPi-Lite/) ready to boot off any 16 GB+ USB stick or external HD',
      'All 5 OS booters (Android APK/Termux, macOS, Windows, Kali, Parrot) + UEFI/GRUB & Ventoy boot pack',
      'Full 20-adapter external driver pack (Wi-Fi, BLE, SDR, LoRa, USB GbE, GPS, NFC) + Tor/DuckDuckGo starter',
      'Pre-wired for the smallest local LLM (Gemma 4 E4B · ~5 GB) + SHA-256 verification',
    ],
    excludedSummary: 'Skips Raspberry Pi SD Imager kit, Android Gradle sources, and 14B/27B models.',
    provisionOptions: {
      targetLabel: 'PLATYPI_LT',
      capacityTier: '16gb',
      aiPackId: 'edge-4b',
      includePiSdKit: false,
      includeAndroidKit: false,
      includeOfflineApk: true,
      includeWiresharkDrivers: false,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
      includeVentoyIgnoreConfig: true,
    },
  },
  os: {
    id: 'os',
    name: 'PlatyPi OS',
    folderName: 'PlatyPi-OS',
    zipFilename: 'PlatyPi-OS-Folder.zip',
    badge: 'Balanced · 32–64 GB',
    recommendedDriveLabel: '32 GB – 64 GB USB / SD / External HD',
    minStorageGb: 32,
    capacityTier: '32gb',
    aiPackId: 'hybrid-14b',
    aiSummary: 'Balanced Dual Local AI (Edge 4B + 14B · ~14 GB)',
    aiSizeGb: 14.0,
    offlineScope: 'Full multi-OS USB/HD boot + Pi 4/5 SD kit + all 20 adapter drivers + Tor + 4B/14B AI',
    bootOsList: ['Android', 'macOS', 'Windows', 'Kali', 'Parrot OS', 'Pi OS'],
    summary:
      'One complete folder for 32–64 GB USB sticks, SD cards, and external drives — boots every OS including Raspberry Pi 4/5 with all 20 external adapter drivers, Tor + DuckDuckGo, and balanced dual local AI.',
    highlights: [
      'One complete folder (PlatyPi-OS/) with UEFI/GRUB, Ventoy & bare-metal Live ISO builder',
      'Every OS launcher (Android, macOS, Windows, Kali, Parrot OS & Pi OS) + Pi 4/5 SD Imager Kit',
      'All 20 external adapter drivers + Wireshark/Npcap + Tor SOCKS5 + Kali/Parrot pentest pack',
      'Balanced dual local LLM profile (Edge 4B + Big Brain 14B · ~14 GB)',
    ],
    excludedSummary: 'Skips raw Android Studio / Gradle source kit and 27B heavyweight model.',
    provisionOptions: {
      targetLabel: 'PLATYPI_OS',
      capacityTier: '32gb',
      aiPackId: 'hybrid-14b',
      includePiSdKit: true,
      includeAndroidKit: false,
      includeOfflineApk: true,
      includeWiresharkDrivers: true,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
      includeVentoyIgnoreConfig: true,
    },
  },
  beast: {
    id: 'beast',
    name: 'PlatyPi Beast',
    folderName: 'PlatyPi-Beast',
    zipFilename: 'PlatyPi-Beast-Folder.zip',
    badge: '100% Offline Drive · 64–128 GB+',
    recommendedDriveLabel: '64 GB – 128 GB+ External SSD / HDD / USB',
    minStorageGb: 64,
    capacityTier: '128gb-plus',
    aiPackId: 'hybrid-27b',
    aiSummary: 'Full-Stack Offline AI (Edge 4B + Big Brain 27B · ~21.5 GB)',
    aiSizeGb: 21.5,
    offlineScope: 'Everything included in one master folder to boot and run 100% offline off USB or external HD',
    bootOsList: ['Android', 'macOS', 'Windows', 'Kali', 'Parrot OS', 'Pi OS', 'Ventoy'],
    summary:
      'The complete 100% offline external hard-drive and large USB powerhouse — packs every OS booter, UEFI/Ventoy/ISO builders, all 20 external adapter drivers, Tor, pentest tools, Pi SD & Android source kits, and 4B + 27B AI.',
    highlights: [
      'One complete master folder (PlatyPi-Beast/) ready to boot off any external HDD/SSD or large USB',
      'Every OS launcher + offline APK + UEFI/GRUB, Ventoy & bare-metal Live ISO builder',
      'All 20 external adapter drivers + Wireshark/Npcap + Tor daemon + Kali/Parrot/Arch pentest pack',
      'Full-stack local AI vault (Edge 4B + Big Brain 27B · ~21.5 GB) + Pi SD & Android Gradle kits',
    ],
    excludedSummary: null,
    provisionOptions: {
      targetLabel: 'PLATYPI_BST',
      capacityTier: '128gb-plus',
      aiPackId: 'hybrid-27b',
      includePiSdKit: true,
      includeAndroidKit: true,
      includeOfflineApk: true,
      includeWiresharkDrivers: true,
      includeWorkspaceSnapshot: true,
      includeCapturesFolder: true,
      includeVentoyIgnoreConfig: true,
    },
  },
};

export function normalizePlatyPiEditionId(raw: unknown): PlatyPiEditionId | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (cleaned === 'lite' || cleaned === 'platypilite') return 'lite';
  if (cleaned === 'os' || cleaned === 'platypios') return 'os';
  if (cleaned === 'beast' || cleaned === 'platypibeast') return 'beast';
  return null;
}

export function recommendEditionForCapacityGb(capacityGb: number): PlatyPiEditionId {
  if (!Number.isFinite(capacityGb) || capacityGb < 28) return 'lite';
  if (capacityGb < 60) return 'os';
  return 'beast';
}

export function getEditionSpec(editionId: PlatyPiEditionId): PlatyPiEditionSpec {
  return PLATYPI_EDITIONS[editionId];
}

/**
 * Decides whether a relative file path from the master release entry set belongs inside
 * the specified PlatyPi edition folder (`lite`, `os`, or `beast`).
 */
export function shouldIncludeMasterEntryInEdition(
  relativePath: string,
  editionId: PlatyPiEditionId
): boolean {
  const p = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!p) return false;
  if (editionId === 'beast') return true;

  if (editionId === 'os') {
    // Balanced middle tier: everything except raw Android Studio/Gradle source kit
    if (p === 'downloads/PlatyPi-Android-APK-Kit.zip') return false;
    return true;
  }

  // PlatyPi Lite: boots on Android, macOS, Windows, Kali & Parrot from a small USB stick
  // with core offline runtime, APK, launchers, Ventoy menu, and smallest LLM puller.
  if (p === 'PlatyPi-PiOS.run') return false;
  if (p.startsWith('downloads/')) return false;
  if (p.startsWith('wireshark/')) return false;
  if (p.startsWith('images/gotchi-3d/')) return false;
  return true;
}

export function buildEditionStartHereText(
  editionId: PlatyPiEditionId,
  versionName: string
): string {
  const spec = PLATYPI_EDITIONS[editionId];
  const aiChoice =
    editionId === 'lite'
      ? 'Option [3] — Edge 4B Only (Gemma 4 E4B · ~5 GB, smallest on-board LLM)'
      : editionId === 'os'
        ? 'Option [2] — Balanced Dual AI (Gemma 4 E4B + Qwen 3.5 14B · ~14 GB)'
        : 'Option [1] — Full Offline Stack (Gemma 4 E4B + Qwen 3.5 27B · ~21.5 GB)';

  return [
    '========================================================================',
    `  ${spec.name.toUpperCase()} (v${versionName}) — READY-TO-BOOT MULTI-OS FOLDER`,
    '========================================================================',
    '',
    `Folder:            ${spec.folderName}/`,
    `Recommended Drive: ${spec.recommendedDriveLabel}`,
    `Boots On:          ${spec.bootOsList.join(', ')}`,
    `On-Board LLM Tier: ${spec.aiSummary}`,
    '',
    'HOW TO BOOT FROM YOUR USB STICK OR EXTERNAL HARD DRIVE:',
    '  - Universal 1-Click Boot: Double-click BOOT-PLATYPI.bat (Windows) or run: bash BOOT-PLATYPI.sh (Linux/macOS/Pi/Termux)',
    '  - Windows 11 / 10:      Double-click PlatyPi.exe (or BOOT-PLATYPI.bat)',
    '  - macOS (Apple/Intel):  Double-click PlatyPi-macOS.command (or bash BOOT-PLATYPI.sh)',
    '  - Kali Linux:           Run: bash PlatyPi-Kali.run',
    '  - Parrot OS:            Run: bash PlatyPi-Parrot.run',
    ...(editionId !== 'lite'
      ? ['  - Raspberry Pi 4 / 5:   Run: bash PlatyPi-PiOS.run (or flash downloads/PlatyPi-Pi4-Pi5-SD-Kit.zip)']
      : []),
    '  - Android Phone/Tablet: Tap PlatyPi.apk to install 100% offline app (or bash PlatyPi-Termux.sh in Termux)',
    '  - Bare-Metal UEFI/USB:  See boot/README-USB-AND-EXTERNAL-HD-BOOT.txt & boot/MAKE-BOOTABLE-USB-OR-HD.sh/.ps1',
    '',
    'ALL-IN-ONE SUBSYSTEMS INSIDE THIS ONE BIG FOLDER:',
    '  - boot/                 USB/External-HD provisioners, GRUB2 UEFI menu, & bare-metal Live ISO builder',
    '  - drivers/              All 20 external adapter drivers (Wi-Fi, BLE, SDR, LoRa, USB GbE, GPS, NFC, Npcap)',
    '  - tor/                  Local Tor SOCKS5 proxy (127.0.0.1:9050) for PlatyPi Tor Browser (.onion + DuckDuckGo)',
    '  - pentest/              Kali / Parrot / Arch / Windows pentest & 6v6 PvP Arena bootstrappers',
    '',
    'PULL YOUR EDITION ON-BOARD LLM ONCE (THEN RUN 100% OFFLINE):',
    `  - Target Profile: ${aiChoice}`,
    '  - Windows:        Double-click Pull-Edition-AI.bat (or Download-AI-Models.bat)',
    '  - Mac/Linux/Pi:   Run: bash Pull-Edition-AI.sh',
    '',
    'INCLUDED IN THIS FOLDER:',
    ...spec.highlights.map((h) => `  * ${h}`),
    ...(spec.excludedSummary ? ['', `TRIMMED TO SAVE SPACE: ${spec.excludedSummary}`] : []),
    '',
    'INTEGRITY CHECK:',
    '  - Windows: Double-click VERIFY-FLASH-DRIVE.bat',
    '  - Mac/Linux: bash verify-flash-drive.sh',
    '',
  ].join('\n');
}

export function buildEditionPullAiBat(editionId: PlatyPiEditionId): string {
  const spec = PLATYPI_EDITIONS[editionId];
  const choiceDigit = editionId === 'lite' ? '3' : editionId === 'os' ? '2' : '1';
  return [
    '@echo off',
    `title ${spec.name} - Pull On-Board Offline AI (${spec.aiSummary})`,
    'echo ====================================================================',
    `echo   ${spec.name} - Local AI Vault Setup`,
    `echo   Profile: ${spec.aiSummary}`,
    'echo ====================================================================',
    'if not exist "%~dp0Download-AI-Models.bat" (',
    '  echo [!] Download-AI-Models.bat not found in this folder.',
    '  pause',
    '  exit /b 1',
    ')',
    `echo Selecting preset option [${choiceDigit}] for ${spec.name}...`,
    `echo ${choiceDigit} | call "%~dp0Download-AI-Models.bat"`,
    'pause',
    '',
  ].join('\r\n');
}

export function buildEditionPullAiSh(editionId: PlatyPiEditionId): string {
  const spec = PLATYPI_EDITIONS[editionId];
  const vaultProfile = editionId === 'lite' ? 'edge-4b' : editionId === 'os' ? 'hybrid-14b' : 'hybrid-27b';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'DIR="$(cd "$(dirname "$0")" && pwd)"',
    'echo "===================================================================="',
    `echo "  ${spec.name} — Pull On-Board Offline AI"`,
    `echo "  Profile: ${spec.aiSummary}"`,
    'echo "===================================================================="',
    'if [ -f "$DIR/platypi_system/platypi-vault.sh" ]; then',
    `  bash "$DIR/platypi_system/platypi-vault.sh" pull --profile "${vaultProfile}" || bash "$DIR/Download-AI-Models.sh"`,
    'elif [ -f "$DIR/Download-AI-Models.sh" ]; then',
    '  bash "$DIR/Download-AI-Models.sh"',
    'else',
    '  echo "[!] No AI model download script found in $DIR"',
    '  exit 1',
    'fi',
    '',
  ].join('\n');
}

export function buildEditionManifestJson(
  editionId: PlatyPiEditionId,
  versionName: string,
  versionCode: number,
  builtAt: string
): string {
  const spec = PLATYPI_EDITIONS[editionId];
  return JSON.stringify(
    {
      editionId: spec.id,
      name: spec.name,
      folderName: spec.folderName,
      versionName,
      versionCode,
      builtAt,
      recommendedDriveLabel: spec.recommendedDriveLabel,
      minStorageGb: spec.minStorageGb,
      aiPackId: spec.aiPackId,
      aiSummary: spec.aiSummary,
      aiSizeGb: spec.aiSizeGb,
      offlineScope: spec.offlineScope,
      bootOsList: spec.bootOsList,
      highlights: spec.highlights,
      excludedSummary: spec.excludedSummary,
    },
    null,
    2
  );
}
