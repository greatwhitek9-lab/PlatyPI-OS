/**
 * Dynamic Gotchi Avatar State & Pi 5 Performance Pacing Engine
 *
 * Pure state machine mapping live Gotchi vitals, mood, active motion action,
 * evolution stage, and Raspberry Pi 5 thermal/CPU telemetry to dynamic avatar
 * visual parameters (expression, progress ring, eye cue, breathing cadence,
 * and adaptive frame-rate budget).
 */

import type { CompanionId, CompanionMood, EvolutionStageNumber } from '../data/seedData';
import type { LivingActionState } from './livingGotchiMotion';
import {
  PI5_RUNTIME_PROFILES,
  type Pi5RuntimeProfileId,
} from './pi5StandaloneFramework';

export type DynamicAvatarExpression =
  | 'thriving'
  | 'focused'
  | 'happy'
  | 'curious'
  | 'tired'
  | 'alert'
  | 'scanning'
  | 'evolving';

export type DynamicAvatarEyeState =
  | 'bright'
  | 'happy-arc'
  | 'visor-scan'
  | 'sleepy'
  | 'wide-alert';

export interface DynamicAvatarInput {
  companionId: CompanionId;
  mood: CompanionMood;
  action: LivingActionState;
  energy: number;
  happiness: number;
  bond: number;
  stage: EvolutionStageNumber;
  xp: number;
  nextStageMinXp: number | null;
  currentStageMinXp: number;
  cpuTempC?: number | null;
  profileId?: Pi5RuntimeProfileId;
}

export interface DynamicAvatarState {
  companionId: CompanionId;
  expression: DynamicAvatarExpression;
  expressionLabel: string;
  eyeState: DynamicAvatarEyeState;
  speciesColor: string;
  ringColor: string;
  xpProgressPercent: number;
  breathDurationSec: number;
  statusLine: string;
  thermalAlert: boolean;
}

export interface Pi5AvatarRenderBudget {
  targetFps: number;
  minFrameMs: number;
  thermalThrottled: boolean;
  label: string;
}

export const SPECIES_ACCENT_HEX: Record<CompanionId, string> = {
  platygotchi: '#14B8A6',
  koalagotchi: '#38BDF8',
  gatorgotchi: '#E65C2E',
  dingogotchi: '#F59E0B',
  echidnagotchi: '#A78BFA',
  wombatgotchi: '#34D399',
  tassiegotchi: '#F59E0B',
  cassogotchi: '#0284C7',
  netgotchi: '#0284C7',
};

export function computePi5AvatarBudget(
  profileId: Pi5RuntimeProfileId,
  cpuTempC: number | null,
  reducedMotion: boolean
): Pi5AvatarRenderBudget {
  if (reducedMotion) {
    return {
      targetFps: 10,
      minFrameMs: 100,
      thermalThrottled: false,
      label: 'Reduced Motion · Static Keyframes',
    };
  }
  const spec = PI5_RUNTIME_PROFILES[profileId] ?? PI5_RUNTIME_PROFILES.balanced;
  const thermalThrottled = cpuTempC !== null && cpuTempC >= 76;
  const targetFps = thermalThrottled ? Math.min(15, spec.avatarFpsCap) : spec.avatarFpsCap;
  return {
    targetFps,
    minFrameMs: Math.max(16, Math.round(1000 / targetFps)),
    thermalThrottled,
    label: thermalThrottled
      ? `Thermal Guard · ${targetFps} FPS (${cpuTempC?.toFixed(0)}°C)`
      : `${spec.shortLabel}`,
  };
}

