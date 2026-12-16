export type FlashDriveCapacityTier = '16gb' | '32gb' | '64gb' | '128gb-plus';
export type FlashDriveAiPackId = 'none' | 'edge-4b' | 'hybrid-14b' | 'hybrid-27b';

export interface FlashDriveProvisionOptions {
  targetLabel: string;
  capacityTier: FlashDriveCapacityTier;
  aiPackId: FlashDriveAiPackId;
  includePiSdKit: boolean;
  includeAndroidKit: boolean;
  includeOfflineApk: boolean;
  includeWiresharkDrivers: boolean;
  includeWorkspaceSnapshot: boolean;
  includeCapturesFolder: boolean;
  includeVentoyIgnoreConfig: boolean;
}

export interface FlashDriveInventoryGroup {
  id: string;
  folder: string;
  title: string;
  contents: string[];
  estimatedMb: number;
  included: boolean;
}

export interface FlashDrivePlanSummary {
  usableCapacityGb: number;
  baseSoftwareMb: number;
  aiModelReservationGb: number;
  totalEstimatedGb: number;
  fitsSelectedCapacity: boolean;
  recommendedMinTier: FlashDriveCapacityTier;
  capacityWarning: string | null;
  groups: FlashDriveInventoryGroup[];
  readinessChecks: string[];
}

export interface DetectedUsbDrive {
  id: string;
  label: string;
  mountPath: string;
  fsType: string;
  totalBytes: number;
  freeBytes: number;
  isRemovable: boolean;
}

export interface CustomUsbProfile {
  id: string;
  name: string;
  baseEditionId: 'lite' | 'os' | 'beast';
  options: FlashDriveProvisionOptions;
  savedAtIso: string;
}

const CUSTOM_OPTION_KEYS: ReadonlyArray<keyof FlashDriveProvisionOptions> = [
  'targetLabel',
  'capacityTier',
  'aiPackId',
  'includePiSdKit',
  'includeAndroidKit',
  'includeOfflineApk',
  'includeWiresharkDrivers',
  'includeWorkspaceSnapshot',
  'includeCapturesFolder',
  'includeVentoyIgnoreConfig',
];

export function countActiveCustomDifferences(
  options: FlashDriveProvisionOptions,
  baseOptions: FlashDriveProvisionOptions
): number {
  let diffs = 0;
  for (const key of CUSTOM_OPTION_KEYS) {
    if (options[key] !== baseOptions[key]) {
      diffs += 1;
    }
  }
  return diffs;
}

export function isCustomizedFromEdition(
  options: FlashDriveProvisionOptions,
  baseOptions: FlashDriveProvisionOptions
): boolean {
  return countActiveCustomDifferences(options, baseOptions) > 0;
}

export function computeCapacityUsagePercent(plan: FlashDrivePlanSummary): number {
  if (!Number.isFinite(plan.usableCapacityGb) || plan.usableCapacityGb <= 0) {
    return 100;
  }
  const raw = Math.round((plan.totalEstimatedGb / plan.usableCapacityGb) * 100);
  return Math.max(2, Math.min(100, raw));
}

export function formatCustomBundleFilename(targetLabel: string): string {
  const clean = targetLabel
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return `PlatyPi-Custom-${clean || 'USB'}.zip`;
}

export function sanitizeCustomProfileName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 36);
}

export function upsertCustomUsbProfile(
  profiles: CustomUsbProfile[],
  incoming: Omit<CustomUsbProfile, 'id' | 'savedAtIso'> & { id?: string; savedAtIso?: string }
): CustomUsbProfile[] {
  const cleanName = sanitizeCustomProfileName(incoming.name);
  if (!cleanName) return profiles;
  const nowIso = incoming.savedAtIso || new Date().toISOString();
  const normalizedKey = cleanName.toLowerCase();
  const existingIdx = profiles.findIndex((p) => p.name.toLowerCase() === normalizedKey);
  const nextEntry: CustomUsbProfile = {
    id:
      incoming.id ||
      (existingIdx >= 0 ? profiles[existingIdx].id : `usb-profile-${normalizedKey.replace(/[^a-z0-9]+/g, '-')}`),
    name: cleanName,
    baseEditionId: incoming.baseEditionId,
    options: { ...incoming.options },
    savedAtIso: nowIso,
  };
  if (existingIdx >= 0) {
    const copy = [...profiles];
    copy[existingIdx] = nextEntry;
    return copy;
  }
  return [nextEntry, ...profiles].slice(0, 8);
}

