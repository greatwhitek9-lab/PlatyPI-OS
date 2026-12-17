import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGotchiImageFilter,
  CYBERPUNK_LAYOUTS,
  CYBERPUNK_THEMES,
  DEFAULT_GOTCHI_APPEARANCES,
  getCyberpunkLayout,
  getCyberpunkTheme,
  GOTCHI_HAIR_STYLES,
  GOTCHI_HEADWEAR_OPTIONS,
  GOTCHI_SKIN_FINISHES,
  GOTCHI_SKIN_TONES,
  normalizeGotchiAppearances,
  normalizeThemePreferences,
} from './cyberpunkThemes';
import { COMPANION_PROFILES, GEAR_CATALOG } from '../data/seedData';

test('all companions have 6 evolution stages and Tier 1-3 modular gear across all 3 slots', () => {
  assert.equal(COMPANION_PROFILES.length, 8);
  for (const profile of COMPANION_PROFILES) {
    assert.equal(profile.evolutionStages.length, 6);
    assert.deepEqual(
      profile.evolutionStages.map((s) => s.stage),
      [1, 2, 3, 4, 5, 6]
    );
    const companionGear = GEAR_CATALOG.filter((g) => g.companionId === profile.id);
    for (const slot of ['head', 'rig', 'module'] as const) {
      const slotGear = companionGear.filter((g) => g.slot === slot);
      assert.ok(slotGear.some((g) => g.tier === 1), `${profile.id} ${slot} has tier 1`);
      assert.ok(slotGear.some((g) => g.tier === 2), `${profile.id} ${slot} has tier 2`);
      assert.ok(slotGear.some((g) => g.tier === 3), `${profile.id} ${slot} has tier 3`);
    }
  }
});

test('cyberpunk themes, layouts, and Gotchi appearance catalogs have rich variety and fallbacks', () => {
  assert.equal(CYBERPUNK_THEMES.length, 5);
  assert.equal(CYBERPUNK_LAYOUTS.length, 3);
  assert.equal(GOTCHI_SKIN_TONES.length, 6);
  assert.equal(GOTCHI_SKIN_FINISHES.length, 4);
  assert.equal(GOTCHI_HAIR_STYLES.length, 6);
  assert.equal(GOTCHI_HEADWEAR_OPTIONS.length, 6);

  assert.equal(getCyberpunkTheme('night-city').defaultLayout, 'left-rail');
  assert.equal(getCyberpunkTheme('unknown-id').id, 'outback-chrome');
  assert.equal(getCyberpunkLayout('tactical-hud').id, 'tactical-hud');
  assert.equal(getCyberpunkLayout('bogus').id, 'canopy');
});

test('normalizeThemePreferences and normalizeGotchiAppearances sanitize invalid persisted JSON', () => {
  assert.deepEqual(normalizeThemePreferences(null), {
    themeId: 'outback-chrome',
    layoutId: 'canopy',
  });
  assert.deepEqual(
    normalizeThemePreferences(JSON.stringify({ themeId: 'edgerunner-acid', layoutId: 'tactical-hud' })),
    { themeId: 'edgerunner-acid', layoutId: 'tactical-hud' }
  );
  assert.deepEqual(
    normalizeThemePreferences('{not valid json'),
    { themeId: 'outback-chrome', layoutId: 'canopy' }
  );

  const normalized = normalizeGotchiAppearances(
    JSON.stringify({
      platygotchi: {
        skinTone: 'chrome-cyan',
        skinFinish: 'holo-scan',
        hairStyle: 'neon-mohawk',
        headwear: 'cyber-akubra',
      },
      koalagotchi: {
        skinTone: 'invalid-tone',
        headwear: 'ar-visor',
      },
    })
  );

  assert.equal(normalized.platygotchi.skinTone, 'chrome-cyan');
  assert.equal(normalized.platygotchi.headwear, 'cyber-akubra');
  assert.equal(normalized.koalagotchi.skinTone, DEFAULT_GOTCHI_APPEARANCES.koalagotchi.skinTone);
  assert.equal(normalized.koalagotchi.headwear, 'ar-visor');
  assert.deepEqual(normalized.gatorgotchi, DEFAULT_GOTCHI_APPEARANCES.gatorgotchi);
  assert.deepEqual(normalized.dingogotchi, DEFAULT_GOTCHI_APPEARANCES.dingogotchi);
  assert.deepEqual(normalized.echidnagotchi, DEFAULT_GOTCHI_APPEARANCES.echidnagotchi);
  assert.deepEqual(normalized.wombatgotchi, DEFAULT_GOTCHI_APPEARANCES.wombatgotchi);
  assert.deepEqual(normalized.tassiegotchi, DEFAULT_GOTCHI_APPEARANCES.tassiegotchi);
});

test('buildGotchiImageFilter combines skin tone and finish filters cleanly', () => {
  assert.equal(buildGotchiImageFilter(DEFAULT_GOTCHI_APPEARANCES.platygotchi), 'none');

  const combined = buildGotchiImageFilter({
    skinTone: 'synth-violet',
    skinFinish: 'chrome',
    hairStyle: 'plasma-spikes',
    headwear: 'oni-horns',
  });
  assert.ok(combined.includes('hue-rotate(245deg)'));
  assert.ok(combined.includes('contrast(1.16)'));
});
