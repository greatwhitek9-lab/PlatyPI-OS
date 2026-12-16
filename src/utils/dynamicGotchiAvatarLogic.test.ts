import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePi5AvatarBudget,
  deriveDynamicGotchiAvatarState,
} from './dynamicGotchiAvatarLogic';

test('computePi5AvatarBudget respects Pi 5 profiles, thermal throttling, and reduced motion', () => {
  const balanced = computePi5AvatarBudget('balanced', 54, false);
  assert.equal(balanced.targetFps, 30);
  assert.equal(balanced.thermalThrottled, false);

  const perf = computePi5AvatarBudget('performance', 58, false);
  assert.equal(perf.targetFps, 60);
  assert.equal(perf.minFrameMs, 17);

  const hot = computePi5AvatarBudget('performance', 79, false);
  assert.equal(hot.targetFps, 15);
  assert.equal(hot.thermalThrottled, true);

  const reduced = computePi5AvatarBudget('performance', 50, true);
  assert.equal(reduced.targetFps, 10);
});

test('deriveDynamicGotchiAvatarState maps actions, vitals, XP progress, and Pi 5 thermals to expressions', () => {
  const thriving = deriveDynamicGotchiAvatarState({
    companionId: 'platygotchi',
    mood: 'happy',
    action: 'idle',
    energy: 88,
    happiness: 90,
    bond: 72,
    stage: 2,
    xp: 450,
    currentStageMinXp: 250,
    nextStageMinXp: 650,
    cpuTempC: 52,
    profileId: 'balanced',
  });
  assert.equal(thriving.expression, 'thriving');
  assert.equal(thriving.xpProgressPercent, 50);
  assert.equal(thriving.thermalAlert, false);

  const scanning = deriveDynamicGotchiAvatarState({
    companionId: 'koalagotchi',
    mood: 'focused',
    action: 'skill',
    energy: 70,
    happiness: 75,
    bond: 50,
    stage: 1,
    xp: 120,
    currentStageMinXp: 0,
    nextStageMinXp: 250,
    cpuTempC: 55,
  });
  assert.equal(scanning.expression, 'scanning');
  assert.equal(scanning.eyeState, 'visor-scan');

  const tired = deriveDynamicGotchiAvatarState({
    companionId: 'gatorgotchi',
    mood: 'sleepy',
    action: 'idle',
    energy: 22,
    happiness: 60,
    bond: 40,
    stage: 1,
    xp: 35,
    currentStageMinXp: 0,
    nextStageMinXp: 250,
  });
  assert.equal(tired.expression, 'tired');
  assert.equal(tired.eyeState, 'sleepy');

  const warmPi5 = deriveDynamicGotchiAvatarState({
    companionId: 'dingogotchi',
    mood: 'focused',
    action: 'idle',
    energy: 80,
    happiness: 80,
    bond: 55,
    stage: 1,
    xp: 100,
    currentStageMinXp: 0,
    nextStageMinXp: 250,
    cpuTempC: 79,
  });
  assert.equal(warmPi5.expression, 'alert');
  assert.equal(warmPi5.thermalAlert, true);
});
