import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessRadarContactsWarningLevel,
  type AudioContextLike,
  DEFAULT_SOUND_PREFERENCES,
  loadSoundPreferences,
  normalizeSoundPreferences,
  PLATYPI_SOUND_PREFS_STORAGE_KEY,
  playSoundCue,
  RADAR_WARNING_COOLDOWN_MS,
  resolveCareActionCueId,
  resolveSkillCompletionCueId,
  saveSoundPreferences,
  shouldEmitRadarWarningPulse,
  SOUND_CUE_PRESETS,
} from './soundEffectsEngine';

function createMockAudioContext(state: AudioContextState = 'running') {
  const startedOscillators: Array<{
    type: OscillatorType;
    freqs: Array<{ freq: number; time: number }>;
    starts: number[];
    stops: number[];
  }> = [];
  let filtersCreated = 0;
  let resumeCalls = 0;

  const ctx: AudioContextLike = {
    state,
    currentTime: 10,
    destination: { kind: 'destination' },
    resume: async () => {
      resumeCalls += 1;
    },
    createBiquadFilter: () => {
      filtersCreated += 1;
      return {
        type: 'lowpass',
        frequency: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
        disconnect: () => {},
      };
    },
    createGain: () => ({
      gain: {
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
      disconnect: () => {},
    }),
    createOscillator: () => {
      const entry = {
        type: 'sine' as OscillatorType,
        freqs: [] as Array<{ freq: number; time: number }>,
        starts: [] as number[],
        stops: [] as number[],
      };
      startedOscillators.push(entry);
      return {
        get type() {
          return entry.type;
        },
        set type(val: OscillatorType) {
          entry.type = val;
        },
        frequency: {
          setValueAtTime: (freq: number, time: number) => {
            entry.freqs.push({ freq, time });
          },
          linearRampToValueAtTime: (freq: number, time: number) => {
            entry.freqs.push({ freq, time });
          },
          exponentialRampToValueAtTime: (freq: number, time: number) => {
            entry.freqs.push({ freq, time });
          },
        },
        connect: () => {},
        disconnect: () => {},
        start: (when = 0) => {
          entry.starts.push(when);
        },
        stop: (when = 0) => {
          entry.stops.push(when);
        },
        onended: null,
      };
    },
  };

  return {
    ctx,
    getStartedOscillators: () => startedOscillators,
    getFiltersCreated: () => filtersCreated,
    getResumeCalls: () => resumeCalls,
  };
}

test('normalizeSoundPreferences clamps volume and preserves defaults', () => {
  assert.deepEqual(normalizeSoundPreferences(null), DEFAULT_SOUND_PREFERENCES);
  assert.deepEqual(
    normalizeSoundPreferences({ enabled: false, volume: 4.5, radarWarningsEnabled: false }),
    { enabled: false, volume: 1, radarWarningsEnabled: false }
  );
  assert.deepEqual(normalizeSoundPreferences({ enabled: true, volume: 0.01 }), {
    enabled: true,
    volume: 0.1,
    radarWarningsEnabled: true,
  });
});

test('loadSoundPreferences and saveSoundPreferences round-trip via storage', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
  };

  assert.deepEqual(loadSoundPreferences(mockStorage), DEFAULT_SOUND_PREFERENCES);
  saveSoundPreferences({ enabled: false, volume: 0.42, radarWarningsEnabled: true }, mockStorage);
  assert.ok(store.has(PLATYPI_SOUND_PREFS_STORAGE_KEY));
  assert.deepEqual(loadSoundPreferences(mockStorage), {
    enabled: false,
    volume: 0.42,
    radarWarningsEnabled: true,
  });
});

test('resolveCareActionCueId and resolveSkillCompletionCueId map actions and grades cleanly', () => {
  assert.equal(resolveCareActionCueId('feed', true), 'care-feed');
  assert.equal(resolveCareActionCueId('play', true), 'care-play');
  assert.equal(resolveCareActionCueId('rest', true), 'care-rest');
  assert.equal(resolveCareActionCueId('feed', false), 'care-blocked');

  assert.equal(resolveSkillCompletionCueId('S', 'Mastered'), 'skill-complete-s');
  assert.equal(resolveSkillCompletionCueId('A', 'Completed'), 'skill-complete-a');
  assert.equal(resolveSkillCompletionCueId('A', 'Partial'), 'skill-complete-standard');
  assert.equal(resolveSkillCompletionCueId('B', 'Completed'), 'skill-complete-standard');
});

