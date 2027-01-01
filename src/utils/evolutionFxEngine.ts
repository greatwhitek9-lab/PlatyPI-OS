/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure deterministic evolution FX timeline & pre-allocated particle pool engine
 * for the Gotchi 3D stage. Zero per-frame array allocations and zero external assets.
 */

import type { CompanionId } from '../data/seedData';

export type EvolutionPhase = 'idle' | 'charge' | 'burst' | 'reveal' | 'settle';

export type EvolutionParticleKind = 'spark' | 'ember' | 'orbital' | 'star';

export interface SpeciesEvolutionPalette {
  primary: string;
  secondary: string;
  core: string;
  glowRgba: string;
}

export interface EvolutionTimelineState {
  phase: EvolutionPhase;
  normalized: number;
  flashAlpha: number;
  beamAlpha: number;
  beamWidthRatio: number;
  shockwaveRadiusA: number;
  shockwaveAlphaA: number;
  shockwaveRadiusB: number;
  shockwaveAlphaB: number;
  /** 0 = previous stage portrait, 1 = new evolved portrait */
  crossfadeProgress: number;
  /** Normalized Y [1..0] of the luminous scanline reveal edge during morph */
  revealScanY: number;
  /** Multiplicative zoom spring offset (e.g., 1.0 -> 1.06 -> 1.0) */
  scaleBoost: number;
  /** Subtle normalized horizontal/vertical micro-shake during burst peak */
  shakeX: number;
  shakeY: number;
  /** Ambient stage aura boost [0..1] */
  glowIntensity: number;
}

export interface EvolutionParticle {
  active: boolean;
  kind: EvolutionParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  alpha: number;
  color: string;
  rotation: number;
  vRot: number;
  angle: number;
  orbitRadius: number;
  orbitSpeed: number;
}

export interface EvolutionParticlePool {
  particles: EvolutionParticle[];
  cursor: number;
  spawnCounter: number;
}

export const EVOLUTION_SEQUENCE_DURATION_MS = 2700;

export const SPECIES_EVOLUTION_PALETTES: Record<CompanionId, SpeciesEvolutionPalette> = {
  platygotchi: {
    primary: '#14B8A6',
    secondary: '#E65C2E',
    core: '#F0FDFA',
    glowRgba: 'rgba(20, 184, 166, 0.45)',
  },
  koalagotchi: {
    primary: '#38BDF8',
    secondary: '#A5F3FC',
    core: '#F0F9FF',
    glowRgba: 'rgba(56, 189, 248, 0.45)',
  },
  gatorgotchi: {
    primary: '#F59E0B',
    secondary: '#10B981',
    core: '#FFFBEB',
    glowRgba: 'rgba(245, 158, 11, 0.45)',
  },
  dingogotchi: {
    primary: '#E65C2E',
    secondary: '#FBBF24',
    core: '#FFF7ED',
    glowRgba: 'rgba(230, 92, 46, 0.48)',
  },
  echidnagotchi: {
    primary: '#06B6D4',
    secondary: '#818CF8',
    core: '#ECFEFF',
    glowRgba: 'rgba(6, 182, 212, 0.45)',
  },
  wombatgotchi: {
    primary: '#2DD4BF',
    secondary: '#F59E0B',
    core: '#F0FDFA',
    glowRgba: 'rgba(45, 212, 191, 0.45)',
  },
  tassiegotchi: {
    primary: '#F59E0B',
    secondary: '#F43F5E',
    core: '#FFFBEB',
    glowRgba: 'rgba(245, 158, 11, 0.45)',
  },
  cassogotchi: {
    primary: '#0284C7',
    secondary: '#38BDF8',
    core: '#F0F9FF',
    glowRgba: 'rgba(2, 132, 199, 0.48)',
  },
  netgotchi: {
    primary: '#0284C7',
    secondary: '#14B8A6',
    core: '#F0F9FF',
    glowRgba: 'rgba(2, 132, 199, 0.48)',
  },
};

