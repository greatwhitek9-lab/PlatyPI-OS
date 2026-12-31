export type SoundCueCategory = 'companion-care' | 'skill-completion' | 'radar-warning';

export type SoundCueId =
  | 'care-feed'
  | 'care-play'
  | 'care-rest'
  | 'care-pat'
  | 'care-ritual'
  | 'care-equip'
  | 'care-blocked'
  | 'evolution-unlock'
  | 'skill-phase-ready'
  | 'skill-complete-s'
  | 'skill-complete-a'
  | 'skill-complete-standard'
  | 'ctf-solve'
  | 'drill-complete'
  | 'radar-sweep-contact'
  | 'radar-warning-elevated'
  | 'radar-warning-critical'
  | 'os-boot-chime'
  | 'os-unlock-chime'
  | 'os-crash-static';

export interface SoundEffectsPreferences {
  enabled: boolean;
  volume: number;
  radarWarningsEnabled: boolean;
}

export interface SynthNoteStep {
  offsetSec: number;
  durationSec: number;
  freqHz: number;
  endFreqHz?: number;
  type: OscillatorType;
  peakGain: number;
  filterCutoffHz?: number;
}

export interface SoundCuePreset {
  id: SoundCueId;
  category: SoundCueCategory;
  label: string;
  notes: readonly SynthNoteStep[];
}

export interface AudioParamLike {
  setValueAtTime: (value: number, startTime: number) => void;
  linearRampToValueAtTime: (value: number, endTime: number) => void;
  exponentialRampToValueAtTime: (value: number, endTime: number) => void;
}

export interface GainNodeLike {
  gain: AudioParamLike;
  connect: (destination: unknown) => void;
  disconnect?: () => void;
}

export interface BiquadFilterNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  connect: (destination: unknown) => void;
  disconnect?: () => void;
}

export interface OscillatorNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  connect: (destination: unknown) => void;
  disconnect?: () => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  onended: (() => void) | null;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly destination: unknown;
  resume?: () => Promise<void>;
  createOscillator: () => OscillatorNodeLike;
  createGain: () => GainNodeLike;
  createBiquadFilter?: () => BiquadFilterNodeLike;
}

export interface SoundPlaybackResult {
  played: boolean;
  cueId: SoundCueId;
  category: SoundCueCategory;
  scheduledNotes: number;
  reason?:
    | 'disabled'
    | 'radar-warnings-disabled'
    | 'audio-context-unavailable'
    | 'context-suspended'
    | 'playback-error';
}

export const PLATYPI_SOUND_PREFS_STORAGE_KEY = 'platypi_sound_effects_prefs_v1';

export const DEFAULT_SOUND_PREFERENCES: SoundEffectsPreferences = {
  enabled: true,
  volume: 0.75,
  radarWarningsEnabled: true,
};

export const RADAR_WARNING_COOLDOWN_MS = 2800;