export function deleteCustomUsbProfile(
  profiles: CustomUsbProfile[],
  profileId: string
): CustomUsbProfile[] {
  return profiles.filter((p) => p.id !== profileId);
}

export const CAPACITY_TIER_META: Record<
  FlashDriveCapacityTier,
  { label: string; rawGb: number; usableGb: number }
> = {
  '16gb': { label: '16 GB USB Stick', rawGb: 16, usableGb: 14.4 },
  '32gb': { label: '32 GB USB Stick', rawGb: 32, usableGb: 28.8 },
  '64gb': { label: '64 GB USB Stick (Recommended)', rawGb: 64, usableGb: 57.6 },
  '128gb-plus': { label: '128 GB+ USB SSD / Stick', rawGb: 128, usableGb: 115.2 },
};

export const AI_PACK_META: Record<
  FlashDriveAiPackId,
  {
    label: string;
    shortLabel: string;
    sizeGb: number;
    description: string;
    winChoiceDigit: '0' | '1' | '2' | '3';
    modelFilenames: string[];
  }
> = {
  none: {
    label: 'Core Software Only (~220 MB · Skip AI Weights)',
    shortLabel: 'Core Only',
    sizeGb: 0,
    description:
      'Packs every OS launcher, offline APK, Pi SD kit, drivers, and runtime without downloading multi-GB .gguf weights.',
    winChoiceDigit: '0',
    modelFilenames: [],
  },
  'edge-4b': {
    label: 'Edge 4B Only · Gemma 4 E4B (~5.0 GB)',
    shortLabel: 'Edge 4B (~5 GB)',
    sizeGb: 5.0,
    description:
      'Compact offline AI model suitable for 16 GB+ flash drives, Raspberry Pi 5, and everyday laptops.',
    winChoiceDigit: '3',
    modelFilenames: ['gemma-4-E4B-it-Q4_K_M.gguf'],
  },
  'hybrid-14b': {
    label: 'Edge 4B + Big Brain 14B (~14.0 GB)',
    shortLabel: '4B + 14B (~14 GB)',
    sizeGb: 14.0,
    description:
      'Dual local AI setup pairing Gemma 4 E4B with Qwen 3.5 14B for balanced 16 GB RAM workstations.',
    winChoiceDigit: '2',
    modelFilenames: ['gemma-4-E4B-it-Q4_K_M.gguf', 'Qwen3.5-14B-Q4_K_M.gguf'],
  },
  'hybrid-27b': {
    label: 'Full Stack · Edge 4B + Big Brain 27B (~21.5 GB)',
    shortLabel: '4B + 27B (~21.5 GB)',
    sizeGb: 21.5,
    description:
      'Maximum offline capability: Gemma 4 E4B + Qwen 3.5 27B Big Brain for 32 GB+ RAM desktops.',
    winChoiceDigit: '1',
    modelFilenames: ['gemma-4-E4B-it-Q4_K_M.gguf', 'Qwen3.5-27B-Q4_K_M.gguf'],
  },
};

export const DEFAULT_FLASH_DRIVE_OPTIONS: FlashDriveProvisionOptions = {
  targetLabel: 'VENTOY',
  capacityTier: '64gb',
  aiPackId: 'hybrid-27b',
  includePiSdKit: true,
  includeAndroidKit: true,
  includeOfflineApk: true,
  includeWiresharkDrivers: true,
  includeWorkspaceSnapshot: true,
  includeCapturesFolder: true,
  includeVentoyIgnoreConfig: true,
};

