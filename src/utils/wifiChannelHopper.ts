/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure IEEE 802.11 Band & Channel Hopper engine (2.4 GHz, 5 GHz, 6 GHz PSC, Tri-Band).
 * Zero Node/DOM dependencies so frontend, server APIs, and node:test share exact truth.
 */

export type WifiBandId = '2.4' | '5' | '6';

export type ChannelHopPresetId =
  | 'locked'
  | '2.4-fast'
  | '2.4-all'
  | '5-non-dfs'
  | '6-psc'
  | 'triband';

export interface WifiChannelTarget {
  channel: number;
  band: WifiBandId;
  frequencyMhz: number;
  label: string;
}

export interface ChannelHopPreset {
  id: ChannelHopPresetId;
  label: string;
  shortLabel: string;
  description: string;
  isHopping: boolean;
  targets: WifiChannelTarget[];
}

export const CHANNELS_2_4_ALL: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const CHANNELS_2_4_FAST: readonly number[] = [1, 6, 11];
export const CHANNELS_5_NON_DFS: readonly number[] = [36, 40, 44, 48, 149, 153, 157, 161, 165];
export const CHANNELS_5_ALL: readonly number[] = [
  36, 40, 44, 48, 52, 56, 60, 64,
  100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
  149, 153, 157, 161, 165,
];
// IEEE 802.11ax/be 6 GHz Preferred Scanning Channels (PSC)
export const CHANNELS_6_PSC: readonly number[] = [5, 21, 37, 53, 69, 85, 101, 117, 133, 149, 165, 181];

export function normalizeWifiBand(raw: unknown, fallbackChannel?: number | null): WifiBandId {
  if (raw === '2.4' || raw === '5' || raw === '6') return raw;
  if (typeof fallbackChannel === 'number' && Number.isFinite(fallbackChannel)) {
    if (fallbackChannel >= 32) return '5';
  }
  return '2.4';
}

export function isValidChannelForBand(channel: number, band: WifiBandId): boolean {
  if (!Number.isInteger(channel) || channel < 1 || channel > 233) return false;
  if (band === '2.4') return channel >= 1 && channel <= 14;
  if (band === '5') return CHANNELS_5_ALL.includes(channel) || (channel >= 36 && channel <= 177);
  // 6 GHz channels follow 1 + 4*n in UNII-5..8
  return channel >= 1 && channel <= 233 && (channel - 1) % 4 === 0;
}

export function channelToFrequencyMhz(channel: number, band: WifiBandId): number | null {
  if (!isValidChannelForBand(channel, band)) return null;
  if (band === '2.4') {
    if (channel === 14) return 2484;
    return 2407 + channel * 5;
  }
  if (band === '5') {
    return 5000 + channel * 5;
  }
  return 5950 + channel * 5;
}

export function inferBandFromFrequencyMhz(freqMhz: number): WifiBandId | null {
  if (!Number.isFinite(freqMhz) || freqMhz <= 0) return null;
  if (freqMhz >= 2400 && freqMhz <= 2500) return '2.4';
  if (freqMhz >= 5000 && freqMhz <= 5900) return '5';
  if (freqMhz >= 5935 && freqMhz <= 7125) return '6';
  return null;
}

export function makeChannelTarget(channel: number, band: WifiBandId): WifiChannelTarget {
  const safeBand = normalizeWifiBand(band, channel);
  const safeCh = isValidChannelForBand(channel, safeBand)
    ? channel
    : safeBand === '2.4'
    ? 6
    : safeBand === '5'
    ? 36
    : 5;
  const freq = channelToFrequencyMhz(safeCh, safeBand) ?? 2437;
  return {
    channel: safeCh,
    band: safeBand,
    frequencyMhz: freq,
    label: `Ch ${safeCh} (${safeBand} GHz · ${freq} MHz)`,
  };
}

export function getChannelsForBand(band: WifiBandId): readonly number[] {
  if (band === '2.4') return CHANNELS_2_4_ALL;
  if (band === '5') return CHANNELS_5_ALL;
  return CHANNELS_6_PSC;
}