export const SOUND_CUE_PRESETS: Record<SoundCueId, SoundCuePreset> = {
  'care-feed': {
    id: 'care-feed',
    category: 'companion-care',
    label: 'Feed Snack Chime',
    notes: [
      { offsetSec: 0, durationSec: 0.085, freqHz: 523.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.07, durationSec: 0.095, freqHz: 659.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.145, durationSec: 0.15, freqHz: 783.99, type: 'sine', peakGain: 0.12 },
    ],
  },
  'care-play': {
    id: 'care-play',
    category: 'companion-care',
    label: 'Play & Spar Triad',
    notes: [
      { offsetSec: 0, durationSec: 0.07, freqHz: 659.25, type: 'triangle', peakGain: 0.1 },
      { offsetSec: 0.065, durationSec: 0.07, freqHz: 783.99, type: 'triangle', peakGain: 0.1 },
      { offsetSec: 0.13, durationSec: 0.075, freqHz: 987.77, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.195, durationSec: 0.16, freqHz: 1318.51, type: 'sine', peakGain: 0.12 },
    ],
  },
  'care-rest': {
    id: 'care-rest',
    category: 'companion-care',
    label: 'Rest Recovery Lullaby',
    notes: [
      { offsetSec: 0, durationSec: 0.16, freqHz: 440, type: 'sine', peakGain: 0.09, filterCutoffHz: 1400 },
      { offsetSec: 0.13, durationSec: 0.18, freqHz: 329.63, type: 'sine', peakGain: 0.085, filterCutoffHz: 1200 },
      { offsetSec: 0.27, durationSec: 0.26, freqHz: 293.66, type: 'sine', peakGain: 0.08, filterCutoffHz: 1000 },
    ],
  },
  'care-pat': {
    id: 'care-pat',
    category: 'companion-care',
    label: 'Companion Pat Chirp',
    notes: [
      { offsetSec: 0, durationSec: 0.065, freqHz: 698.46, endFreqHz: 783.99, type: 'sine', peakGain: 0.09 },
      { offsetSec: 0.075, durationSec: 0.11, freqHz: 880, type: 'sine', peakGain: 0.095 },
    ],
  },
  'care-ritual': {
    id: 'care-ritual',
    category: 'companion-care',
    label: 'Cyber Bond Ritual Chime',
    notes: [
      { offsetSec: 0, durationSec: 0.11, freqHz: 587.33, type: 'sine', peakGain: 0.1 },
      { offsetSec: 0.09, durationSec: 0.11, freqHz: 739.99, type: 'triangle', peakGain: 0.1 },
      { offsetSec: 0.18, durationSec: 0.14, freqHz: 880, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.28, durationSec: 0.24, freqHz: 1174.66, type: 'sine', peakGain: 0.12 },
    ],
  },
  'care-equip': {
    id: 'care-equip',
    category: 'companion-care',
    label: 'Module Gear Lock',
    notes: [
      { offsetSec: 0, durationSec: 0.055, freqHz: 480, endFreqHz: 640, type: 'square', peakGain: 0.055, filterCutoffHz: 1800 },
      { offsetSec: 0.065, durationSec: 0.11, freqHz: 960, type: 'triangle', peakGain: 0.09 },
    ],
  },
  'care-blocked': {
    id: 'care-blocked',
    category: 'companion-care',
    label: 'Cooldown / Energy Gate Thud',
    notes: [
      { offsetSec: 0, durationSec: 0.08, freqHz: 210, endFreqHz: 165, type: 'triangle', peakGain: 0.08 },
      { offsetSec: 0.095, durationSec: 0.1, freqHz: 165, endFreqHz: 130, type: 'triangle', peakGain: 0.075 },
    ],
  },
  'evolution-unlock': {
    id: 'evolution-unlock',
    category: 'companion-care',
    label: 'Stage Evolution Fanfare',
    notes: [
      { offsetSec: 0, durationSec: 0.09, freqHz: 523.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.085, durationSec: 0.09, freqHz: 659.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.17, durationSec: 0.09, freqHz: 783.99, type: 'triangle', peakGain: 0.115 },
      { offsetSec: 0.255, durationSec: 0.1, freqHz: 987.77, type: 'triangle', peakGain: 0.12 },
      { offsetSec: 0.35, durationSec: 0.34, freqHz: 1046.5, type: 'sine', peakGain: 0.14 },
    ],
  },
  'skill-phase-ready': {
    id: 'skill-phase-ready',
    category: 'skill-completion',
    label: 'Telemetry Phase Ready',
    notes: [
      { offsetSec: 0, durationSec: 0.075, freqHz: 739.99, type: 'sine', peakGain: 0.085 },
      { offsetSec: 0.08, durationSec: 0.12, freqHz: 987.77, type: 'sine', peakGain: 0.095 },
    ],
  },
  'skill-complete-s': {
    id: 'skill-complete-s',
    category: 'skill-completion',
    label: 'Grade S Skill Mastery Alert',
    notes: [
      { offsetSec: 0, durationSec: 0.085, freqHz: 523.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.08, durationSec: 0.085, freqHz: 659.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.16, durationSec: 0.085, freqHz: 783.99, type: 'triangle', peakGain: 0.12 },
      { offsetSec: 0.24, durationSec: 0.1, freqHz: 987.77, type: 'triangle', peakGain: 0.12 },
      { offsetSec: 0.33, durationSec: 0.3, freqHz: 1318.51, type: 'sine', peakGain: 0.135 },
    ],
  },
  'skill-complete-a': {
    id: 'skill-complete-a',
    category: 'skill-completion',
    label: 'Grade A Skill Alert',
    notes: [
      { offsetSec: 0, durationSec: 0.085, freqHz: 587.33, type: 'triangle', peakGain: 0.105 },
      { offsetSec: 0.085, durationSec: 0.085, freqHz: 739.99, type: 'triangle', peakGain: 0.105 },
      { offsetSec: 0.17, durationSec: 0.1, freqHz: 880, type: 'triangle', peakGain: 0.115 },
      { offsetSec: 0.26, durationSec: 0.24, freqHz: 1174.66, type: 'sine', peakGain: 0.125 },
    ],
  },
  'skill-complete-standard': {
    id: 'skill-complete-standard',
    category: 'skill-completion',
    label: 'Skill Completion Chime',
    notes: [
      { offsetSec: 0, durationSec: 0.09, freqHz: 523.25, type: 'sine', peakGain: 0.1 },
      { offsetSec: 0.095, durationSec: 0.18, freqHz: 783.99, type: 'sine', peakGain: 0.11 },
    ],
  },
  'ctf-solve': {
    id: 'ctf-solve',
    category: 'skill-completion',
    label: 'CTF Flag Captured Fanfare',
    notes: [
      { offsetSec: 0, durationSec: 0.085, freqHz: 659.25, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.085, durationSec: 0.085, freqHz: 830.61, type: 'triangle', peakGain: 0.11 },
      { offsetSec: 0.17, durationSec: 0.095, freqHz: 987.77, type: 'triangle', peakGain: 0.12 },
      { offsetSec: 0.26, durationSec: 0.28, freqHz: 1318.51, type: 'sine', peakGain: 0.13 },
    ],
  },
  'drill-complete': {
    id: 'drill-complete',
    category: 'skill-completion',
    label: 'Cyber Drill Verified',
    notes: [
      { offsetSec: 0, durationSec: 0.08, freqHz: 440, type: 'sine', peakGain: 0.095 },
      { offsetSec: 0.08, durationSec: 0.08, freqHz: 554.37, type: 'sine', peakGain: 0.1 },
      { offsetSec: 0.16, durationSec: 0.17, freqHz: 659.25, type: 'triangle', peakGain: 0.11 },
    ],
  },
  'radar-sweep-contact': {
    id: 'radar-sweep-contact',
    category: 'radar-warning',
    label: 'Radar Sonar Contact Ping',
    notes: [
      { offsetSec: 0, durationSec: 0.13, freqHz: 1046.5, endFreqHz: 987.77, type: 'sine', peakGain: 0.075 },
    ],
  },
  'radar-warning-elevated': {
    id: 'radar-warning-elevated',
    category: 'radar-warning',
    label: 'Elevated Radar Warning Pulse',
    notes: [
      { offsetSec: 0, durationSec: 0.11, freqHz: 880, type: 'triangle', peakGain: 0.11, filterCutoffHz: 2200 },
      { offsetSec: 0.15, durationSec: 0.13, freqHz: 659.25, type: 'triangle', peakGain: 0.11, filterCutoffHz: 2000 },
    ],
  },
  'radar-warning-critical': {
    id: 'radar-warning-critical',
    category: 'radar-warning',
    label: 'Critical Radar Warning Pulse',
    notes: [
      { offsetSec: 0, durationSec: 0.095, freqHz: 1120, type: 'sawtooth', peakGain: 0.11, filterCutoffHz: 2400 },
      { offsetSec: 0.135, durationSec: 0.095, freqHz: 840, type: 'sawtooth', peakGain: 0.105, filterCutoffHz: 2100 },
      { offsetSec: 0.27, durationSec: 0.15, freqHz: 1180, type: 'sawtooth', peakGain: 0.12, filterCutoffHz: 2600 },
    ],
  },
  'os-boot-chime': {
    id: 'os-boot-chime',
    category: 'companion-care',
    label: 'PlatyPi OS Boot Startup Chime',
    notes: [
      { offsetSec: 0, durationSec: 0.22, freqHz: 261.63, type: 'triangle', peakGain: 0.11, filterCutoffHz: 1600 },
      { offsetSec: 0.09, durationSec: 0.22, freqHz: 392.0, type: 'triangle', peakGain: 0.11, filterCutoffHz: 1850 },
      { offsetSec: 0.2, durationSec: 0.26, freqHz: 523.25, type: 'sine', peakGain: 0.12 },
      { offsetSec: 0.34, durationSec: 0.32, freqHz: 659.25, type: 'triangle', peakGain: 0.11, filterCutoffHz: 2400 },
      { offsetSec: 0.46, durationSec: 0.55, freqHz: 783.99, endFreqHz: 1046.5, type: 'sine', peakGain: 0.125 },
    ],
  },
  'os-unlock-chime': {
    id: 'os-unlock-chime',
    category: 'companion-care',
    label: 'PlatyPi Desktop Unlock Chime',
    notes: [
      { offsetSec: 0, durationSec: 0.09, freqHz: 523.25, type: 'triangle', peakGain: 0.1, filterCutoffHz: 2200 },
      { offsetSec: 0.08, durationSec: 0.1, freqHz: 659.25, type: 'triangle', peakGain: 0.105, filterCutoffHz: 2400 },
      { offsetSec: 0.16, durationSec: 0.24, freqHz: 987.77, type: 'sine', peakGain: 0.12 },
    ],
  },
  'os-crash-static': {
    id: 'os-crash-static',
    category: 'radar-warning',
    label: 'Desktop Crash Static Glitch',
    notes: [
      { offsetSec: 0.18, durationSec: 0.14, freqHz: 220, endFreqHz: 92, type: 'sawtooth', peakGain: 0.08, filterCutoffHz: 1100 },
      { offsetSec: 0.36, durationSec: 0.08, freqHz: 980, endFreqHz: 180, type: 'square', peakGain: 0.055, filterCutoffHz: 1900 },
      { offsetSec: 0.52, durationSec: 0.28, freqHz: 118, endFreqHz: 54, type: 'sawtooth', peakGain: 0.075, filterCutoffHz: 620 },
      { offsetSec: 0.85, durationSec: 0.18, freqHz: 740, endFreqHz: 85, type: 'triangle', peakGain: 0.06, filterCutoffHz: 1500 },
    ],
  },
};