export function computeFlashDrivePlan(
  options: FlashDriveProvisionOptions,
  capturesCount = 0
): FlashDrivePlanSummary {
  const usableCapacityGb = CAPACITY_TIER_META[options.capacityTier].usableGb;
  const aiMeta = AI_PACK_META[options.aiPackId];

  const groups: FlashDriveInventoryGroup[] = [
    {
      id: 'os-launchers',
      folder: '/ (Stick Root)',
      title: 'All 6 OS Launchers + Auto-Detect Runners',
      contents: [
        'PlatyPi.exe (Windows 11 / 10)',
        'PlatyPi-macOS.command (Apple Silicon & Intel)',
        'PlatyPi-Kali.run',
        'PlatyPi-Parrot.run',
        'PlatyPi-PiOS.run',
        'PlatyPi-Termux.sh',
        'Launch-PlatyPi.bat & Launch-PlatyPi.sh',
      ],
      estimatedMb: 122,
      included: true,
    },
    {
      id: 'offline-apk',
      folder: '/PlatyPi.apk',
      title: '100% Local Offline Android APK',
      contents: ['PlatyPi.apk (compiled assets & touch UI bundled locally)'],
      estimatedMb: 14,
      included: options.includeOfflineApk,
    },
    {
      id: 'portable-runtime',
      folder: '/platypi_system/',
      title: 'Portable Node Runtime & Built Web UI',
      contents: [
        'portable-server.mjs & dist/',
        'platypi_router.py & litellm_config.yaml',
        'USB-QUICKSTART.txt & release-info.json',
      ],
      estimatedMb: 16,
      included: true,
    },
    {
      id: 'pi-sd-kit',
      folder: '/downloads/ (Raspberry Pi 4/5)',
      title: 'Raspberry Pi 4 & Pi 5 Bootable SD Kit',
      contents: ['PlatyPi-Pi4-Pi5-SD-Kit.zip', 'platypi-rpi-imager.json'],
      estimatedMb: 29,
      included: options.includePiSdKit,
    },
    {
      id: 'android-kit',
      folder: '/downloads/ (Android Studio)',
      title: 'Android Capacitor / Gradle Source Kit',
      contents: ['PlatyPi-Android-APK-Kit.zip', 'PlatyPi-Firmware-Logo.jpg'],
      estimatedMb: 25,
      included: options.includeAndroidKit,
    },
    {
      id: 'wireshark-drivers',
      folder: '/wireshark/ & /images/',
      title: 'Wireshark / Npcap Scripts, 3D Gotchis & Icons',
      contents: [
        'install_wireshark_npcap_win.bat & install_wireshark_pi5.sh',
        'images/gotchi-3d/* & images/icons/*',
      ],
      estimatedMb: 6,
      included: options.includeWiresharkDrivers,
    },
    {
      id: 'ventoy-config',
      folder: '/ventoy/ & .ventoyignore',
      title: 'Clean Ventoy Boot Menu & Checksum Verifiers',
      contents: [
        'ventoy/ventoy.json',
        '.ventoyignore markers in platypi_system/, downloads/, images/, models/',
        'SHA256SUMS.txt, VERIFY-FLASH-DRIVE.bat, verify-flash-drive.sh',
      ],
      estimatedMb: 1,
      included: options.includeVentoyIgnoreConfig,
    },
    {
      id: 'workspace-snapshot',
      folder: '/platypi_usb_snapshot.json & /captures/',
      title: 'Your Live Workspace, XP, Gear & Captures',
      contents: [
        'platypi_usb_snapshot.json (companions, XP, gear, defense checklist)',
        `captures/ (${capturesCount} saved capture artifact${capturesCount === 1 ? '' : 's'})`,
      ],
      estimatedMb: Math.max(1, Math.ceil(capturesCount * 0.1)),
      included: options.includeWorkspaceSnapshot || options.includeCapturesFolder,
    },
  ];

  const baseSoftwareMb = groups.reduce(
    (sum, g) => sum + (g.included ? g.estimatedMb : 0),
    0
  );
  const aiModelReservationGb = aiMeta.sizeGb;
  const totalEstimatedGb =
    Math.round(((baseSoftwareMb / 1024) + aiModelReservationGb) * 100) / 100;

  let recommendedMinTier: FlashDriveCapacityTier = '16gb';
  if (totalEstimatedGb > 27) {
    recommendedMinTier = '64gb';
  } else if (totalEstimatedGb > 13.5) {
    recommendedMinTier = '32gb';
  }

  // Leave >= 0.5 GB exFAT allocation headroom
  const fitsSelectedCapacity = totalEstimatedGb + 0.5 <= usableCapacityGb;
  const capacityWarning = fitsSelectedCapacity
    ? null
    : `Selected payload (~${totalEstimatedGb.toFixed(1)} GB) exceeds usable space on a ${
        CAPACITY_TIER_META[options.capacityTier].rawGb
      } GB stick (~${usableCapacityGb.toFixed(1)} GB formatted). Pick a ${
        CAPACITY_TIER_META[recommendedMinTier].rawGb
      } GB+ stick or step down the AI Model Pack.`;

  const readinessChecks = [
    `exFAT partition labeled ${options.targetLabel || 'VENTOY'} with >= ${(
      totalEstimatedGb + 0.5
    ).toFixed(1)} GB free`,
    'Root launchers (PlatyPi.exe, Launch-PlatyPi.sh/.bat, PlatyPi.apk) extracted alongside platypi_system/',
    'ventoy/ventoy.json & .ventoyignore placed so Ventoy only lists bootable ISOs',
    options.includeWorkspaceSnapshot
      ? 'Live workspace snapshot (platypi_usb_snapshot.json) ready to restore via Load USB Snapshot'
      : 'Fresh starter workspace (no personal snapshot embedded)',
    'SHA256SUMS.txt verified via VERIFY-FLASH-DRIVE.bat / verify-flash-drive.sh',
  ];

  return {
    usableCapacityGb,
    baseSoftwareMb,
    aiModelReservationGb,
    totalEstimatedGb,
    fitsSelectedCapacity,
    recommendedMinTier,
    capacityWarning,
    groups,
    readinessChecks,
  };
}

