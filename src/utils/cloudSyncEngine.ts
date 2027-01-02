/**
 * Cross-Device Online Cloud Sync Engine for PlatyPi
 *
 * Pure TypeScript helpers shared between browser/APK/Windows clients and
 * server.ts for validating Operator Sync Codes, summarizing workspace state,
 * computing deterministic FNV-1a snapshot digests, and managing persistent
 * sync profile settings without external auth dependencies.
 */

import type { WorkspaceBackupState } from './workbenchLogic.ts';

export const PLATYPI_CLOUD_SYNC_STORAGE_KEY = 'platypi_cloud_sync_profile_v1';
export const MAX_CLOUD_SYNC_PAYLOAD_BYTES = 512 * 1024; // 512 KiB strict server safety cap

export interface CloudSyncProfile {
  syncCode: string;
  deviceLabel: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  lastSnapshotDigest: string | null;
}

export interface CloudSnapshotSummary {
  totalCompanionXp: number;
  companionCount: number;
  captureCount: number;
  checklistDoneCount: number;
  checklistTotalCount: number;
  ctfPoints: number;
  bondMemoryCount: number;
  exportedAt: string;
}

export interface CloudOnlineStatusSnapshot {
  ok: boolean;
  geminiConfigured: boolean;
  osintReady: boolean;
  liveFeedsReady: boolean;
  cloudSyncReady: boolean;
  activeMultiplayerRooms: number;
  checkedAt: string;
}

export const DEFAULT_CLOUD_SYNC_PROFILE: CloudSyncProfile = {
  syncCode: '',
  deviceLabel: 'Web Operator',
  autoSync: false,
  lastSyncedAt: null,
  lastSnapshotDigest: null,
};

/**
 * Normalizes user-entered or generated Operator Sync Codes to uppercase
 * alphanumeric + hyphen groups (`PLATYPI-XXXX-XXXX-XXXX-XXXX`).
 */
export function normalizeCloudSyncCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Validates that a sync code has sufficient entropy (>= 16 non-hyphen characters)
 * and zero unsafe/path characters.
 */
export function validateCloudSyncCode(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, normalized: '', error: 'Enter or generate an Operator Sync Code.' };
  }
  const normalized = normalizeCloudSyncCode(raw);
  const compact = normalized.replace(/-/g, '');
  if (compact.length < 16) {
    return {
      valid: false,
      normalized,
      error: 'Sync Code must have at least 16 letters/digits (generate one or paste your full code).',
    };
  }
  if (/^(.)\1+$/.test(compact)) {
    return {
      valid: false,
      normalized,
      error: 'Sync Code cannot consist of a single repeated character.',
    };
  }
  return { valid: true, normalized };
}

/**
 * Masks an Operator Sync Code for screen-sharing or UI badges while keeping
 * the prefix and last 4 characters readable.
 */
export function maskCloudSyncCode(syncCode: string): string {
  const norm = normalizeCloudSyncCode(syncCode);
  if (!norm) return 'Not set';
  const tail = norm.slice(-4);
  const head = norm.startsWith('PLATYPI-') ? 'PLATYPI-' : '';
  return `${head}••••-••••-${tail}`;
}

/**
 * Sanitizes a user-chosen device label (e.g. "Windows Rig", "Pixel 9 APK", "Pi 5 Desk").
 */
export function sanitizeSyncDeviceLabel(raw: unknown, fallback = 'PlatyPi Device'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
  return cleaned || fallback;
}

/**
 * Infers a friendly default device name on the client browser/APK.
 */
export function detectDefaultSyncDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'PlatyPi Node';
  const ua = String(navigator.userAgent || '').toLowerCase();
  if (typeof window !== 'undefined' && String(window.location?.protocol || '') === 'file:') {
    return 'Android Offline APK';
  }
  if (ua.includes('android')) return 'Android Phone';
  if (ua.includes('windows')) return 'Windows PC';
  if (ua.includes('aarch64') || ua.includes('linux arm')) return 'Raspberry Pi 5';
  if (ua.includes('macintosh') || ua.includes('mac os')) return 'macOS Workstation';
  if (ua.includes('linux')) return 'Linux Workstation';
  return 'Web Browser';
}

