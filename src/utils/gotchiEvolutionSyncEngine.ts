/**
 * Unified Monotonic Gotchi Evolution Sync Engine
 *
 * Keeps Gotchi evolution stages (Stages 1-6), XP, active companion, and vitals
 * synchronized across:
 *   1. Android Phone App (PlatyPi.apk / Termux / USB-C OTG)
 *   2. Samsung Galaxy Watch App (Wear OS PlatyPi-GalaxyWatch.apk + :3000 Host)
 *   3. PlatyPi OS Images (Windows USB, Kali/Parrot USB, Raspberry Pi 5 SSD via platypi_usb_snapshot.json & portable-server.mjs)
 *
 * Uses monotonic stage/XP merging (Math.max per Gotchi) so an evolution unlocked
 * on any device is never overwritten or lost by an older snapshot on another device.
 */

import {
  type CompanionId,
  type EvolutionStageNumber,
  COMPANION_PROFILES,
} from '../data/seedData.ts';
import {
  type CompanionVitals,
  INITIAL_UNLOCKED_STAGES,
  INITIAL_VITALS,
} from './tamagotchiEngine.ts';
import type { WorkspaceBackupState } from './workbenchLogic.ts';

export const GOTCHI_EVOLUTION_SYNC_SCHEMA = 'platypi-gotchi-evolution-sync-v1' as const;
export const PLATYPI_EVOLUTION_SYNC_STORAGE_KEY = 'platypi_gotchi_evolution_sync_v1';
export const GOTCHI_EVOLUTION_BROADCAST_CHANNEL = 'platypi-gotchi-evolution-sync';

export type GotchiSyncDeviceSource =
  | 'web-host'
  | 'android-phone'
  | 'galaxy-watch'
  | 'os-image';

export const ALL_EVOLUTION_COMPANION_IDS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
  'tassiegotchi',
  'cassogotchi',
  'netgotchi',
];

export interface GotchiEvolutionSyncEnvelope {
  schema: typeof GOTCHI_EVOLUTION_SYNC_SCHEMA;
  revision: number;
  updatedAt: string;
  lastSource: GotchiSyncDeviceSource;
  lastDeviceLabel: string;
  activeCompanion: CompanionId;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  companionXp: Record<CompanionId, number>;
  vitals: Record<CompanionId, CompanionVitals>;
  stageUpdatedAt: Record<CompanionId, string>;
}

export interface EvolutionPromotionNotice {
  companionId: CompanionId;
  fromStage: EvolutionStageNumber;
  toStage: EvolutionStageNumber;
}

export interface GotchiEvolutionMergeResult {
  merged: GotchiEvolutionSyncEnvelope;
  changed: boolean;
  localUpdated: boolean;
  remoteUpdated: boolean;
  promotedCompanions: EvolutionPromotionNotice[];
}

export const INITIAL_COMPANION_XP_RECORD: Record<CompanionId, number> = {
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

function clampStage(raw: unknown, fallback: EvolutionStageNumber = 1): EvolutionStageNumber {
  const n = typeof raw === 'number' ? Math.round(raw) : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(1, Math.min(6, n));
  return clamped as EvolutionStageNumber;
}

function clampXp(raw: unknown, fallback = 0): number {
  const n = typeof raw === 'number' ? Math.round(raw) : Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(10_000_000, n);
}

function clampVital(raw: unknown, fallback: number): number {
  const n = typeof raw === 'number' ? Math.round(raw) : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, n));
}

export function normalizeEvolutionCompanionId(raw: unknown): CompanionId {
  if (
    typeof raw === 'string' &&
    ALL_EVOLUTION_COMPANION_IDS.includes(raw as CompanionId)
  ) {
    return raw as CompanionId;
  }
  return 'platygotchi';
}

export function normalizeEvolutionSyncSource(raw: unknown): GotchiSyncDeviceSource {
  if (
    raw === 'android-phone' ||
    raw === 'galaxy-watch' ||
    raw === 'os-image' ||
    raw === 'web-host'
  ) {
    return raw;
  }
  return 'web-host';
}

