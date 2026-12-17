/**
 * PlatyPi OS 1.1 — Unified Model Vault Manager, Curated Offline Profiles & Storage Planner
 *
 * Consolidates model sizing, storage planning, curated installation profiles
 * (Minimal, Field, Developer, Full Offline), and cross-platform resume/verify/import
 * vault management into one pure, testable module.
 */

export type InstallModeId = 'portable-usb' | 'raspberry-pi' | 'permanent-host';
export type CuratedProfileId = 'minimal' | 'field' | 'developer' | 'full-offline';

export interface VaultModelSpec {
  id: string;
  name: string;
  filename: string;
  role: string;
  sizeGb: number;
  minRamGb: number;
  tier: 'edge' | 'workstation' | 'voice' | 'reasoning';
  downloadUrl: string;
  sha256PrefixHint: string;
  profiles: CuratedProfileId[];
  supportedTargets: Array<'pi4' | 'pi5' | 'win-cpu' | 'win-gpu' | 'macos' | 'linux'>;
  latencyTier: 'fast' | 'balanced' | 'deep';
}

export interface OptionalPackSpec {
  id: string;
  label: string;
  description: string;
  sizeGb: number;
  defaultProfiles: CuratedProfileId[];
}

export interface CuratedProfileSpec {
  id: CuratedProfileId;
  name: string;
  audience: string;
  summary: string;
  recommendedDriveGb: number;
  minRamGb: number;
  modelIds: string[];
  packIds: string[];
}

export const OS_BASE_FOOTPRINT_GB: Record<InstallModeId, number> = {
  'portable-usb': 0.35,
  'raspberry-pi': 0.55,
  'permanent-host': 0.45,
};

export const VAULT_MODEL_CATALOG: VaultModelSpec[] = [
  {
    id: 'llama32-3b',
    name: 'Llama 3.2 3B Instruct (Q4_K_M)',
    filename: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    role: 'Ultra-fast triage, log summaries & low-RAM Raspberry Pi 4/5 fallback',
    sizeGb: 2.02,
    minRamGb: 4,
    tier: 'edge',
    downloadUrl:
      'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['field', 'full-offline'],
    supportedTargets: ['pi4', 'pi5', 'win-cpu', 'win-gpu', 'macos', 'linux'],
    latencyTier: 'fast',
  },
  {
    id: 'gemma4-e4b',
    name: 'Gemma 4 E4B (Edge 4B Q4_K_M)',
    filename: 'gemma-4-E4B-it-Q4_K_M.gguf',
    role: 'Primary offline Pi 5 & laptop companion brain for RF/OSINT triage',
    sizeGb: 2.85,
    minRamGb: 6,
    tier: 'edge',
    downloadUrl:
      'https://huggingface.co/bartowski/google_gemma-4-E4B-it-GGUF/resolve/main/google_gemma-4-E4B-it-Q4_K_M.gguf',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['field', 'developer', 'full-offline'],
    supportedTargets: ['pi5', 'win-cpu', 'win-gpu', 'macos', 'linux'],
    latencyTier: 'fast',
  },
  {
    id: 'whisper-base-en',
    name: 'Whisper.cpp Base.en (Audio STT)',
    filename: 'ggml-base.en.bin',
    role: '100% offline speech-to-text for Audio & BLE lab voice memos',
    sizeGb: 0.15,
    minRamGb: 2,
    tier: 'voice',
    downloadUrl: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['field', 'developer', 'full-offline'],
    supportedTargets: ['pi4', 'pi5', 'win-cpu', 'win-gpu', 'macos', 'linux'],
    latencyTier: 'fast',
  },
  {
    id: 'qwen25-coder-7b',
    name: 'Qwen 2.5 Coder 7B (Q4_K_M)',
    filename: 'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
    role: 'Cross-shell script conversion, pcap filter authoring & code audits',
    sizeGb: 4.68,
    minRamGb: 8,
    tier: 'workstation',
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['developer', 'full-offline'],
    supportedTargets: ['win-cpu', 'win-gpu', 'macos', 'linux'],
    latencyTier: 'balanced',
  },
  {
    id: 'qwen25-14b',
    name: 'Qwen 2.5 14B Instruct (Big Brain Q4_K_M)',
    filename: 'qwen2.5-14b-instruct-q4_k_m.gguf',
    role: 'Heavy workstation Big Brain for deep packet forensics & repair plans',
    sizeGb: 8.99,
    minRamGb: 16,
    tier: 'workstation',
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen2.5-14B-Instruct-GGUF/resolve/main/qwen2.5-14b-instruct-q4_k_m.gguf',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['full-offline'],
    supportedTargets: ['win-gpu', 'macos', 'linux'],
    latencyTier: 'deep',
  },
  {
    id: 'deepseek-r1-8b',
    name: 'DeepSeek-R1 Distill Llama 8B (Q4_K_M)',
    filename: 'DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf',
    role: 'Step-by-step defensive reasoning and log root-cause analysis',
    sizeGb: 4.92,
    minRamGb: 10,
    tier: 'reasoning',
    downloadUrl:
      'https://huggingface.co/bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF/resolve/main/DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf',
    sha256PrefixHint: 'verify-on-import',
    profiles: ['full-offline'],
    supportedTargets: ['win-gpu', 'macos', 'linux'],
    latencyTier: 'deep',
  },
];