export function validateUsbMountTarget(rawPath: string): {
  valid: boolean;
  normalizedPath: string;
  error?: string;
} {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedPath: '',
      error: 'Enter or select a mounted USB drive path (e.g. E:\\, /Volumes/Ventoy, or /media/user/Ventoy).',
    };
  }
  if (/[\0\r\n]/.test(trimmed) || trimmed.includes('..')) {
    return {
      valid: false,
      normalizedPath: '',
      error: 'Target USB path contains invalid control or traversal sequences.',
    };
  }

  // Windows drive root or subfolder on non-C drive (e.g. D:\, E:\, E:\Ventoy)
  if (/^[a-zA-Z]:[\\/]?/.test(trimmed)) {
    const driveLetter = trimmed[0].toUpperCase();
    if (driveLetter === 'C') {
      return {
        valid: false,
        normalizedPath: '',
        error: 'Safety lock: refusing to write directly to Windows system drive C:\\. Pick your USB drive letter (e.g. D:\\ or E:\\).',
      };
    }
    const normalizedWin =
      trimmed.length === 2 ? `${driveLetter}:\\` : trimmed.replace(/\//g, '\\');
    return { valid: true, normalizedPath: normalizedWin };
  }

  // POSIX mounted removable media paths (plus /tmp for safe testing)
  const allowedPosixPrefixes = ['/Volumes/', '/media/', '/run/media/', '/mnt/', '/tmp/'];
  const normalizedPosix = trimmed.replace(/\/+$/, '') || '/';
  const matchesSafePrefix = allowedPosixPrefixes.some(
    (prefix) => normalizedPosix.startsWith(prefix) && normalizedPosix.length > prefix.length
  );
  if (!matchesSafePrefix) {
    return {
      valid: false,
      normalizedPath: '',
      error:
        'Safety lock: POSIX target must be inside /Volumes/, /media/, /run/media/, or /mnt/ (never system root / or app source directories).',
    };
  }

  return { valid: true, normalizedPath: normalizedPosix };
}