export function getSpeciesEvolutionPalette(companionId: CompanionId): SpeciesEvolutionPalette {
  return SPECIES_EVOLUTION_PALETTES[companionId] ?? SPECIES_EVOLUTION_PALETTES.platygotchi;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** Deterministic fast pseudo-random generator [0..1) so tests stay repeatable. */
function hashRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function computeEvolutionTimeline(
  elapsedMs: number,
  durationMs: number = EVOLUTION_SEQUENCE_DURATION_MS,
  trialCharging: boolean = false
): EvolutionTimelineState {
  if (elapsedMs < 0 || durationMs <= 0 || elapsedMs >= durationMs) {
    return {
      phase: trialCharging ? 'charge' : 'idle',
      normalized: 0,
      flashAlpha: 0,
      beamAlpha: trialCharging ? 0.16 : 0,
      beamWidthRatio: trialCharging ? 0.34 : 0,
      shockwaveRadiusA: 0,
      shockwaveAlphaA: 0,
      shockwaveRadiusB: 0,
      shockwaveAlphaB: 0,
      crossfadeProgress: 1,
      revealScanY: -0.2,
      scaleBoost: 1,
      shakeX: 0,
      shakeY: 0,
      glowIntensity: trialCharging ? 0.42 : 0,
    };
  }

  const n = clamp01(elapsedMs / durationMs);
  const phase: EvolutionPhase = n < 0.35 ? 'burst' : n < 0.72 ? 'reveal' : 'settle';

  // Peak radiant flash near burst/reveal boundary (0.28 -> 0.56)
  const flashRise = smoothstep(0.06, 0.31, n);
  const flashFall = 1 - smoothstep(0.31, 0.58, n);
  const flashAlpha = flashRise * flashFall * 0.88;

  // Vertical ascension pillar beam
  const beamRise = smoothstep(0.0, 0.24, n);
  const beamFall = 1 - smoothstep(0.54, 0.96, n);
  const beamAlpha = beamRise * beamFall * 0.56;
  const beamWidthRatio = 0.24 + 0.38 * easeOutCubic(clamp01(n / 0.55));

  // Dual expanding concentric shockwave rings
  const ringAT = clamp01(n / 0.55);
  const shockwaveRadiusA = 0.08 + easeOutCubic(ringAT) * 0.62;
  const shockwaveAlphaA = (1 - smoothstep(0.18, 1, ringAT)) * smoothstep(0.0, 0.08, ringAT) * 0.85;

  const ringBT = clamp01((n - 0.16) / 0.62);
  const shockwaveRadiusB = ringBT > 0 ? 0.06 + easeOutCubic(ringBT) * 0.72 : 0;
  const shockwaveAlphaB =
    ringBT > 0 ? (1 - smoothstep(0.12, 1, ringBT)) * smoothstep(0.0, 0.09, ringBT) * 0.68 : 0;

  // Smooth morph/crossfade from previous portrait -> evolved portrait with rising luminous wipe
  const crossfadeProgress = smoothstep(0.24, 0.66, n);
  const revealScanY = 1.08 - crossfadeProgress * 1.16;

  // Spring-like scale punch & damped settle (anticipation dip -> heroic pop -> calm 1.0)
  let scaleBoost = 1;
  if (n < 0.16) {
    scaleBoost = 1 - 0.03 * Math.sin((n / 0.16) * Math.PI * 0.5);
  } else if (n < 0.44) {
    const u = (n - 0.16) / 0.28;
    scaleBoost = 0.97 + 0.095 * easeOutCubic(u);
  } else {
    const u = (n - 0.44) / 0.56;
    scaleBoost = 1 + 0.065 * Math.exp(-u * 4.5) * Math.cos(u * Math.PI * 2.2);
  }

  // Gentle damped micro-tremor during high-energy burst peak only
  const shakeEnv = smoothstep(0.05, 0.2, n) * (1 - smoothstep(0.24, 0.5, n));
  const shakeX = Math.sin(elapsedMs * 0.085) * 0.0085 * shakeEnv;
  const shakeY = Math.cos(elapsedMs * 0.11) * 0.006 * shakeEnv;

  const glowIntensity = smoothstep(0.0, 0.25, n) * (1 - smoothstep(0.62, 1.0, n));

  return {
    phase,
    normalized: n,
    flashAlpha,
    beamAlpha,
    beamWidthRatio,
    shockwaveRadiusA,
    shockwaveAlphaA,
    shockwaveRadiusB,
    shockwaveAlphaB,
    crossfadeProgress,
    revealScanY,
    scaleBoost,
    shakeX,
    shakeY,
    glowIntensity,
  };
}

export function createEvolutionParticlePool(maxCount: number = 140): EvolutionParticlePool {
  const safeMax = Math.max(24, Math.min(240, Math.round(maxCount)));
  const particles: EvolutionParticle[] = Array.from({ length: safeMax }, () => ({
    active: false,
    kind: 'ember',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2,
    age: 0,
    maxAge: 1,
    alpha: 0,
    color: '#FFFFFF',
    rotation: 0,
    vRot: 0,
    angle: 0,
    orbitRadius: 0,
    orbitSpeed: 0,
  }));
  return { particles, cursor: 0, spawnCounter: 0 };
}

function allocParticle(pool: EvolutionParticlePool): EvolutionParticle {
  const len = pool.particles.length;
  for (let i = 0; i < len; i++) {
    const idx = (pool.cursor + i) % len;
    if (!pool.particles[idx].active) {
      pool.cursor = (idx + 1) % len;
      return pool.particles[idx];
    }
  }
  const slot = pool.particles[pool.cursor];
  pool.cursor = (pool.cursor + 1) % len;
  return slot;
}

export function spawnEvolutionBurst(
  pool: EvolutionParticlePool,
  cx: number,
  cy: number,
  palette: SpeciesEvolutionPalette,
  count: number = 76
): number {
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const seed = ++pool.spawnCounter;
    const p = allocParticle(pool);
    const r1 = hashRand(seed);
    const r2 = hashRand(seed + 17.3);
    const r3 = hashRand(seed + 41.9);
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + (r1 - 0.5) * 0.45;
    const kind: EvolutionParticleKind =
      i % 5 === 0 ? 'star' : i % 3 === 0 ? 'ember' : 'spark';
    const speed =
      kind === 'spark'
        ? 190 + r2 * 300
        : kind === 'star'
        ? 95 + r2 * 175
        : 60 + r2 * 150;

    p.active = true;
    p.kind = kind;
    p.x = cx + Math.cos(angle) * (8 + r3 * 24);
    p.y = cy + Math.sin(angle) * (8 + r3 * 24);
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - (kind === 'ember' ? 65 : 22);
    p.size = kind === 'star' ? 5 + r3 * 5 : kind === 'ember' ? 3.2 + r3 * 4 : 2 + r3 * 2.5;
    p.age = 0;
    p.maxAge = kind === 'spark' ? 0.55 + r2 * 0.55 : kind === 'star' ? 1.15 + r2 * 0.85 : 1.0 + r2 * 0.9;
    p.alpha = 1;
    p.color = r3 > 0.72 ? palette.core : r3 > 0.35 ? palette.primary : palette.secondary;
    p.rotation = r1 * Math.PI * 2;
    p.vRot = (r2 - 0.5) * 5.2;
    p.angle = angle;
    p.orbitRadius = 35 + r3 * 130;
    p.orbitSpeed = (r1 > 0.5 ? 1 : -1) * (1.2 + r2 * 1.4);
    spawned += 1;
  }
  return spawned;
}

