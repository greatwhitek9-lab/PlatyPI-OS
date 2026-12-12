import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_COOLDOWN_MS,
  applyCareAction,
  checkCareEligibility,
  computeSkillPerformance,
  deriveCompanionMood,
  evaluateEvolutionReadiness,
  evaluateLabXpReward,
  evaluateSkillRun,
  getCareCooldownKey,
} from './tamagotchiEngine';
import { COMPANION_PROFILES } from '../data/seedData';

test('applyCareAction awards tightened XP with diminishing top-off feed reward', () => {
  const topOffFeed = applyCareAction({ energy: 85, happiness: 85, bond: 50 }, 'feed');
  assert.equal(topOffFeed.nextVitals.energy, 100);
  assert.equal(topOffFeed.xpReward, 4);

  const hungryFeed = applyCareAction({ energy: 50, happiness: 60, bond: 50 }, 'feed');
  assert.equal(hungryFeed.xpReward, 8);

  const played = applyCareAction({ energy: 80, happiness: 60, bond: 40 }, 'play');
  assert.equal(played.nextVitals.energy, 66);
  assert.equal(played.nextVitals.happiness, 76);
  assert.equal(played.nextVitals.bond, 48);
  assert.equal(played.xpReward, 14);

  const rested = applyCareAction({ energy: 40, happiness: 60, bond: 40 }, 'rest');
  assert.equal(rested.nextVitals.energy, 72);
  assert.equal(rested.xpReward, 5);
});

test('checkCareEligibility blocks button spamming via cooldowns and vital thresholds', () => {
  const now = 1_000_000;
  const playKey = getCareCooldownKey('platygotchi', 'play');

  const blockedByCooldown = checkCareEligibility({
    companionId: 'platygotchi',
    vitals: { energy: 70, happiness: 70, bond: 40 },
    action: 'play',
    cooldowns: { [playKey]: now + ACTION_COOLDOWN_MS.play },
    nowMs: now,
  });
  assert.equal(blockedByCooldown.allowed, false);
  assert.equal(blockedByCooldown.remainingMs, ACTION_COOLDOWN_MS.play);

  const blockedRestWhenFull = checkCareEligibility({
    companionId: 'platygotchi',
    vitals: { energy: 88, happiness: 70, bond: 40 },
    action: 'rest',
    cooldowns: {},
    nowMs: now,
  });
  assert.equal(blockedRestWhenFull.allowed, false);

  const blockedPlayWhenExhausted = checkCareEligibility({
    companionId: 'platygotchi',
    vitals: { energy: 20, happiness: 70, bond: 40 },
    action: 'play',
    cooldowns: {},
    nowMs: now,
  });
  assert.equal(blockedPlayWhenExhausted.allowed, false);

  const blockedFeedWhenFull = checkCareEligibility({
    companionId: 'platygotchi',
    vitals: { energy: 95, happiness: 96, bond: 40 },
    action: 'feed',
    cooldowns: {},
    nowMs: now,
  });
  assert.equal(blockedFeedWhenFull.allowed, false);
});

test('evaluateLabXpReward blocks checklist toggle farming and rapid repeat lab actions', () => {
  const firstClaim = evaluateLabXpReward({
    rewardKey: 'checklist:chk-doh',
    baseXp: 18,
    mode: 'one-time',
    rewardedKeys: [],
    cooldowns: {},
    nowMs: 10_000,
  });
  assert.equal(firstClaim.grantedXp, 18);
  assert.ok(firstClaim.nextRewardedKeys.includes('checklist:chk-doh'));

  const duplicateClaim = evaluateLabXpReward({
    rewardKey: 'checklist:chk-doh',
    baseXp: 18,
    mode: 'one-time',
    rewardedKeys: firstClaim.nextRewardedKeys,
    cooldowns: {},
    nowMs: 20_000,
  });
  assert.equal(duplicateClaim.grantedXp, 0);

  const firstCooldown = evaluateLabXpReward({
    rewardKey: 'assistant:gemini:platygotchi',
    baseXp: 18,
    mode: 'cooldown',
    cooldownMs: 30_000,
    rewardedKeys: [],
    cooldowns: {},
    nowMs: 100_000,
  });
  assert.equal(firstCooldown.grantedXp, 18);

  const spamCooldown = evaluateLabXpReward({
    rewardKey: 'assistant:gemini:platygotchi',
    baseXp: 18,
    mode: 'cooldown',
    cooldownMs: 30_000,
    rewardedKeys: [],
    cooldowns: firstCooldown.nextCooldowns,
    nowMs: 105_000,
  });
  assert.equal(spamCooldown.grantedXp, 0);
});