export function buildWindowsFlashDrivePs1(
  options: FlashDriveProvisionOptions,
  serverOrigin = 'http://localhost:3000',
  editionId?: 'lite' | 'os' | 'beast'
): string {
  const plan = computeFlashDrivePlan(options, 0);
  const minRequiredMb = Math.ceil((plan.totalEstimatedGb + 0.5) * 1024);
  const aiMeta = AI_PACK_META[options.aiPackId];
  const cleanOrigin = serverOrigin.replace(/\/+$/, '');
  const zipFilename =
    editionId === 'lite'
      ? 'PlatyPi-Lite-Folder.zip'
      : editionId === 'os'
        ? 'PlatyPi-OS-Folder.zip'
        : editionId === 'beast'
          ? 'PlatyPi-Beast-Folder.zip'
          : 'PlatyPi-Ventoy-Master-Pkg.zip';
  const defaultSourceUrl = editionId
    ? `${cleanOrigin}/api/edition-bundle/${editionId}`
    : `${cleanOrigin}/api/ventoy-master-pkg`;

  return `# PlatyPi Ready-to-Go Flash Drive Builder (Windows PowerShell 5.1 / 7)
# Run directly on Windows: Right-click -> Run with PowerShell (or: powershell -ExecutionPolicy Bypass -File .\\Build-PlatyPi-FlashDrive.ps1)
param(
  [string]$DriveLetter = "",
  [string]$SourceUrl = "${defaultSourceUrl}"
)

$ErrorActionPreference = "Stop"
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  PlatyPi Ready-to-Go Flash Drive Builder (Windows)" -ForegroundColor Cyan
Write-Host "  Payload Tier: ${aiMeta.label}" -ForegroundColor Gray
Write-Host "=================================================================" -ForegroundColor Cyan

# 1. Discover removable USB drives safely (never targets C:)
$usbVolumes = Get-Volume | Where-Object {
  $_.DriveLetter -and $_.DriveLetter -ne 'C' -and ($_.DriveType -eq 'Removable' -or $_.FileSystemLabel -match 'VENTOY|PLATYPI')
} | Sort-Object DriveLetter

if (-not $DriveLetter) {
  if (-not $usbVolumes) {
    Write-Host "[!] No removable USB flash drive detected automatically." -ForegroundColor Yellow
    Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveLetter -ne 'C' } | Format-Table DriveLetter, FileSystemLabel, FileSystem, @{N='FreeGB';E={[math]::Round($_.SizeRemaining/1GB,2)}}
    $DriveLetter = (Read-Host "Enter your USB drive letter (example: E)").Trim().TrimEnd(':').ToUpper()
  } else {
    Write-Host "Detected USB drive(s):" -ForegroundColor Green
    $usbVolumes | Format-Table DriveLetter, FileSystemLabel, FileSystem, @{N='FreeGB';E={[math]::Round($_.SizeRemaining/1GB,2)}}
    $defaultLetter = ($usbVolumes | Select-Object -First 1).DriveLetter
    $entered = Read-Host "Target USB Drive Letter [$defaultLetter]"
    $DriveLetter = if ([string]::IsNullOrWhiteSpace($entered)) { "$defaultLetter" } else { $entered.Trim().TrimEnd(':').ToUpper() }
  }
}

if ($DriveLetter -eq 'C' -or $DriveLetter.Length -ne 1) {
  throw "Safety abort: invalid or system drive letter '$DriveLetter'."
}

$targetRoot = "$($DriveLetter):\\"
if (-not (Test-Path $targetRoot)) {
  throw "Drive $targetRoot is not mounted."
}

$vol = Get-Volume -DriveLetter $DriveLetter
$freeMb = [math]::Floor($vol.SizeRemaining / 1MB)
Write-Host "Target: $targetRoot (FS=$($vol.FileSystem), Free=$freeMb MB, Required>=${minRequiredMb} MB)" -ForegroundColor Cyan
if ($freeMb -lt ${minRequiredMb}) {
  Write-Warning "Free space ($freeMb MB) is below recommended ${minRequiredMb} MB for ${aiMeta.shortLabel}."
}
if ($vol.FileSystem -eq 'FAT32' -and ${aiMeta.sizeGb} -ge 4) {
  Write-Warning "FAT32 has a 4 GB max file size limit. Format your Ventoy/USB data partition as exFAT before loading >4 GB .gguf AI models."
}

# 2. Locate local ${zipFilename} next to this script OR download verified archive
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$localPkg = Join-Path $scriptDir "${zipFilename}"
$zipToExtract = $localPkg

if (-not (Test-Path $localPkg)) {
  $zipToExtract = Join-Path $env:TEMP "${zipFilename}"
  Write-Host "[1/4] Downloading verified ${zipFilename} from $SourceUrl..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $SourceUrl -OutFile $zipToExtract -UseBasicParsing
} else {
  Write-Host "[1/4] Found local archive: $localPkg" -ForegroundColor Green
}

# Validate PKZIP signature before extraction
$fs = [System.IO.File]::OpenRead($zipToExtract)
$sig = New-Object byte[] 4
[void]$fs.Read($sig, 0, 4)
$fs.Close()
if ($sig[0] -ne 0x50 -or $sig[1] -ne 0x4B) {
  throw "Downloaded file does not begin with PKZIP magic bytes (PK). Check your connection or re-download PlatyPi-Ventoy-Master-Pkg.zip."
}

Write-Host "[2/4] Extracting full PlatyPi multi-OS runtime onto $targetRoot..." -ForegroundColor Cyan
Expand-Archive -Path $zipToExtract -DestinationPath $targetRoot -Force

# 3. Copy live workspace snapshot if placed beside this script
$snapshotFile = Join-Path $scriptDir "platypi_usb_snapshot.json"
if (Test-Path $snapshotFile) {
  Copy-Item -Path $snapshotFile -Destination (Join-Path $targetRoot "platypi_usb_snapshot.json") -Force
  Write-Host "Included live workspace snapshot platypi_usb_snapshot.json on USB." -ForegroundColor Green
}

# 4. Verify SHA-256 checksums on the flash drive
Write-Host "[3/4] Verifying SHA-256 file integrity on flash drive..." -ForegroundColor Cyan
$sumsFile = Join-Path $targetRoot "SHA256SUMS.txt"
$verifiedCount = 0
if (Test-Path $sumsFile) {
  Get-Content $sumsFile | ForEach-Object {
    if ($_ -match '^([a-fA-F0-9]{64})\\s+(.+)$') {
      $expected = $matches[1].ToLower()
      $relPath = $matches[2].Trim()
      $fullPath = Join-Path $targetRoot ($relPath -replace '/', '\\')
      if (Test-Path $fullPath) {
        $actual = (Get-FileHash -Path $fullPath -Algorithm SHA256).Hash.ToLower()
        if ($actual -ne $expected) {
          throw "Checksum mismatch for $relPath on flash drive!"
        }
        $verifiedCount++
      }
    }
  }
}
Write-Host "Verified $verifiedCount SHA-256 checksum(s) cleanly." -ForegroundColor Green

# 5. AI Model tier reminder / optional auto-download
${
  aiMeta.winChoiceDigit !== '0'
    ? `$aiScript = Join-Path $targetRoot "Download-AI-Models.bat"
if (Test-Path $aiScript) {
  Write-Host "[4/4] Selected AI Tier (${aiMeta.shortLabel}) ready. Launching Download-AI-Models.bat (choose [${aiMeta.winChoiceDigit}])..." -ForegroundColor Cyan
  Write-Host "      Command: $aiScript" -ForegroundColor Gray
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c \`"$aiScript\`"" -WorkingDirectory $targetRoot -Wait
}`
    : `Write-Host "[4/4] Core software tier selected (skipping large AI weights). Run Download-AI-Models.bat anytime later." -ForegroundColor Gray`
}

Write-Host ""
Write-Host "FLASH DRIVE READY TO GO at $targetRoot !" -ForegroundColor Green
Write-Host "  - Windows: Double-click $($targetRoot)PlatyPi.exe"
Write-Host "  - Mac / Linux / Termux: Run Launch-PlatyPi.sh"
Write-Host "  - Android: Install $($targetRoot)PlatyPi.apk"
`;
}

export function buildUnixFlashDriveSh(
  options: FlashDriveProvisionOptions,
  serverOrigin = 'http://localhost:3000',
  editionId?: 'lite' | 'os' | 'beast'
): string {
  const aiMeta = AI_PACK_META[options.aiPackId];
  const cleanOrigin = serverOrigin.replace(/\/+$/, '');
  const plan = computeFlashDrivePlan(options, 0);
  const minRequiredMb = Math.ceil((plan.totalEstimatedGb + 0.5) * 1024);
  const zipFilename =
    editionId === 'lite'
      ? 'PlatyPi-Lite-Folder.zip'
      : editionId === 'os'
        ? 'PlatyPi-OS-Folder.zip'
        : editionId === 'beast'
          ? 'PlatyPi-Beast-Folder.zip'
          : 'PlatyPi-Ventoy-Master-Pkg.zip';
  const defaultSourceUrl = editionId
    ? `${cleanOrigin}/api/edition-bundle/${editionId}`
    : `${cleanOrigin}/api/ventoy-master-pkg`;

  return `#!/usr/bin/env bash
set -euo pipefail

# PlatyPi Ready-to-Go Flash Drive Builder (macOS / Kali / Parrot / Raspberry Pi OS)
TARGET_MOUNT="\${1:-}"
SOURCE_URL="\${2:-${defaultSourceUrl}}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "================================================================="
echo "  PlatyPi Ready-to-Go Flash Drive Builder (macOS / Linux / Pi)"
echo "  Payload Tier: ${aiMeta.label}"
echo "================================================================="

if [ -z "$TARGET_MOUNT" ]; then
  echo "Detected mounted external volumes:"
  CANDIDATES=()
  for base in /Volumes /media/"\${USER:-root}" /run/media/"\${USER:-root}" /mnt; do
    if [ -d "$base" ]; then
      while IFS= read -r dir; do
        case "$dir" in
          "/Volumes/Macintosh HD"|"/Volumes/Macintosh HD - Data") continue ;;
        esac
        CANDIDATES+=("$dir")
        echo "  - $dir"
      done < <(find "$base" -maxdepth 1 -mindepth 1 -type d 2>/dev/null || true)
    fi
  done
  read -r -p "Enter target USB mount path (e.g. /Volumes/Ventoy or /media/$USER/Ventoy): " TARGET_MOUNT