function parseIsoMs(raw: unknown): number {
  if (typeof raw !== 'string' || !raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function createInitialGotchiEvolutionEnvelope(options?: {
  activeCompanion?: CompanionId;
  unlockedStages?: Partial<Record<CompanionId, EvolutionStageNumber>>;
  companionXp?: Partial<Record<CompanionId, number>>;
  vitals?: Partial<Record<CompanionId, CompanionVitals>>;
  source?: GotchiSyncDeviceSource;
  deviceLabel?: string;
  revision?: number;
  updatedAt?: string;
}): GotchiEvolutionSyncEnvelope {
  const nowIso = options?.updatedAt || new Date().toISOString();
  const unlockedStages = { ...INITIAL_UNLOCKED_STAGES };
  const companionXp = { ...INITIAL_COMPANION_XP_RECORD };
  const vitals: Record<CompanionId, CompanionVitals> = {
    platygotchi: { ...INITIAL_VITALS.platygotchi },
    koalagotchi: { ...INITIAL_VITALS.koalagotchi },
    gatorgotchi: { ...INITIAL_VITALS.gatorgotchi },
    dingogotchi: { ...INITIAL_VITALS.dingogotchi },
    echidnagotchi: { ...INITIAL_VITALS.echidnagotchi },
    wombatgotchi: { ...INITIAL_VITALS.wombatgotchi },
    tassiegotchi: { ...INITIAL_VITALS.tassiegotchi },
    cassogotchi: { ...INITIAL_VITALS.cassogotchi },
    netgotchi: { ...INITIAL_VITALS.netgotchi },
  };
  const stageUpdatedAt = {} as Record<CompanionId, string>;

  for (const cid of ALL_EVOLUTION_COMPANION_IDS) {
    unlockedStages[cid] = clampStage(options?.unlockedStages?.[cid], INITIAL_UNLOCKED_STAGES[cid]);
    companionXp[cid] = clampXp(options?.companionXp?.[cid], 0);
    const v = options?.vitals?.[cid];
    if (v) {
      vitals[cid] = {
        energy: clampVital(v.energy, INITIAL_VITALS[cid].energy),
        happiness: clampVital(v.happiness, INITIAL_VITALS[cid].happiness),
        bond: clampVital(v.bond, INITIAL_VITALS[cid].bond),
      };
    }
    stageUpdatedAt[cid] = nowIso;
  }

  return {
    schema: GOTCHI_EVOLUTION_SYNC_SCHEMA,
    revision:
      typeof options?.revision === 'number' && Number.isFinite(options.revision) && options.revision >= 0
        ? Math.round(options.revision)
        : 1,
    updatedAt: nowIso,
    lastSource: normalizeEvolutionSyncSource(options?.source),
    lastDeviceLabel:
      typeof options?.deviceLabel === 'string' && options.deviceLabel.trim()
        ? options.deviceLabel.trim().slice(0, 48)
        : 'PlatyPi Host',
    activeCompanion: normalizeEvolutionCompanionId(options?.activeCompanion),
    unlockedStages,
    companionXp,
    vitals,
    stageUpdatedAt,
  };
}

export function normalizeGotchiEvolutionEnvelope(raw: unknown): GotchiEvolutionSyncEnvelope {
  const base = createInitialGotchiEvolutionEnvelope();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const rawStages =
    obj.unlockedStages && typeof obj.unlockedStages === 'object'
      ? (obj.unlockedStages as Record<string, unknown>)
      : {};
  const rawXp =
    obj.companionXp && typeof obj.companionXp === 'object'
      ? (obj.companionXp as Record<string, unknown>)
      : {};
  const rawVitals =
    obj.vitals && typeof obj.vitals === 'object'
      ? (obj.vitals as Record<string, unknown>)
      : {};
  const rawStageTimes =
    obj.stageUpdatedAt && typeof obj.stageUpdatedAt === 'object'
      ? (obj.stageUpdatedAt as Record<string, unknown>)
      : {};

  const updatedAt =
    typeof obj.updatedAt === 'string' && parseIsoMs(obj.updatedAt) > 0
      ? obj.updatedAt
      : base.updatedAt;

  const unlockedStages = { ...base.unlockedStages };
  const companionXp = { ...base.companionXp };
  const vitals = { ...base.vitals };
  const stageUpdatedAt = { ...base.stageUpdatedAt };

  for (const cid of ALL_EVOLUTION_COMPANION_IDS) {
    unlockedStages[cid] = clampStage(rawStages[cid], base.unlockedStages[cid]);
    companionXp[cid] = clampXp(rawXp[cid], base.companionXp[cid]);
    const rv = rawVitals[cid];
    if (rv && typeof rv === 'object') {
      const rvObj = rv as Record<string, unknown>;
      vitals[cid] = {
        energy: clampVital(rvObj.energy, base.vitals[cid].energy),
        happiness: clampVital(rvObj.happiness, base.vitals[cid].happiness),
        bond: clampVital(rvObj.bond, base.vitals[cid].bond),
      };
    }
    const rawTs = rawStageTimes[cid];
    stageUpdatedAt[cid] =
      typeof rawTs === 'string' && parseIsoMs(rawTs) > 0 ? rawTs : updatedAt;
  }

  return {
    schema: GOTCHI_EVOLUTION_SYNC_SCHEMA,
    revision:
      typeof obj.revision === 'number' && Number.isFinite(obj.revision) && obj.revision >= 0
        ? Math.round(obj.revision)
        : 1,
    updatedAt,
    lastSource: normalizeEvolutionSyncSource(obj.lastSource ?? obj.syncSource),
    lastDeviceLabel:
      typeof obj.lastDeviceLabel === 'string' && obj.lastDeviceLabel.trim()
        ? obj.lastDeviceLabel.trim().slice(0, 48)
        : 'PlatyPi Node',
    activeCompanion: normalizeEvolutionCompanionId(obj.activeCompanion ?? obj.companionId),
    unlockedStages,
    companionXp,
    vitals,
    stageUpdatedAt,
  };
}

/**
 * Monotonically merges two Gotchi Evolution Sync envelopes so unlocked evolution
 * stages and earned XP never regress on Android Phone, Galaxy Watch, or OS Images.
 */
export function mergeGotchiEvolutionEnvelopes(
  localRaw: GotchiEvolutionSyncEnvelope,
  remoteRaw: GotchiEvolutionSyncEnvelope
): GotchiEvolutionMergeResult {
  const local = normalizeGotchiEvolutionEnvelope(localRaw);
  const remote = normalizeGotchiEvolutionEnvelope(remoteRaw);

  const localMs = parseIsoMs(local.updatedAt);
  const remoteMs = parseIsoMs(remote.updatedAt);
  const remoteIsNewer = remoteMs > localMs || (remoteMs === localMs && remote.revision > local.revision);

  const nextStages = { ...local.unlockedStages };
  const nextXp = { ...local.companionXp };
  const nextVitals: Record<CompanionId, CompanionVitals> = { ...local.vitals };
  const nextStageTimes = { ...local.stageUpdatedAt };

  const promotedCompanions: EvolutionPromotionNotice[] = [];
  let localUpdated = false;
  let remoteUpdated = false;

  for (const cid of ALL_EVOLUTION_COMPANION_IDS) {
    const lStage = local.unlockedStages[cid];
    const rStage = remote.unlockedStages[cid];
    if (rStage > lStage) {
      nextStages[cid] = rStage;
      localUpdated = true;
      promotedCompanions.push({ companionId: cid, fromStage: lStage, toStage: rStage });
    } else if (lStage > rStage) {
      remoteUpdated = true;
    }

    const lXp = local.companionXp[cid];
    const rXp = remote.companionXp[cid];
    if (rXp > lXp) {
      nextXp[cid] = rXp;
      localUpdated = true;
    } else if (lXp > rXp) {
      remoteUpdated = true;
    }

    const lTs = parseIsoMs(local.stageUpdatedAt[cid]);
    const rTs = parseIsoMs(remote.stageUpdatedAt[cid]);
    if (rStage > lStage) {
      nextStageTimes[cid] = remote.stageUpdatedAt[cid];
    } else if (lStage === rStage && rTs > lTs) {
      nextStageTimes[cid] = remote.stageUpdatedAt[cid];
    }

    const lv = local.vitals[cid];
    const rv = remote.vitals[cid];
    if (
      remoteIsNewer &&
      (rv.energy !== lv.energy || rv.happiness !== lv.happiness || rv.bond !== lv.bond)
    ) {
      nextVitals[cid] = {
        energy: rv.energy,
        happiness: rv.happiness,
        bond: Math.max(lv.bond, rv.bond),
      };
      localUpdated = true;
    } else if (rv.bond > lv.bond) {
      nextVitals[cid] = { ...lv, bond: rv.bond };
      localUpdated = true;
    }
  }

  let nextActive = local.activeCompanion;
  if (remoteIsNewer && remote.activeCompanion !== local.activeCompanion) {
    nextActive = remote.activeCompanion;
    localUpdated = true;
  }

  const changed = localUpdated || remoteUpdated;
  const merged: GotchiEvolutionSyncEnvelope = {
    schema: GOTCHI_EVOLUTION_SYNC_SCHEMA,
    revision: changed
      ? Math.max(local.revision, remote.revision) + 1
      : Math.max(local.revision, remote.revision),
    updatedAt: remoteIsNewer ? remote.updatedAt : local.updatedAt,
    lastSource: localUpdated && !remoteUpdated ? remote.lastSource : local.lastSource,
    lastDeviceLabel: localUpdated && !remoteUpdated ? remote.lastDeviceLabel : local.lastDeviceLabel,
    activeCompanion: nextActive,
    unlockedStages: nextStages,
    companionXp: nextXp,
    vitals: nextVitals,
    stageUpdatedAt: nextStageTimes,
  };

  return {
    merged,
    changed,
    localUpdated,
    remoteUpdated,
    promotedCompanions,
  };
}

export function extractEvolutionEnvelopeFromWorkspaceBackup(
  snapshot: Partial<WorkspaceBackupState> | null | undefined,
  source: GotchiSyncDeviceSource = 'os-image',
  deviceLabel = 'OS Image Snapshot'
): GotchiEvolutionSyncEnvelope {
  return createInitialGotchiEvolutionEnvelope({
    activeCompanion: snapshot?.activeCompanion,
    unlockedStages: snapshot?.unlockedStages,
    companionXp: snapshot?.companionXp,
    vitals: snapshot?.vitals,
    source,
    deviceLabel,
    updatedAt:
      typeof snapshot?.exportedAt === 'string' && parseIsoMs(snapshot.exportedAt) > 0
        ? snapshot.exportedAt
        : new Date().toISOString(),
  });
}

export function applyEvolutionEnvelopeToWorkspaceBackup(
  snapshot: WorkspaceBackupState,
  envelope: GotchiEvolutionSyncEnvelope
): WorkspaceBackupState {
  const localEnv = extractEvolutionEnvelopeFromWorkspaceBackup(snapshot);
  const { merged } = mergeGotchiEvolutionEnvelopes(localEnv, envelope);
  return {
    ...snapshot,
    exportedAt: merged.updatedAt,
    activeCompanion: merged.activeCompanion,
    companionXp: merged.companionXp,
    unlockedStages: merged.unlockedStages,
    vitals: merged.vitals,
  };
}

export function buildEvolutionSummaryDigest(envelope: GotchiEvolutionSyncEnvelope): string {
  return ALL_EVOLUTION_COMPANION_IDS.map(
    (id) => `${id}:${envelope.unlockedStages[id]}:${envelope.companionXp[id]}`
  ).join('|') + `@${envelope.activeCompanion}`;
}

export function summarizeUnlockedEvolutionCount(
  unlockedStages: Record<CompanionId, EvolutionStageNumber>
): { totalStagePoints: number; evolvedCount: number; maxStage: EvolutionStageNumber } {
  let totalStagePoints = 0;
  let evolvedCount = 0;
  let maxStage: EvolutionStageNumber = 1;
  for (const cid of ALL_EVOLUTION_COMPANION_IDS) {
    const st = clampStage(unlockedStages[cid], 1);
    totalStagePoints += st;
    if (st > 1) evolvedCount += 1;
    if (st > maxStage) maxStage = st;
  }
  return { totalStagePoints, evolvedCount, maxStage };
}

export function detectGotchiSyncDeviceSource(): {
  source: GotchiSyncDeviceSource;
  deviceLabel: string;
} {
  if (typeof window === 'undefined') {
    return { source: 'web-host', deviceLabel: 'PlatyPi Server' };
  }
  try {
    const sp = new URLSearchParams(window.location.search);
    if (
      sp.get('watch') === '1' ||
      Boolean((window as unknown as { PlatyPiWatch?: unknown }).PlatyPiWatch)
    ) {
      return { source: 'galaxy-watch', deviceLabel: 'Galaxy Watch App' };
    }
    if (Boolean((window as unknown as { PlatyPiAndroid?: unknown }).PlatyPiAndroid)) {
      return { source: 'android-phone', deviceLabel: 'Android Phone APK' };
    }
    const osPlatform = (window as unknown as { __PLATYPI_OS_IMAGE__?: unknown }).__PLATYPI_OS_IMAGE__;
    if (osPlatform || window.location.port === '3000') {
      const ua = String(navigator.userAgent || '').toLowerCase();
      if (ua.includes('android')) {
        return { source: 'android-phone', deviceLabel: 'Android Phone App' };
      }
      if (ua.includes('windows') || ua.includes('linux')) {
        return { source: 'os-image', deviceLabel: 'PlatyPi OS Host' };
      }
    }
    const ua = String(navigator.userAgent || '').toLowerCase();
    if (window.location.protocol === 'file:' && ua.includes('android')) {
      return { source: 'android-phone', deviceLabel: 'Android Offline APK' };
    }
    if (ua.includes('android')) {
      return { source: 'android-phone', deviceLabel: 'Android Browser / App' };
    }
  } catch {
    // ignore browser globals
  }
  return { source: 'web-host', deviceLabel: 'PlatyPi Cockpit' };
}

export function formatGotchiSyncSourceLabel(source: GotchiSyncDeviceSource): string {
  switch (source) {
    case 'android-phone':
      return 'Android Phone App';
    case 'galaxy-watch':
      return 'Galaxy Watch App';
    case 'os-image':
      return 'OS Image (USB/SSD)';
    default:
      return 'PlatyPi Host';
  }
}

export function formatCompanionStageBadge(
  companionId: CompanionId,
  stage: EvolutionStageNumber
): string {
  const profile = COMPANION_PROFILES.find((p) => p.id === companionId);
  const name = profile?.name ?? companionId;
  const stageInfo = profile?.evolutionStages.find((s) => s.stage === stage);
  return stageInfo ? `${name} · Stage ${stage} (${stageInfo.title})` : `${name} · Stage ${stage}`;
}