export function spawnChargeOrbitalParticles(
  pool: EvolutionParticlePool,
  cx: number,
  cy: number,
  palette: SpeciesEvolutionPalette,
  count: number = 3
): number {
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const seed = ++pool.spawnCounter;
    const p = allocParticle(pool);
    const r1 = hashRand(seed);
    const r2 = hashRand(seed + 11.7);
    const r3 = hashRand(seed + 29.1);
    const angle = r1 * Math.PI * 2;
    const radius = 155 + r2 * 85;
    const isOrbital = r3 > 0.32;

    p.active = true;
    p.kind = isOrbital ? 'orbital' : 'ember';
    p.x = isOrbital ? cx + Math.cos(angle) * radius : cx + (r1 - 0.5) * 260;
    p.y = isOrbital ? cy + 85 + Math.sin(angle) * 28 : cy + 160 + r2 * 30;
    p.vx = isOrbital ? 0 : (r2 - 0.5) * 22;
    p.vy = isOrbital ? -(55 + r2 * 55) : -(75 + r3 * 65);
    p.size = isOrbital ? 2.4 + r3 * 2.2 : 2.2 + r2 * 2.6;
    p.age = 0;
    p.maxAge = 1.15 + r2 * 0.7;
    p.alpha = 0.9;
    p.color = r3 > 0.7 ? palette.core : r3 > 0.35 ? palette.primary : palette.secondary;
    p.rotation = angle;
    p.vRot = 2.4;
    p.angle = angle;
    p.orbitRadius = radius;
    p.orbitSpeed = (r1 > 0.5 ? 1 : -1) * (1.8 + r2 * 1.4);
    spawned += 1;
  }
  return spawned;
}