test('evaluateEvolutionReadiness enforces XP, Bond, Skill Drills, and Tier 2 Gear gates', () => {
  const platy = COMPANION_PROFILES[0];

  // Has enough XP for Stage 2, but missing bond and skill drills -> locked
  const missingBondAndSkills = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 1,
    xp: 300,
    bond: 40,
    successfulSkillRuns: 1,
    equippedTier2GearCount: 0,
  });
  assert.equal(missingBondAndSkills.canEvolve, false);

  // Meets all Stage 2 gates -> unlocked
  const readyForStage2 = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 1,
    xp: 250,
    bond: 55,
    successfulSkillRuns: 3,
    equippedTier2GearCount: 0,
  });
  assert.equal(readyForStage2.canEvolve, true);
  assert.equal(readyForStage2.nextStage?.stage, 2);

  // Stage 4 Apex Sentinel requires Tier 2+ gear >= 2, Bond >= 76, Skills >= 8, XP >= 820
  const missingGearForStage4 = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 3,
    xp: 900,
    bond: 80,
    successfulSkillRuns: 10,
    equippedTier2GearCount: 1,
  });
  assert.equal(missingGearForStage4.canEvolve, false);

  const readyForStage4 = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 3,
    xp: 820,
    bond: 76,
    successfulSkillRuns: 8,
    equippedTier2GearCount: 2,
  });
  assert.equal(readyForStage4.canEvolve, true);
  assert.equal(readyForStage4.nextStage?.stage, 4);

  // Stage 5 Kaiju requires Tier 2+ gear >= 2, Bond >= 88, Skills >= 12, XP >= 1250
  const readyForKaiju = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 4,
    xp: 1250,
    bond: 88,
    successfulSkillRuns: 12,
    equippedTier2GearCount: 2,
  });
  assert.equal(readyForKaiju.canEvolve, true);
  assert.equal(readyForKaiju.nextStage?.stage, 5);

  // Stage 6 Omega requires Tier 2+ gear >= 3, Bond >= 95, Skills >= 16, XP >= 1850
  const missingGearForOmega = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 5,
    xp: 1900,
    bond: 96,
    successfulSkillRuns: 18,
    equippedTier2GearCount: 2,
  });
  assert.equal(missingGearForOmega.canEvolve, false);

  const readyForOmega = evaluateEvolutionReadiness({
    profile: platy,
    currentStage: 5,
    xp: 1850,
    bond: 95,
    successfulSkillRuns: 16,
    equippedTier2GearCount: 3,
  });
  assert.equal(readyForOmega.canEvolve, true);
  assert.equal(readyForOmega.nextStage?.stage, 6);
});

test('deriveCompanionMood reflects low energy vs energized state', () => {
  assert.equal(deriveCompanionMood({ energy: 15, happiness: 80, bond: 40 }), 'sleepy');
  assert.equal(deriveCompanionMood({ energy: 85, happiness: 92, bond: 70 }), 'energized');
  assert.equal(deriveCompanionMood({ energy: 60, happiness: 75, bond: 30 }), 'happy');
});

test('Stage 6 Omega Leviathan executes skills dramatically faster and more accurately than Stage 1', () => {
  const skill = COMPANION_PROFILES[0].skills[0];
  const vitals = { energy: 85, happiness: 85, bond: 60 };

  const stage1 = computeSkillPerformance({ skill, stage: 1, powerRating: 180, vitals });
  const stage3 = computeSkillPerformance({ skill, stage: 3, powerRating: 245, vitals });
  const kaijuStage5 = computeSkillPerformance({ skill, stage: 5, powerRating: 310, vitals });
  const omegaStage6 = computeSkillPerformance({ skill, stage: 6, powerRating: 350, vitals });

  assert.ok(omegaStage6.executionTimeMs <= kaijuStage5.executionTimeMs);
  assert.ok(kaijuStage5.executionTimeMs < stage3.executionTimeMs);
  assert.ok(stage3.executionTimeMs < stage1.executionTimeMs);
  assert.ok(omegaStage6.speedMultiplier > 5);
  assert.ok(omegaStage6.accuracyPercent > stage1.accuracyPercent + 20);
  assert.ok(omegaStage6.successRatePercent >= 99);
});

test('evaluateSkillRun halves XP when repeating the same skill consecutively', () => {
  const platy = COMPANION_PROFILES[0];
  const freshRun = evaluateSkillRun({
    companionId: 'platygotchi',
    skill: platy.skills[0],
    stage: 6,
    stageTitle: 'Omega Chrome Leviathan',
    powerRating: 350,
    vitals: { energy: 80, happiness: 90, bond: 80 },
    lastSkillId: null,
    roll: 10,
  });

  assert.equal(freshRun.record.outcome, 'Mastered');
  assert.equal(freshRun.record.xpEarned, 28);
  assert.equal(freshRun.nextVitals.energy, 80 - platy.skills[0].energyCost);

  const repeatRun = evaluateSkillRun({
    companionId: 'platygotchi',
    skill: platy.skills[0],
    stage: 6,
    stageTitle: 'Omega Chrome Leviathan',
    powerRating: 350,
    vitals: { energy: 80, happiness: 90, bond: 80 },
    lastSkillId: platy.skills[0].id,
    roll: 10,
  });

  assert.equal(repeatRun.record.wasRepeatedSkill, true);
  assert.equal(repeatRun.record.xpEarned, 14);
});
