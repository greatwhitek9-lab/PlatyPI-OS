import type {
  CompanionId,
  CompanionMood,
  CompanionProfile,
  CompanionSkill,
  EvolutionStageInfo,
  EvolutionStageNumber,
} from '../data/seedData.ts';

export interface CompanionVitals {
  energy: number; // 0-100
  happiness: number; // 0-100
  bond: number; // 0-100
}

export type CareActionType = 'feed' | 'play' | 'rest';

export interface SkillPerformanceProfile {
  executionTimeMs: number;
  accuracyPercent: number;
  successRatePercent: number;
  speedMultiplier: number;
}

export interface SkillRunRecord {
  id: string;
  companionId: CompanionId;
  skillId: string;
  skillName: string;
  stage: number;
  stageTitle: string;
  executionTimeMs: number;
  accuracyPercent: number;
  successRatePercent: number;
  outcome: 'Mastered' | 'Success' | 'Partial';
  outputSummary: string;
  timestamp: string;
  xpEarned: number;
  wasRepeatedSkill?: boolean;
}

export interface ActionEligibility {
  allowed: boolean;
  remainingMs: number;
  reason?: string;
}

export interface EvolutionGateCheck {
  id: 'xp' | 'bond' | 'skills' | 'gear';
  label: string;
  current: number;
  required: number;
  met: boolean;
}

export interface EvolutionReadiness {
  nextStage: EvolutionStageInfo | null;
  canEvolve: boolean;
  checks: EvolutionGateCheck[];
}

export const ACTION_COOLDOWN_MS = {
  feed: 30_000,
  play: 45_000,
  rest: 40_000,
  skill: 20_000,
  labRepeat: 30_000,
} as const;

export const INITIAL_VITALS: Record<CompanionId, CompanionVitals> = {
  platygotchi: { energy: 80, happiness: 76, bond: 35 },
  koalagotchi: { energy: 76, happiness: 80, bond: 32 },
  gatorgotchi: { energy: 84, happiness: 72, bond: 38 },
  dingogotchi: { energy: 82, happiness: 78, bond: 34 },
  echidnagotchi: { energy: 78, happiness: 75, bond: 36 },
  wombatgotchi: { energy: 86, happiness: 74, bond: 36 },
  tassiegotchi: { energy: 85, happiness: 78, bond: 38 },
  cassogotchi: { energy: 83, happiness: 77, bond: 36 },
  netgotchi: { energy: 83, happiness: 77, bond: 36 },
};