export function spawnRevealStarlightParticles(
  pool: EvolutionParticlePool,
  cx: number,
  cy: number,
  palette: SpeciesEvolutionPalette,
  count: number = 4
): number {
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const seed = ++pool.spawnCounter;
    const p = allocParticle(pool);
    const r1 = hashRand(seed);
    const r2 = hashRand(seed + 7.1);
    const r3 = hashRand(seed + 31.4);
    const isStar = i % 2 === 0;

    p.active = true;
    p.kind = isStar ? 'star' : 'ember';
    p.x = cx + (r1 - 0.5) * 340;
    p.y = cy + (r2 - 0.5) * 260;
    p.vx = (r3 - 0.5) * 34;
    p.vy = -(45 + r2 * 80);
    p.size = isStar ? 4.5 + r3 * 4.5 : 2.5 + r2 * 2.5;
    p.age = 0;
    p.maxAge = 0.85 + r2 * 0.65;
    p.alpha = 0.95;
    p.color = r3 > 0.55 ? palette.core : palette.primary;
    p.rotation = r1 * Math.PI;
    p.vRot = (r2 - 0.5) * 3.8;
    p.angle = r1 * Math.PI * 2;
    p.orbitRadius = 0;
    p.orbitSpeed = 0;
    spawned += 1;
  }
  return spawned;
}

export function stepEvolutionParticles(
  pool: EvolutionParticlePool,
  dtSec: number,
  cx: number,
  cy: number
): number {
  const dt = Math.max(0, Math.min(0.05, dtSec));
  let activeCount = 0;

  for (let i = 0; i < pool.particles.length; i++) {
    const p = pool.particles[i];
    if (!p.active) continue;

    p.age += dt;
    if (p.age >= p.maxAge) {
      p.active = false;
      p.alpha = 0;
      continue;
    }

    const life = p.age / p.maxAge;
    if (p.kind === 'orbital') {
      p.angle += p.orbitSpeed * dt;
      p.orbitRadius = Math.max(24, p.orbitRadius * Math.exp(-0.9 * dt));
      p.x = cx + Math.cos(p.angle) * p.orbitRadius;
      p.y += p.vy * dt;
      p.alpha = smoothstep(0, 0.2, life) * (1 - smoothstep(0.65, 1, life));
    } else if (p.kind === 'spark') {
      const drag = Math.exp(-3.1 * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + 110 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - smoothstep(0.25, 1, life);
    } else if (p.kind === 'ember') {
      const drag = Math.exp(-1.4 * dt);
      p.vx = p.vx * drag + Math.sin(p.age * 5.2 + p.angle) * 28 * dt;
      p.vy = p.vy * drag - 52 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = smoothstep(0, 0.14, life) * (1 - smoothstep(0.48, 1, life));
    } else {
      // star
      const drag = Math.exp(-1.8 * dt);
      p.vx *= drag;
      p.vy = p.vy * drag - 26 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      const twinkle = 0.65 + 0.35 * Math.sin(p.age * 16 + p.angle);
      p.alpha = smoothstep(0, 0.15, life) * (1 - smoothstep(0.55, 1, life)) * twinkle;
    }

    activeCount += 1;
  }

  return activeCount;
}

export function countActiveParticles(pool: EvolutionParticlePool): number {
  let n = 0;
  for (let i = 0; i < pool.particles.length; i++) {
    if (pool.particles[i].active) n += 1;
  }
  return n;
}