export function deriveDynamicGotchiAvatarState(input: DynamicAvatarInput): DynamicAvatarState {
  const speciesColor = SPECIES_ACCENT_HEX[input.companionId] ?? '#14B8A6';
  const thermalAlert = input.cpuTempC !== null && input.cpuTempC !== undefined && input.cpuTempC >= 76;

  // Compute XP progress toward next stage (0-100%)
  let xpProgressPercent = 100;
  if (input.nextStageMinXp !== null && input.nextStageMinXp > input.currentStageMinXp) {
    const span = input.nextStageMinXp - input.currentStageMinXp;
    const gained = Math.max(0, input.xp - input.currentStageMinXp);
    xpProgressPercent = Math.min(100, Math.max(4, Math.round((gained / span) * 100)));
  }

  let expression: DynamicAvatarExpression = 'focused';
  let expressionLabel = 'Focused';
  let eyeState: DynamicAvatarEyeState = 'bright';
  let ringColor = speciesColor;
  let statusLine = `Stage ${input.stage} · Ready`;

  if (input.action === 'evolve') {
    expression = 'evolving';
    expressionLabel = 'Evolving';
    eyeState = 'wide-alert';
    ringColor = '#F59E0B';
    statusLine = `Stage ${input.stage} Evolution Surge`;
  } else if (input.action === 'roar') {
    expression = 'alert';
    expressionLabel = 'Roaring';
    eyeState = 'wide-alert';
    ringColor = '#F59E0B';
    statusLine = 'Sonic Challenge Roar';
  } else if (input.action === 'yawn') {
    expression = 'tired';
    expressionLabel = 'Yawning';
    eyeState = 'sleepy';
    ringColor = '#93C5FD';
    statusLine = 'Stretching & Catching a Yawn';
  } else if (input.action === 'walk') {
    expression = 'curious';
    expressionLabel = 'Roaming';
    eyeState = 'bright';
    ringColor = speciesColor;
    statusLine = 'Exploring the Open Arena';
  } else if (input.action === 'skill') {
    expression = 'scanning';
    expressionLabel = 'Scanning';
    eyeState = 'visor-scan';
    ringColor = '#38BDF8';
    statusLine = 'Active Field Operation';
  } else if (input.action === 'pet' || input.action === 'feed' || input.action === 'play') {
    expression = 'happy';
    expressionLabel = input.action === 'play' ? 'Sparring' : 'Delighted';
    eyeState = 'happy-arc';
    ringColor = '#4ADE80';
    statusLine =
      input.action === 'feed'
        ? 'Snack Boost Active'
        : input.action === 'play'
          ? 'Play & Spar Drill'
          : 'Bonded & Happy';
  } else if (input.action === 'rest') {
    expression = 'tired';
    expressionLabel = 'Resting';
    eyeState = 'sleepy';
    ringColor = '#93C5FD';
    statusLine = 'Recharging Stamina';
  } else if (thermalAlert) {
    expression = 'alert';
    expressionLabel = 'Pi 5 Warm';
    eyeState = 'wide-alert';
    ringColor = '#F59E0B';
    statusLine = `Thermal Guard (${input.cpuTempC?.toFixed(0)}°C)`;
  } else if (input.mood === 'sleepy' || input.energy < 35) {
    expression = 'tired';
    expressionLabel = 'Low Energy';
    eyeState = 'sleepy';
    ringColor = '#94A3B8';
    statusLine = `Energy ${input.energy}% · Needs Rest`;
  } else if (input.mood === 'energized') {
    expression = 'thriving';
    expressionLabel = 'Energized';
    eyeState = 'happy-arc';
    ringColor = speciesColor;
    statusLine = `Peak Form · Bond ${input.bond}%`;
  } else if (input.mood === 'happy' && input.bond >= 60) {
    expression = 'thriving';
    expressionLabel = 'Thriving';
    eyeState = 'happy-arc';
    ringColor = speciesColor;
    statusLine = `Bonded · Bond ${input.bond}%`;
  } else if (input.mood === 'happy') {
    expression = 'happy';
    expressionLabel = 'Happy';
    eyeState = 'happy-arc';
    ringColor = speciesColor;
    statusLine = `Stage ${input.stage} · Upbeat`;
  } else if (input.mood === 'idle') {
    expression = 'curious';
    expressionLabel = 'Curious';
    eyeState = 'bright';
    ringColor = speciesColor;
    statusLine = `Exploring · Stage ${input.stage}`;
  }

  // Smooth breathing cadence tuned to energy & Pi 5 profile
  const baseBreath =
    expression === 'tired'
      ? 4.4
      : expression === 'scanning' || expression === 'evolving'
        ? 1.9
        : expression === 'happy' || expression === 'thriving'
          ? 2.7
          : 3.3;
  const profileSlowdown = input.profileId === 'eco' ? 1.25 : 1.0;

  return {
    companionId: input.companionId,
    expression,
    expressionLabel,
    eyeState,
    speciesColor,
    ringColor,
    xpProgressPercent,
    breathDurationSec: Number((baseBreath * profileSlowdown).toFixed(2)),
    statusLine,
    thermalAlert,
  };
}