fi

if [ -z "$TARGET_MOUNT" ] || [ ! -d "$TARGET_MOUNT" ] || [ "$TARGET_MOUNT" = "/" ]; then
  echo "[!] Target mount path '$TARGET_MOUNT' does not exist or is invalid."
  exit 1
fi

FREE_KB="$(df -Pk "$TARGET_MOUNT" | awk 'NR==2 {print $4}')"
FREE_MB=$((FREE_KB / 1024))
echo "Target mount: $TARGET_MOUNT (Free: \${FREE_MB} MB, Recommended >= ${minRequiredMb} MB)"

LOCAL_ZIP="$SCRIPT_DIR/${zipFilename}"
WORK_ZIP="$LOCAL_ZIP"
if [ ! -f "$LOCAL_ZIP" ]; then
  WORK_ZIP="/tmp/${zipFilename}"
  echo "[1/4] Downloading verified ${zipFilename}..."
  curl -fL "$SOURCE_URL" -o "$WORK_ZIP"
else
  echo "[1/4] Found local archive: $LOCAL_ZIP"
fi

MAGIC="$(head -c 2 "$WORK_ZIP" 2>/dev/null || true)"
if [ "$MAGIC" != "PK" ]; then
  echo "[!] Error: downloaded file is not a valid PKZIP archive."
  exit 1
