import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlinkFactor,
  computeLivingPose,
  computeSliceDeformation,
  SPECIES_LIVING_RIGS,
  transformLandmarkPoint,
} from './livingGotchiMotion';
import { CompanionId } from '../data/seedData';

const ALL_COMPANIONS: CompanionId[] = [
  'platygotchi',
  'koalagotchi',
  'gatorgotchi',
  'dingogotchi',
  'echidnagotchi',
  'wombatgotchi',
];

test('every Gotchi species defines a calibrated living rig with valid pedestal anchor', () => {
  for (const id of ALL_COMPANIONS) {
    const rig = SPECIES_LIVING_RIGS[id];
    assert.ok(rig, `Missing living rig for ${id}`);
    assert.ok(rig.pedestalY > 0.7 && rig.pedestalY < 0.9, `${id} pedestalY should anchor near base`);
    assert.ok(rig.headY < rig.chestY && rig.chestY < rig.pedestalY, `${id} vertical rig hierarchy invalid`);
    assert.ok(rig.breathPeriodSec >= 2.5 && rig.breathPeriodSec <= 5.0, `${id} breath cadence out of bounds`);
    for (const eye of rig.eyes) {
      assert.ok(eye.x > 0.1 && eye.x < 0.9 && eye.y > 0.05 && eye.y < 0.6, `${id} eye landmark out of bounds`);
    }
  }
});

test('pedestal anchor strictly locks feet and plinth pixels to zero displacement', () => {
  for (const id of ALL_COMPANIONS) {
    const rig = SPECIES_LIVING_RIGS[id];
    const pose = computeLivingPose({
      companionId: id,
      timeSec: 1.7,
      action: 'play',
      actionProgress: 0.45,
      mood: 'energized',
      pointerX: 0.85,
      pointerY: -0.6,
      reducedMotion: false,
    });

    const baseSlice = computeSliceDeformation(rig.pedestalY + 0.04, rig, pose);
    assert.equal(baseSlice.dx, 0, `${id} base slice must not shift horizontally`);
    assert.equal(baseSlice.dy, 0, `${id} base slice must not shift vertically`);
    assert.equal(baseSlice.scaleX, 1, `${id} base slice must keep exact scaleX = 1`);

    const headSlice = computeSliceDeformation(rig.headY, rig, pose);
    assert.ok(
      Math.abs(headSlice.dx) > 0.001 || Math.abs(headSlice.dy) > 0.001,
      `${id} head slice should animate organically`
    );
  }
});

test('blink cadence produces natural open/closed pulses and respects reduced motion', () => {
  const openFactor = computeBlinkFactor(0.4, 4.0, 'idle', 'happy', false);
  assert.equal(openFactor, 0);

  // Peak blink occurs near 62% of interval + ~42% of blink duration
  const peakTime = 4.0 * 0.62 + 0.17 * 0.42;
  const closedFactor = computeBlinkFactor(peakTime, 4.0, 'idle', 'happy', false);
  assert.ok(closedFactor > 0.8, `Expected peak blink close > 0.8, got ${closedFactor}`);

  const reducedFactor = computeBlinkFactor(peakTime, 4.0, 'idle', 'happy', true);
  assert.equal(reducedFactor, 0);

  const restingFactor = computeBlinkFactor(1.0, 4.0, 'rest', 'sleepy', false);
  assert.ok(restingFactor > 0.6, 'Resting Gotchi should gently close eyes');
});

test('living pose and landmark transform track pointer gaze and pet reactions cleanly', () => {
  const rig = SPECIES_LIVING_RIGS.platygotchi;
  const lookLeft = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 2.0,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: -0.9,
    pointerY: 0,
    reducedMotion: false,
  });
  const lookRight = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 2.0,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: 0.9,
    pointerY: 0,
    reducedMotion: false,
  });

  assert.ok(lookRight.headShiftX > lookLeft.headShiftX, 'Head should lean smoothly toward cursor');

  const eye = rig.eyes[1];
  const ptLeft = transformLandmarkPoint(eye.x, eye.y, rig, lookLeft);
  const ptRight = transformLandmarkPoint(eye.x, eye.y, rig, lookRight);
  assert.ok(ptRight.x > ptLeft.x, 'Eye landmark transform must track head horizontal shift');
  assert.ok(Number.isFinite(ptRight.x) && Number.isFinite(ptRight.y));

  const petPose = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 2.0,
    action: 'pet',
    actionProgress: 0.5,
    mood: 'happy',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(petPose.actionGlow > 0.4, 'Petting should emit a warm reaction pulse');
  assert.ok(petPose.blinkFactor > 0.5, 'Petting should trigger a happy squint');
});