export const OPTIONAL_OFFLINE_PACKS: OptionalPackSpec[] = [
  {
    id: 'oui-offline-db',
    label: 'IEEE MAC / OUI & Wireshark Filter Pack',
    description: 'Offline vendor fingerprint tables and curated defensive tshark filter recipes.',
    sizeGb: 0.08,
    defaultProfiles: ['minimal', 'field', 'developer', 'full-offline'],
  },
  {
    id: 'pi-touch-kiosk-pack',
    label: 'Pi Touch 2 (5" & 7") Kiosk & Boot Pack',
    description: 'DSI display calibration profiles, Chromium kiosk launcher, and systemd units.',
    sizeGb: 0.12,
    defaultProfiles: ['field', 'full-offline'],
  },
  {
    id: 'portable-binaries-pack',
    label: 'Portable Node v22 + llama.cpp Runtime Cache',
    description: 'Self-contained runtimes so the flash drive boots on air-gapped hosts with zero downloads.',
    sizeGb: 0.65,
    defaultProfiles: ['developer', 'full-offline'],
  },
  {
    id: 'pcap-training-pack',
    label: 'Defensive PCAP & Hardening Playbook Pack',
    description: 'Offline reference docs, hardening checklists, and verification test fixtures.',
    sizeGb: 0.25,
    defaultProfiles: ['full-offline'],
  },
];

export const CURATED_OFFLINE_PROFILES: CuratedProfileSpec[] = [
  {
    id: 'minimal',
    name: 'Minimal',
    audience: '8 GB+ USB or Pi 4 — Zero Large Models',
    summary: 'Installs PlatyPi OS, offline UI, capture labs, OUI database, and deterministic converters with minimal storage.',
    recommendedDriveGb: 8,
    minRamGb: 2,
    modelIds: [],
    packIds: ['oui-offline-db'],
  },
  {
    id: 'field',
    name: 'Field',
    audience: '16–32 GB USB or Raspberry Pi 5 (8 GB)',
    summary: 'Balanced offline field kit: Gemma 4 E4B + Llama 3.2 3B + Whisper voice STT + Pi Touch 2 kiosk support.',
    recommendedDriveGb: 16,
    minRamGb: 6,
    modelIds: ['gemma4-e4b', 'llama32-3b', 'whisper-base-en'],
    packIds: ['oui-offline-db', 'pi-touch-kiosk-pack'],
  },
  {
    id: 'developer',
    name: 'Developer',
    audience: '32 GB+ USB or Workstation (8–16 GB RAM)',
    summary: 'Coding & defensive script workstation with Gemma 4 E4B, Qwen 2.5 Coder 7B, Whisper STT, and portable runtimes.',
    recommendedDriveGb: 32,
    minRamGb: 8,
    modelIds: ['gemma4-e4b', 'qwen25-coder-7b', 'whisper-base-en'],
    packIds: ['oui-offline-db', 'portable-binaries-pack'],
  },
  {
    id: 'full-offline',
    name: 'Full Offline',
    audience: '64–128 GB Pi 5 NVMe / SSD + GPU Workstation',
    summary: 'Every edge, coder, voice, and Big Brain GGUF weight plus all offline packs for completely air-gapped deployments.',
    recommendedDriveGb: 64,
    minRamGb: 16,
    modelIds: [
      'llama32-3b',
      'gemma4-e4b',
      'whisper-base-en',
      'qwen25-coder-7b',
      'qwen25-14b',
      'deepseek-r1-8b',
    ],
    packIds: ['oui-offline-db', 'pi-touch-kiosk-pack', 'portable-binaries-pack', 'pcap-training-pack'],
  },
];