/**
 * Fast deterministic non-cryptographic FNV-1a digest for skipping duplicate auto-sync uploads.
 */
export function computeSnapshotDigest(snapshotJson: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < snapshotJson.length; i++) {
    hash ^= snapshotJson.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${snapshotJson.length}:${hash.toString(16).padStart(8, '0')}`;
}

/**
 * Extracts readable progress metrics from a validated WorkspaceBackupState.
 */
export function summarizeCloudSnapshot(snapshot: WorkspaceBackupState): CloudSnapshotSummary {
  const xpMap = snapshot.companionXp ?? {};
  const xpValues = Object.values(xpMap).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const totalCompanionXp = xpValues.reduce((sum, n) => sum + Math.max(0, Math.round(n)), 0);
  const captureCount = Array.isArray(snapshot.captures) ? snapshot.captures.length : 0;
  const checklist = Array.isArray(snapshot.checklist) ? snapshot.checklist : [];
  const checklistDoneCount = checklist.filter((item) => Boolean(item && item.completed)).length;
  const ctfPoints =
    snapshot.monthlyCtfState && typeof snapshot.monthlyCtfState.evolutionPoints === 'number'
      ? Math.max(0, Math.round(snapshot.monthlyCtfState.evolutionPoints))
      : 0;
  const bondMemoryCount = snapshot.cyberBondState?.bondMemories
    ? Object.values(snapshot.cyberBondState.bondMemories).reduce(
        (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
        0
      )
    : 0;

  return {
    totalCompanionXp,
    companionCount: xpValues.length,
    captureCount,
    checklistDoneCount,
    checklistTotalCount: checklist.length,
    ctfPoints,
    bondMemoryCount,
    exportedAt: typeof snapshot.exportedAt === 'string' ? snapshot.exportedAt : new Date().toISOString(),
  };
}

export function loadStoredCloudSyncProfile(): CloudSyncProfile {
  const fallbackLabel = detectDefaultSyncDeviceLabel();
  if (typeof window === 'undefined') {
    return { ...DEFAULT_CLOUD_SYNC_PROFILE, deviceLabel: fallbackLabel };
  }
  try {
    if (!window.localStorage) {
      return { ...DEFAULT_CLOUD_SYNC_PROFILE, deviceLabel: fallbackLabel };
    }
    const raw = window.localStorage.getItem(PLATYPI_CLOUD_SYNC_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CLOUD_SYNC_PROFILE, deviceLabel: fallbackLabel };
    const parsed = JSON.parse(raw) as Partial<CloudSyncProfile>;
    return {
      syncCode: normalizeCloudSyncCode(parsed.syncCode),
      deviceLabel: sanitizeSyncDeviceLabel(parsed.deviceLabel, fallbackLabel),
      autoSync: Boolean(parsed.autoSync),
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastSnapshotDigest:
        typeof parsed.lastSnapshotDigest === 'string' ? parsed.lastSnapshotDigest : null,
    };
  } catch {
    return { ...DEFAULT_CLOUD_SYNC_PROFILE, deviceLabel: fallbackLabel };
  }
}

export function saveStoredCloudSyncProfile(profile: CloudSyncProfile): CloudSyncProfile {
  const clean: CloudSyncProfile = {
    syncCode: normalizeCloudSyncCode(profile.syncCode),
    deviceLabel: sanitizeSyncDeviceLabel(profile.deviceLabel, detectDefaultSyncDeviceLabel()),
    autoSync: Boolean(profile.autoSync),
    lastSyncedAt: profile.lastSyncedAt ?? null,
    lastSnapshotDigest: profile.lastSnapshotDigest ?? null,
  };
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(PLATYPI_CLOUD_SYNC_STORAGE_KEY, JSON.stringify(clean));
      }
    } catch {
      // ignore quota failures or denied storage in strict iframes
    }
  }
  return clean;
}