export const CHANNEL_HOP_PRESETS: readonly ChannelHopPreset[] = [
  {
    id: 'locked',
    label: 'Single Channel Lock',
    shortLabel: 'Lock Ch',
    description: 'Hold one fixed channel for EAPOL 4-way handshake or targeted deauth capture.',
    isHopping: false,
    targets: [makeChannelTarget(6, '2.4')],
  },
  {
    id: '2.4-fast',
    label: '2.4 GHz Core (1 / 6 / 11)',
    shortLabel: '2.4 Core',
    description: 'Cycle non-overlapping 2.4 GHz channels across sweeps.',
    isHopping: true,
    targets: CHANNELS_2_4_FAST.map((ch) => makeChannelTarget(ch, '2.4')),
  },
  {
    id: '2.4-all',
    label: '2.4 GHz Full Scan (1–13)',
    shortLabel: '2.4 Full',
    description: 'Sweep all 2.4 GHz standard channels (1–13).',
    isHopping: true,
    targets: CHANNELS_2_4_ALL.slice(0, 13).map((ch) => makeChannelTarget(ch, '2.4')),
  },
  {
    id: '5-non-dfs',
    label: '5 GHz Non-DFS (36–165)',
    shortLabel: '5 GHz',
    description: 'Cycle primary 5 GHz UNII-1 & UNII-3 channels.',
    isHopping: true,
    targets: CHANNELS_5_NON_DFS.map((ch) => makeChannelTarget(ch, '5')),
  },
  {
    id: '6-psc',
    label: '6 GHz PSC Sweep (MT7921AU / Wi-Fi 6E)',
    shortLabel: '6 GHz PSC',
    description: 'Scan 6 GHz Preferred Scanning Channels (5–181).',
    isHopping: true,
    targets: CHANNELS_6_PSC.slice(0, 8).map((ch) => makeChannelTarget(ch, '6')),
  },
  {
    id: 'triband',
    label: 'Tri-Band Sweep (2.4 + 5 + 6 GHz)',
    shortLabel: 'Tri-Band',
    description: 'Hop primary channels across 2.4 GHz, 5 GHz, and 6 GHz PSC.',
    isHopping: true,
    targets: [
      makeChannelTarget(1, '2.4'),
      makeChannelTarget(6, '2.4'),
      makeChannelTarget(11, '2.4'),
      makeChannelTarget(36, '5'),
      makeChannelTarget(48, '5'),
      makeChannelTarget(149, '5'),
      makeChannelTarget(161, '5'),
      makeChannelTarget(5, '6'),
      makeChannelTarget(37, '6'),
      makeChannelTarget(69, '6'),
    ],
  },
];

export function resolveHopSequence(
  presetId: ChannelHopPresetId,
  lockedChannel = 6,
  lockedBand: WifiBandId = '2.4'
): WifiChannelTarget[] {
  if (presetId === 'locked') {
    return [makeChannelTarget(lockedChannel, lockedBand)];
  }
  const found = CHANNEL_HOP_PRESETS.find((p) => p.id === presetId);
  return found ? [...found.targets] : [makeChannelTarget(lockedChannel, lockedBand)];
}

export function advanceHopSequence(
  sequence: readonly WifiChannelTarget[],
  currentIndex: number
): { nextIndex: number; target: WifiChannelTarget } {
  if (sequence.length === 0) {
    return { nextIndex: 0, target: makeChannelTarget(6, '2.4') };
  }
  const normalized = currentIndex >= 0 ? currentIndex : 0;
  const nextIndex = (normalized + 1) % sequence.length;
  return {
    nextIndex,
    target: sequence[nextIndex],
  };
}

export function validateChannelTuneInput(rawBody: {
  interfaceId?: unknown;
  channel?: unknown;
  band?: unknown;
}):
  | { ok: true; interfaceId: string; channel: number; band: WifiBandId; frequencyMhz: number }
  | { ok: false; error: string } {
  const interfaceId = String(rawBody?.interfaceId ?? '').trim();
  if (
    !interfaceId ||
    interfaceId.startsWith('-') ||
    !/^[a-zA-Z0-9._:{}\\\/-]{1,80}$/.test(interfaceId)
  ) {
    return { ok: false, error: 'Select a valid wireless interface before tuning channel.' };
  }
  const rawCh = Number(rawBody?.channel);
  if (!Number.isInteger(rawCh) || rawCh < 1 || rawCh > 233) {
    return { ok: false, error: 'Channel must be a valid integer between 1 and 233.' };
  }
  const band = normalizeWifiBand(rawBody?.band, rawCh);
  const frequencyMhz = channelToFrequencyMhz(rawCh, band);
  if (!frequencyMhz) {
    return {
      ok: false,
      error: `Channel ${rawCh} is not valid for the ${band} GHz band.`,
    };
  }
  return {
    ok: true,
    interfaceId,
    channel: rawCh,
    band,
    frequencyMhz,
  };
}