export interface StoragePlanEstimate {
  installMode: InstallModeId;
  osBaseGb: number;
  modelsGb: number;
  optionalPacksGb: number;
  safetyHeadroomGb: number;
  totalRequiredGb: number;
  driveCapacityGb: number;
  projectedFreeGb: number;
  utilizationPercent: number;
  fitsOnDrive: boolean;
  lowStorageWarning: boolean;
  recommendation: string;
}

export function calculateStoragePlan(params: {
  installMode: InstallModeId;
  selectedModelIds: string[];
  selectedPackIds: string[];
  driveCapacityGb: number;
}): StoragePlanEstimate {
  const driveCapacityGb = Math.max(1, Number(params.driveCapacityGb) || 16);
  const osBaseGb = OS_BASE_FOOTPRINT_GB[params.installMode] ?? 0.35;

  const modelSet = new Set(params.selectedModelIds);
  const packSet = new Set(params.selectedPackIds);

  const modelsGb = Number(
    VAULT_MODEL_CATALOG.filter((m) => modelSet.has(m.id))
      .reduce((sum, m) => sum + m.sizeGb, 0)
      .toFixed(2)
  );
  const optionalPacksGb = Number(
    OPTIONAL_OFFLINE_PACKS.filter((p) => packSet.has(p.id))
      .reduce((sum, p) => sum + p.sizeGb, 0)
      .toFixed(2)
  );

  // Reserve 1.0 GB headroom for atomic update staging, logs, and captures
  const safetyHeadroomGb = 1.0;
  const totalRequiredGb = Number((osBaseGb + modelsGb + optionalPacksGb + safetyHeadroomGb).toFixed(2));
  const projectedFreeGb = Number((driveCapacityGb - totalRequiredGb).toFixed(2));
  const utilizationPercent = Math.min(100, Math.round((totalRequiredGb / driveCapacityGb) * 100));
  const fitsOnDrive = projectedFreeGb >= 0;
  const lowStorageWarning = !fitsOnDrive || projectedFreeGb < 2.0;

  let recommendation = `Ready: ${projectedFreeGb.toFixed(1)} GB remains free for PCAP captures and atomic update staging.`;
  if (!fitsOnDrive) {
    recommendation = `Exceeds drive capacity by ${Math.abs(projectedFreeGb).toFixed(1)} GB. Switch to a smaller profile or uncheck heavy models before installing.`;
  } else if (projectedFreeGb < 2.0) {
    recommendation = `Low storage headroom (${projectedFreeGb.toFixed(1)} GB left). Keep at least 2.0 GB free for atomic updates and capture logs.`;
  }

  return {
    installMode: params.installMode,
    osBaseGb,
    modelsGb,
    optionalPacksGb,
    safetyHeadroomGb,
    totalRequiredGb,
    driveCapacityGb,
    projectedFreeGb,
    utilizationPercent,
    fitsOnDrive,
    lowStorageWarning,
    recommendation,
  };
}