fi

echo "[2/4] Extracting PlatyPi multi-OS package onto $TARGET_MOUNT..."
unzip -oq "$WORK_ZIP" -d "$TARGET_MOUNT"

if [ -f "$SCRIPT_DIR/platypi_usb_snapshot.json" ]; then
  cp -f "$SCRIPT_DIR/platypi_usb_snapshot.json" "$TARGET_MOUNT/platypi_usb_snapshot.json"
  echo "Included live workspace snapshot platypi_usb_snapshot.json."
fi

chmod +x "$TARGET_MOUNT"/*.sh "$TARGET_MOUNT"/*.run "$TARGET_MOUNT"/*.command 2>/dev/null || true

echo "[3/4] Verifying SHA-256 checksums on $TARGET_MOUNT..."
(
  cd "$TARGET_MOUNT"
  if [ -f SHA256SUMS.txt ]; then
    if command -v sha256sum >/dev/null 2>&1; then
      sha256sum -c SHA256SUMS.txt --ignore-missing
    elif command -v shasum >/dev/null 2>&1; then
      shasum -a 256 -c SHA256SUMS.txt
    fi
  fi
)

${
  options.aiPackId !== 'none'
    ? `echo "[4/4] Pulling selected AI Model Tier (${aiMeta.shortLabel}) via Download-AI-Models.sh..."
bash "$TARGET_MOUNT/Download-AI-Models.sh" || echo "[!] Model pull skipped or interrupted; re-run bash '$TARGET_MOUNT/Download-AI-Models.sh' anytime (supports resume)."`
    : `echo "[4/4] Core software tier complete (AI weights skipped)."`
}

echo ""
echo "PLATYPI FLASH DRIVE READY TO GO at $TARGET_MOUNT"
echo "  - Run on Mac/Kali/Parrot/Pi: bash \"$TARGET_MOUNT/Launch-PlatyPi.sh\""
echo "  - Run on Windows: Open PlatyPi.exe"
echo "  - Install Android APK: $TARGET_MOUNT/PlatyPi.apk"
`;
}
