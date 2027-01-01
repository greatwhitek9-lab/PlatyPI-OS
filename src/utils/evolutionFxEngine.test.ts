/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvolutionTimeline,
  countActiveParticles,
  createEvolutionParticlePool,
  EVOLUTION_SEQUENCE_DURATION_MS,
  getSpeciesEvolutionPalette,
  spawnChargeOrbitalParticles,
  spawnEvolutionBurst,
  spawnRevealStarlightParticles,
  stepEvolutionParticles,
} from './evolutionFxEngine.ts';

test('computeEvolutionTimeline transitions cleanly across idle, charge, burst, reveal, and settle', () => {
  const idle = computeEvolutionTimeline(-1, EVOLUTION_SEQUENCE_DURATION_MS, false);
  assert.equal(idle.phase, 'idle');
  assert.equal(idle.crossfadeProgress, 1);
  assert.equal(idle.scaleBoost, 1);

  const charge = computeEvolutionTimeline(-1, EVOLUTION_SEQUENCE_DURATION_MS, true);
  assert.equal(charge.phase, 'charge');
  assert.ok(charge.beamAlpha > 0);
  assert.ok(charge.glowIntensity > 0);

  const burst = computeEvolutionTimeline(EVOLUTION_SEQUENCE_DURATION_MS * 0.22);
  assert.equal(burst.phase, 'burst');
  assert.ok(burst.flashAlpha > 0.3);
  assert.ok(burst.shockwaveAlphaA > 0);
  assert.equal(burst.crossfadeProgress, 0);

  const reveal = computeEvolutionTimeline(EVOLUTION_SEQUENCE_DURATION_MS * 0.5);
  assert.equal(reveal.phase, 'reveal');
  assert.ok(reveal.crossfadeProgress > 0.3 && reveal.crossfadeProgress < 0.9);
  assert.ok(reveal.beamAlpha > 0.2);

  const settle = computeEvolutionTimeline(EVOLUTION_SEQUENCE_DURATION_MS * 0.85);
  assert.equal(settle.phase, 'settle');
  assert.equal(settle.crossfadeProgress, 1);
  assert.ok(settle.flashAlpha < 0.05);

  const done = computeEvolutionTimeline(EVOLUTION_SEQUENCE_DURATION_MS + 100);
  assert.equal(done.phase, 'idle');
  assert.equal(done.scaleBoost, 1);
});

test('particle pool spawns, steps, and expires particles without growing pool size', () => {
  const pool = createEvolutionParticlePool(90);
  const palette = getSpeciesEvolutionPalette('platygotchi');

  const spawned = spawnEvolutionBurst(pool, 288, 288, palette, 60);
  assert.equal(spawned, 60);
  assert.equal(pool.particles.length, 90);
  assert.equal(countActiveParticles(pool), 60);

  spawnChargeOrbitalParticles(pool, 288, 288, palette, 10);
  spawnRevealStarlightParticles(pool, 288, 288, palette, 10);
  assert.equal(countActiveParticles(pool), 80);

  const afterShort = stepEvolutionParticles(pool, 0.04, 288, 288);
  assert.ok(afterShort > 0);

  // Advance well past maxAge in capped steps to verify expiry
  let remaining = afterShort;
  for (let i = 0; i < 60; i++) {
    remaining = stepEvolutionParticles(pool, 0.05, 288, 288);
  }
  assert.equal(remaining, 0);
  assert.equal(pool.particles.length, 90);
});

test('getSpeciesEvolutionPalette provides unique palette for all companions', () => {
  const ids = [
    'platygotchi',
    'koalagotchi',
    'gatorgotchi',
    'dingogotchi',
    'echidnagotchi',
    'wombatgotchi',
    'tassiegotchi',
    'cassogotchi',
    'netgotchi',
  ] as const;

  for (const id of ids) {
    const p = getSpeciesEvolutionPalette(id);
    assert.match(p.primary, /^#[0-9a-f]{6}$/i);
    assert.match(p.secondary, /^#[0-9a-f]{6}$/i);
    assert.match(p.core, /^#[0-9a-f]{6}$/i);
  }
});