test('shouldEmitRadarWarningPulse enforces cooldown and allows immediate critical escalation', () => {
  assert.equal(shouldEmitRadarWarningPulse(0, RADAR_WARNING_COOLDOWN_MS, 'elevated'), true);
  assert.equal(
    shouldEmitRadarWarningPulse(10_000, 11_000, 'elevated', 'elevated'),
    false
  );
  // Escalating from elevated -> critical overrides standard 2.8s cooldown
  assert.equal(
    shouldEmitRadarWarningPulse(10_000, 10_500, 'critical', 'elevated'),
    true
  );
  // Critical -> critical still obeys full cooldown
  assert.equal(
    shouldEmitRadarWarningPulse(10_000, 11_500, 'critical', 'critical'),
    false
  );
});

test('assessRadarContactsWarningLevel classifies normal, open/captive elevated, and surveillance/drone critical contacts', () => {
  assert.equal(
    assessRadarContactsWarningLevel([
      { category: 'wifi-ap', securityOrClass: 'WPA3-SAE' },
      { category: 'ble-beacon', securityOrClass: 'BLE Peripheral' },
    ]),
    'normal'
  );
  assert.equal(
    assessRadarContactsWarningLevel([
      { category: 'wifi-ap', securityOrClass: 'Open / Captive Risk' },
    ]),
    'elevated'
  );
  assert.equal(
    assessRadarContactsWarningLevel([
      { category: 'wifi-ap', securityOrClass: 'Open' },
      { category: 'flock-alpr', securityOrClass: 'ALPR Camera' },
    ]),
    'critical'
  );
});

test('playSoundCue synthesizes oscillator envelopes for care, skill completion, and radar warning pulses', () => {
  const { ctx, getStartedOscillators, getFiltersCreated } = createMockAudioContext('running');

  const careRes = playSoundCue(
    'care-feed',
    { enabled: true, volume: 0.8 },
    { ctx }
  );
  assert.equal(careRes.played, true);
  assert.equal(careRes.category, 'companion-care');
  assert.equal(careRes.scheduledNotes, SOUND_CUE_PRESETS['care-feed'].notes.length);

  const skillRes = playSoundCue(
    'skill-complete-s',
    { enabled: true, volume: 0.8 },
    { ctx }
  );
  assert.equal(skillRes.played, true);
  assert.equal(skillRes.category, 'skill-completion');
  assert.equal(skillRes.scheduledNotes, SOUND_CUE_PRESETS['skill-complete-s'].notes.length);

  const radarRes = playSoundCue(
    'radar-warning-critical',
    { enabled: true, volume: 0.8, radarWarningsEnabled: true },
    { ctx }
  );
  assert.equal(radarRes.played, true);
  assert.equal(radarRes.category, 'radar-warning');
  assert.equal(radarRes.scheduledNotes, SOUND_CUE_PRESETS['radar-warning-critical'].notes.length);
  assert.ok(getFiltersCreated() >= 3);

  const totalExpected =
    SOUND_CUE_PRESETS['care-feed'].notes.length +
    SOUND_CUE_PRESETS['skill-complete-s'].notes.length +
    SOUND_CUE_PRESETS['radar-warning-critical'].notes.length;
  assert.equal(getStartedOscillators().length, totalExpected);
});

test('playSoundCue respects mute, radarWarningsEnabled, and suspended-context guard cleanly', () => {
  const { ctx, getResumeCalls } = createMockAudioContext('suspended');

  const disabledRes = playSoundCue('care-play', { enabled: false }, { ctx });
  assert.equal(disabledRes.played, false);
  assert.equal(disabledRes.reason, 'disabled');

  const radarMutedRes = playSoundCue(
    'radar-warning-critical',
    { enabled: true, radarWarningsEnabled: false },
    { ctx }
  );
  assert.equal(radarMutedRes.played, false);
  assert.equal(radarMutedRes.reason, 'radar-warnings-disabled');

  const suspendedSkipped = playSoundCue(
    'radar-warning-elevated',
    { enabled: true, radarWarningsEnabled: true },
    { ctx, skipIfSuspended: true }
  );
  assert.equal(suspendedSkipped.played, false);
  assert.equal(suspendedSkipped.reason, 'context-suspended');

  const resumedPlay = playSoundCue('care-pat', { enabled: true }, { ctx });
  assert.equal(resumedPlay.played, true);
  assert.equal(getResumeCalls(), 1);
});