/**
 * Generates ONE cross-platform Model Vault Manager helper script (POSIX sh / macOS / Linux / Pi / Git Bash)
 * supporting resume (-C -), SHA-256 checksum logging, import from another drive, and cleanup.
 */
export function buildUnifiedModelVaultManagerScript(selectedModelIds: string[]): string {
  const chosen = VAULT_MODEL_CATALOG.filter((m) => selectedModelIds.includes(m.id));
  const targets = chosen.length > 0 ? chosen : VAULT_MODEL_CATALOG.filter((m) => m.id === 'gemma4-e4b');

  const lines = [
    '#!/usr/bin/env bash',
    '# PlatyPi OS 1.1 — Unified Cross-Platform Model Vault Manager',
    '# Supports: resume downloads (curl -C -), SHA-256 verification, drive-to-drive import, and cleanup.',
    'set -euo pipefail',
    '',
    'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'VAULT_DIR="${PLATYPI_MODELS_DIR:-$SCRIPT_DIR/models}"',
    'CHECKSUM_FILE="$VAULT_DIR/SHA256SUMS.txt"',
    'mkdir -p "$VAULT_DIR"',
    '',
    'hash_file() {',
    '  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk \'{print $1}\'',
    '  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk \'{print $1}\'',
    '  else echo "no-sha256-tool"; fi',
    '}',
    '',
    'CMD="${1:-sync}"',
    'case "$CMD" in',
    '  sync)',
    '    echo "[PlatyPi Vault] Syncing selected models into $VAULT_DIR (resume enabled)..."',
    ...targets.flatMap((m) => [
      `    echo "-> ${m.name} (${m.sizeGb} GB)"`,
      `    curl -L --fail --retry 3 -C - -o "$VAULT_DIR/${m.filename}.part" "${m.downloadUrl}"`,
      `    mv -f "$VAULT_DIR/${m.filename}.part" "$VAULT_DIR/${m.filename}"`,
      `    HASH="$(hash_file "$VAULT_DIR/${m.filename}")"`,
      `    echo "$HASH  ${m.filename}" >> "$CHECKSUM_FILE"`,
    ]),
    '    echo "[PlatyPi Vault] Sync complete. Run ./platypi-vault.sh verify anytime."',
    '    ;;',
    '  verify)',
    '    echo "[PlatyPi Vault] Verifying model files in $VAULT_DIR..."',
    '    if [ -f "$CHECKSUM_FILE" ] && command -v sha256sum >/dev/null 2>&1; then',
    '      (cd "$VAULT_DIR" && sha256sum -c SHA256SUMS.txt)',
    '    else',
    '      ls -lh "$VAULT_DIR"/*.gguf "$VAULT_DIR"/*.bin 2>/dev/null || echo "No model files installed yet."',
    '    fi',
    '    ;;',
    '  import)',
    '    SRC="${2:-}"',
    '    [ -n "$SRC" ] && [ -f "$SRC" ] || { echo "Usage: $0 import /path/to/model.gguf"; exit 1; }',
    '    BASE="$(basename "$SRC")"',
    '    cp -f "$SRC" "$VAULT_DIR/$BASE.part" && mv -f "$VAULT_DIR/$BASE.part" "$VAULT_DIR/$BASE"',
    '    HASH="$(hash_file "$VAULT_DIR/$BASE")"',
    '    echo "$HASH  $BASE" >> "$CHECKSUM_FILE"',
    '    echo "[PlatyPi Vault] Imported $BASE (sha256=$HASH)"',
    '    ;;',
    '  clean-partial)',
    '    rm -f "$VAULT_DIR"/*.part',
    '    echo "[PlatyPi Vault] Removed partial .part download files."',
    '    ;;',
    '  *)',
    '    echo "Usage: $0 {sync|verify|import <file>|clean-partial}"',
    '    exit 1',
    '    ;;',
    'esac',
    '',
  ];
  return lines.join('\n');
}