export function getSoundCueMeta(cueId: SoundCueId): SoundCuePreset {
  return SOUND_CUE_PRESETS[cueId];
}

export function normalizeSoundPreferences(input: unknown): SoundEffectsPreferences {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
  const candidate = input as Partial<SoundEffectsPreferences>;
  const rawVol = typeof candidate.volume === 'number' && Number.isFinite(candidate.volume)
    ? candidate.volume
    : DEFAULT_SOUND_PREFERENCES.volume;
  return {
    enabled:
      typeof candidate.enabled === 'boolean'
        ? candidate.enabled
        : DEFAULT_SOUND_PREFERENCES.enabled,
    volume: Math.max(0.1, Math.min(1, Number(rawVol.toFixed(2)))),
    radarWarningsEnabled:
      typeof candidate.radarWarningsEnabled === 'boolean'
        ? candidate.radarWarningsEnabled
        : DEFAULT_SOUND_PREFERENCES.radarWarningsEnabled,
  };
}

export function loadSoundPreferences(
  storage?: Pick<Storage, 'getItem'> | null
): SoundEffectsPreferences {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return { ...DEFAULT_SOUND_PREFERENCES };
    const raw = target.getItem(PLATYPI_SOUND_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFERENCES };
    return normalizeSoundPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

export function saveSoundPreferences(
  prefs: SoundEffectsPreferences,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const normalized = normalizeSoundPreferences(prefs);
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return;
    target.setItem(PLATYPI_SOUND_PREFS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / disabled localStorage errors
  }
}

export function resolveCareActionCueId(
  action: 'feed' | 'play' | 'rest',
  allowed: boolean
): SoundCueId {
  if (!allowed) return 'care-blocked';
  if (action === 'feed') return 'care-feed';
  if (action === 'play') return 'care-play';
  return 'care-rest';
}

export function resolveSkillCompletionCueId(
  grade: 'S' | 'A' | 'B' | 'C',
  outcome?: string
): SoundCueId {
  if (grade === 'S') return 'skill-complete-s';
  if (grade === 'A' && outcome !== 'Partial') return 'skill-complete-a';
  return 'skill-complete-standard';
}

export function shouldEmitRadarWarningPulse(
  lastPulseMs: number,
  nowMs: number,
  level: 'elevated' | 'critical',
  previousLevel: 'clear' | 'normal' | 'elevated' | 'critical' | null = null,
  cooldownMs: number = RADAR_WARNING_COOLDOWN_MS
): boolean {
  // Immediate escalation when severity steps up to critical from a lower state
  if (level === 'critical' && previousLevel && previousLevel !== 'critical') {
    return nowMs - lastPulseMs >= 350;
  }
  return nowMs - lastPulseMs >= Math.max(250, cooldownMs);
}

export function assessRadarContactsWarningLevel(
  contacts: ReadonlyArray<{
    category?: string | null;
    securityOrClass?: string | null;
    matchedSignature?: string | null;
  }>
): 'normal' | 'elevated' | 'critical' {
  let hasElevated = false;
  for (const contact of contacts) {
    const category = (contact.category ?? '').toLowerCase();
    const sec = (contact.securityOrClass ?? '').toLowerCase();
    const sig = (contact.matchedSignature ?? '').toLowerCase();
    if (
      category === 'flock-alpr' ||
      category === 'axon-camera' ||
      category === 'drone-uas' ||
      sig.includes('flock') ||
      sig.includes('alpr') ||
      sig.includes('axon') ||
      sig.includes('remote id')
    ) {
      return 'critical';
    }
    if (sec.includes('open') || sec.includes('captive') || sec === 'unencrypted') {
      hasElevated = true;
    }
  }
  return hasElevated ? 'elevated' : 'normal';
}

let sharedAudioContext: AudioContextLike | null = null;
let autoUnlockBound = false;

export function getOrCreateSharedAudioContext(): AudioContextLike | null {
  if (sharedAudioContext) {
    return sharedAudioContext;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const win = window as unknown as {
      AudioContext?: new () => AudioContextLike;
      webkitAudioContext?: new () => AudioContextLike;
    };
    const AudioContextCtor = win.AudioContext || win.webkitAudioContext;
    if (!AudioContextCtor) return null;
    sharedAudioContext = new AudioContextCtor();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

export function unlockSoundEffectsAudio(): void {
  const ctx = getOrCreateSharedAudioContext();
  if (!ctx || typeof ctx.resume !== 'function') return;
  if (ctx.state === 'suspended') {
    try {
      const maybePromise = ctx.resume();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        void maybePromise.catch(() => {});
      }
    } catch {
      // Ignore autoplay lock errors
    }
  }
}

export function bindSoundAutoUnlock(): void {
  if (autoUnlockBound || typeof window === 'undefined') return;
  autoUnlockBound = true;
  const unlock = () => {
    const prefs = loadSoundPreferences();
    if (prefs.enabled) {
      unlockSoundEffectsAudio();
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function playSoundCue(
  cueId: SoundCueId,
  prefsOverride?: Partial<SoundEffectsPreferences>,
  runtime?: {
    ctx?: AudioContextLike | null;
    skipIfSuspended?: boolean;
  }
): SoundPlaybackResult {
  const preset = SOUND_CUE_PRESETS[cueId];
  const basePrefs = loadSoundPreferences();
  const prefs = normalizeSoundPreferences({ ...basePrefs, ...prefsOverride });

  if (!prefs.enabled) {
    return {
      played: false,
      cueId,
      category: preset.category,
      scheduledNotes: 0,
      reason: 'disabled',
    };
  }

  if (preset.category === 'radar-warning' && !prefs.radarWarningsEnabled) {
    return {
      played: false,
      cueId,
      category: preset.category,
      scheduledNotes: 0,
      reason: 'radar-warnings-disabled',
    };
  }

  const ctx = runtime && 'ctx' in runtime ? runtime.ctx ?? null : getOrCreateSharedAudioContext();
  if (!ctx) {
    return {
      played: false,
      cueId,
      category: preset.category,
      scheduledNotes: 0,
      reason: 'audio-context-unavailable',
    };
  }

  try {
    if (ctx.state === 'suspended') {
      if (runtime?.skipIfSuspended) {
        return {
          played: false,
          cueId,
          category: preset.category,
          scheduledNotes: 0,
          reason: 'context-suspended',
        };
      }
      if (typeof ctx.resume === 'function') {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {});
        }
      }
    }

    const baseTime = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    let scheduled = 0;

    for (const note of preset.notes) {
      const startAt = baseTime + Math.max(0, note.offsetSec);
      const dur = Math.max(0.03, note.durationSec);
      const endAt = startAt + dur;
      const peakGain = Math.max(0.005, Math.min(0.18, note.peakGain * prefs.volume));

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter =
        note.filterCutoffHz && typeof ctx.createBiquadFilter === 'function'
          ? ctx.createBiquadFilter()
          : null;

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freqHz, startAt);
      if (note.endFreqHz && note.endFreqHz !== note.freqHz) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.endFreqHz), endAt);
      }

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(peakGain, startAt + Math.min(0.015, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

      if (filter && note.filterCutoffHz) {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(note.filterCutoffHz, startAt);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect?.();
          filter?.disconnect?.();
          gain.disconnect?.();
        } catch {
          // Ignore teardown error
        }
      };

      osc.start(startAt);
      osc.stop(endAt + 0.02);
      scheduled += 1;
    }

    return {
      played: true,
      cueId,
      category: preset.category,
      scheduledNotes: scheduled,
    };
  } catch {
    return {
      played: false,
      cueId,
      category: preset.category,
      scheduledNotes: 0,
      reason: 'playback-error',
    };
  }
}