export const INITIAL_UNLOCKED_STAGES: Record<CompanionId, EvolutionStageNumber> = {
  platygotchi: 1,
  koalagotchi: 1,
  gatorgotchi: 1,
  dingogotchi: 1,
  echidnagotchi: 1,
  wombatgotchi: 1,
  tassiegotchi: 1,
  cassogotchi: 1,
  netgotchi: 1,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getCareCooldownKey(companionId: CompanionId, action: CareActionType): string {
  return `${companionId}:care:${action}`;
}

export function getSkillCooldownKey(companionId: CompanionId, skillId: string): string {
  return `${companionId}:skill:${skillId}`;
}

export function getRemainingCooldownMs(
  cooldowns: Record<string, number>,
  key: string,
  nowMs: number = Date.now()
): number {
  const expiresAt = cooldowns[key] ?? 0;
  return Math.max(0, expiresAt - nowMs);
}

export function deriveCompanionMood(vitals: CompanionVitals): CompanionMood {
  if (vitals.energy < 25) return 'sleepy';
  if (vitals.happiness >= 88 && vitals.energy >= 70) return 'energized';
  if (vitals.happiness >= 72) return 'happy';
  if (vitals.bond >= 60) return 'focused';
  return 'idle';
}

export function checkCareEligibility(params: {
  companionId: CompanionId;
  vitals: CompanionVitals;
  action: CareActionType;
  cooldowns: Record<string, number>;
  nowMs?: number;
}): ActionEligibility {
  const nowMs = params.nowMs ?? Date.now();
  const key = getCareCooldownKey(params.companionId, params.action);
  const remainingMs = getRemainingCooldownMs(params.cooldowns, key, nowMs);

  if (remainingMs > 0) {
    const secs = Math.ceil(remainingMs / 1000);
    return {
      allowed: false,
      remainingMs,
      reason: `Cooldown active (${secs}s remaining).`,
    };
  }

  if (params.action === 'feed' && params.vitals.energy >= 92 && params.vitals.happiness >= 94) {
    return {
      allowed: false,
      remainingMs: 0,
      reason: 'Already full — run a skill or spar before feeding again.',
    };
  }

  if (params.action === 'play' && params.vitals.energy < 25) {
    return {
      allowed: false,
      remainingMs: 0,
      reason: 'Too tired to spar — feed or rest to recover energy above 25%.',
    };
  }

  if (params.action === 'rest' && params.vitals.energy >= 85) {
    return {
      allowed: false,
      remainingMs: 0,
      reason: 'Well rested — rest unlocks once energy drops below 85%.',
    };
  }

  return { allowed: true, remainingMs: 0 };
}

export function applyCareAction(
  vitals: CompanionVitals,
  action: CareActionType
): { nextVitals: CompanionVitals; xpReward: number; summary: string; cooldownMs: number } {
  if (action === 'feed') {
    const xpReward = vitals.energy >= 75 ? 4 : 8;
    return {
      nextVitals: {
        energy: clamp(vitals.energy + 22, 0, 100),
        happiness: clamp(vitals.happiness + 8, 0, 100),
        bond: clamp(vitals.bond + 4, 0, 100),
      },
      xpReward,
      cooldownMs: ACTION_COOLDOWN_MS.feed,
      summary: `+22 Energy · +8 Happiness · +4 Bond · +${xpReward} XP`,
    };
  }

  if (action === 'play') {
    return {
      nextVitals: {
        energy: clamp(vitals.energy - 14, 0, 100),
        happiness: clamp(vitals.happiness + 16, 0, 100),
        bond: clamp(vitals.bond + 8, 0, 100),
      },
      xpReward: 14,
      cooldownMs: ACTION_COOLDOWN_MS.play,
      summary: `-14 Energy · +16 Happiness · +8 Bond · +14 XP`,
    };
  }

  return {
    nextVitals: {
      energy: clamp(vitals.energy + 32, 0, 100),
      happiness: clamp(vitals.happiness + 5, 0, 100),
      bond: clamp(vitals.bond + 2, 0, 100),
    },
    xpReward: 5,
    cooldownMs: ACTION_COOLDOWN_MS.rest,
    summary: `+32 Energy · +5 Happiness · +2 Bond · +5 XP`,
  };
}

/**
 * Evaluates one-time or cooldown-throttled lab rewards so users cannot
 * repeatedly toggle checklists or spam sample/audio/template buttons for endless XP.
 */
export function evaluateLabXpReward(params: {
  rewardKey: string;
  baseXp: number;
  mode: 'one-time' | 'cooldown';
  cooldownMs?: number;
  rewardedKeys: string[];
  cooldowns: Record<string, number>;
  nowMs?: number;
}): {
  grantedXp: number;
  blockedReason?: string;
  nextRewardedKeys: string[];
  nextCooldowns: Record<string, number>;
} {
  const nowMs = params.nowMs ?? Date.now();

  if (params.mode === 'one-time') {
    if (params.rewardedKeys.includes(params.rewardKey)) {
      return {
        grantedXp: 0,
        blockedReason: 'XP already claimed for this item.',
        nextRewardedKeys: params.rewardedKeys,
        nextCooldowns: params.cooldowns,
      };
    }
    return {
      grantedXp: params.baseXp,
      nextRewardedKeys: [...params.rewardedKeys, params.rewardKey],
      nextCooldowns: params.cooldowns,
    };
  }

  const remainingMs = getRemainingCooldownMs(params.cooldowns, params.rewardKey, nowMs);
  if (remainingMs > 0) {
    const secs = Math.ceil(remainingMs / 1000);
    return {
      grantedXp: 0,
      blockedReason: `Lab XP throttled (${secs}s cooldown).`,
      nextRewardedKeys: params.rewardedKeys,
      nextCooldowns: params.cooldowns,
    };
  }

  return {
    grantedXp: params.baseXp,
    nextRewardedKeys: params.rewardedKeys,
    nextCooldowns: {
      ...params.cooldowns,
      [params.rewardKey]: nowMs + (params.cooldownMs ?? ACTION_COOLDOWN_MS.labRepeat),
    },
  };
}

/**
 * Checks whether a companion has genuinely earned the next evolution stage
 * across XP, Tamagotchi Bond, Successful Skill Runs, and Tier 2 Gear upgrades.
 */
export function evaluateEvolutionReadiness(params: {
  profile: CompanionProfile;
  currentStage: EvolutionStageNumber;
  xp: number;
  bond: number;
  successfulSkillRuns: number;
  equippedTier2GearCount: number;
}): EvolutionReadiness {
  const nextStage =
    params.profile.evolutionStages.find((s) => s.stage === params.currentStage + 1) ?? null;

  if (!nextStage) {
    return { nextStage: null, canEvolve: false, checks: [] };
  }

  const checks: EvolutionGateCheck[] = [
    {
      id: 'xp',
      label: 'Earned XP',
      current: Math.floor(params.xp),
      required: nextStage.minXp,
      met: params.xp >= nextStage.minXp,
    },
    {
      id: 'bond',
      label: 'Companion Bond',
      current: Math.floor(params.bond),
      required: nextStage.minBond,
      met: params.bond >= nextStage.minBond,
    },
    {
      id: 'skills',
      label: 'Skill Drills Passed',
      current: params.successfulSkillRuns,
      required: nextStage.minSuccessfulSkills,
      met: params.successfulSkillRuns >= nextStage.minSuccessfulSkills,
    },
  ];

  if (nextStage.minTier2Gear > 0) {
    checks.push({
      id: 'gear',
      label: 'Tier 2 Gear Equipped',
      current: params.equippedTier2GearCount,
      required: nextStage.minTier2Gear,
      met: params.equippedTier2GearCount >= nextStage.minTier2Gear,
    });
  }

  return {
    nextStage,
    canEvolve: checks.every((c) => c.met),
    checks,
  };
}

/**
 * Computes deterministic speed, accuracy, and success rate for a skill
 * based on Evolution Stage (1..4), Power Rating (from stats & gear),
 * and Tamagotchi Vitals (energy, happiness, bond).
 * Higher evolution (especially Stage 4 Aussie Kaiju) yields dramatic
 * improvements in speed, precision, and reliability.
 */
export function computeSkillPerformance(params: {
  skill: CompanionSkill;
  stage: EvolutionStageNumber;
  powerRating: number;
  vitals: CompanionVitals;
}): SkillPerformanceProfile {
  const { skill, stage, powerRating, vitals } = params;

  const stageSpeedFactor: Record<EvolutionStageNumber, number> = {
    1: 1.0,
    2: 0.78,
    3: 0.60,
    4: 0.44,
    5: 0.28,
    6: 0.19,
  };

  const gearSpeedReduction = Math.min(0.18, Math.max(0, (powerRating - 160) * 0.0009));
  const fatiguePenalty = vitals.energy < 25 ? 1.25 : 1.0;

  const executionTimeMs = Math.round(
    Math.max(
      180,
      skill.baseDurationMs * Math.max(0.11, stageSpeedFactor[stage] - gearSpeedReduction) * fatiguePenalty
    )
  );

  const stageBaseAccuracy: Record<EvolutionStageNumber, number> = {
    1: 74.5,
    2: 81.5,
    3: 87.5,
    4: 92.5,
    5: 96.4,
    6: 98.8,
  };

  const ratingBonus = Math.min(3.5, Math.max(0, (powerRating - 170) * 0.022));
  const bondBonus = (vitals.bond / 100) * 1.4;
  const moodPenalty = vitals.happiness < 35 ? -4.0 : 0;

  const accuracyPercent = Number(
    clamp(stageBaseAccuracy[stage] + ratingBonus + bondBonus + moodPenalty, 62, 99.9).toFixed(1)
  );

  const stageBaseSuccess: Record<EvolutionStageNumber, number> = {
    1: 72,
    2: 81,
    3: 88,
    4: 93,
    5: 97,
    6: 99,
  };

  const vitalBonus = vitals.energy >= 60 && vitals.happiness >= 60 ? 2 : 0;
  const successRatePercent = Number(
    clamp(stageBaseSuccess[stage] + Math.min(3, ratingBonus) + vitalBonus, 60, 99.9).toFixed(1)
  );

  const speedMultiplier = Number((skill.baseDurationMs / executionTimeMs).toFixed(2));

  return {
    executionTimeMs,
    accuracyPercent,
    successRatePercent,
    speedMultiplier,
  };
}

export function evaluateSkillRun(params: {
  companionId: CompanionId;
  skill: CompanionSkill;
  stage: EvolutionStageNumber;
  stageTitle: string;
  powerRating: number;
  vitals: CompanionVitals;
  lastSkillId?: string | null;
  roll?: number; // 0..100 for deterministic testing
}): {
  record: SkillRunRecord;
  nextVitals: CompanionVitals;
} {
  const perf = computeSkillPerformance({
    skill: params.skill,
    stage: params.stage,
    powerRating: params.powerRating,
    vitals: params.vitals,
  });

  const rollValue = typeof params.roll === 'number' ? params.roll : Math.random() * 100;
  let outcome: SkillRunRecord['outcome'];
  let baseXp: number;

  if (rollValue <= perf.successRatePercent && perf.accuracyPercent >= 95) {
    outcome = 'Mastered';
    baseXp = 28;
  } else if (rollValue <= perf.successRatePercent) {
    outcome = 'Success';
    baseXp = 20;
  } else {
    outcome = 'Partial';
    baseXp = 8;
  }

  const wasRepeatedSkill = Boolean(params.lastSkillId && params.lastSkillId === params.skill.id);
  const xpEarned = wasRepeatedSkill ? Math.max(4, Math.round(baseXp * 0.5)) : baseXp;

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const outputSummary =
    outcome === 'Partial'
      ? `Partial parse (${perf.accuracyPercent}% accuracy) — Feed, upgrade gear, or evolve to boost reliability.`
      : wasRepeatedSkill
      ? `${params.skill.outputPreview} (Repeat drill: 50% XP — rotate skills for full XP)`
      : params.skill.outputPreview;

  return {
    record: {
      id: `run-${Date.now()}-${Math.round(rollValue)}`,
      companionId: params.companionId,
      skillId: params.skill.id,
      skillName: params.skill.name,
      stage: params.stage,
      stageTitle: params.stageTitle,
      executionTimeMs: perf.executionTimeMs,
      accuracyPercent: perf.accuracyPercent,
      successRatePercent: perf.successRatePercent,
      outcome,
      outputSummary,
      timestamp,
      xpEarned,
      wasRepeatedSkill,
    },
    nextVitals: {
      energy: clamp(params.vitals.energy - params.skill.energyCost, 0, 100),
      happiness: clamp(params.vitals.happiness + (outcome === 'Partial' ? -3 : 3), 0, 100),
      bond: clamp(params.vitals.bond + (outcome === 'Partial' ? 1 : 4), 0, 100),
    },
  };
}
