import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlinkFactor,
  computeLivingPose,
  resolveTierLivingLandmarks,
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
  'tassiegotchi',
  'cassogotchi',
];

test('every Gotchi species defines an unconfined free-roaming rig with mouth and eye landmarks', () => {
  for (const id of ALL_COMPANIONS) {
    const rig = SPECIES_LIVING_RIGS[id];
    assert.ok(rig, `Missing living rig for ${id}`);
    assert.ok(rig.footPlaneY > 0.75 && rig.footPlaneY < 0.9, `${id} footPlaneY should be near floor`);
    assert.ok(rig.headY < rig.pivotY && rig.pivotY < rig.footPlaneY, `${id} vertical rig hierarchy invalid`);
    assert.ok(rig.roamSpanX >= 0.12 && rig.roamSpanX <= 0.25, `${id} roamSpanX out of bounds`);
    assert.ok(rig.mouth.x > 0.2 && rig.mouth.x < 0.8, `${id} mouth landmark out of bounds`);
    for (const eye of rig.eyes) {
      assert.ok(eye.x > 0.1 && eye.x < 0.9 && eye.y > 0.05 && eye.y < 0.6, `${id} eye landmark out of bounds`);
    }
  }
});

test('companions roam freely across the stage with uniform non-distorted scaling and opposing leg stride', () => {
  for (const id of ALL_COMPANIONS) {
    const rig = SPECIES_LIVING_RIGS[id];
    const walkPose = computeLivingPose({
      companionId: id,
      timeSec: 1.5,
      action: 'walk',
      actionProgress: 0.25,
      mood: 'happy',
      pointerX: 0,
      pointerY: 0,
      reducedMotion: false,
    });

    assert.ok(Math.abs(walkPose.walkX) > 0.04, `${id} should move horizontally across the stage when walking`);
    assert.ok(walkPose.walkActivity > 0.4, `${id} should report active walkActivity`);
    assert.ok(walkPose.uniformScale > 0.95 && walkPose.uniformScale < 1.08, `${id} uniformScale must stay natural`);
    // Opposing bipedal leg swings: left and right always have opposite horizontal/rotational sign
    assert.ok(
      walkPose.leftLegSwingX * walkPose.rightLegSwingX <= 0,
      `${id} left and right legs should swing in opposite phases`
    );
    // Sample a stride quarter-cycle so cadence-specific zero crossings are handled accurately
    const strideQuarterPose = computeLivingPose({
      companionId: id,
      timeSec: 1.5 + 0.25 / rig.walkCadenceHz,
      action: 'walk',
      actionProgress: 0.5,
      mood: 'happy',
      pointerX: 0,
      pointerY: 0,
      reducedMotion: false,
    });
    assert.ok(
      Math.max(
        walkPose.leftLegLiftY,
        walkPose.rightLegLiftY,
        strideQuarterPose.leftLegLiftY,
        strideQuarterPose.rightLegLiftY
      ) > 0.008,
      `${id} stepping leg should lift off ground`
    );

    const footPt = transformLandmarkPoint(0.5, rig.footPlaneY, rig, walkPose);
    assert.ok(Math.abs(footPt.x - 0.5) > 0.03, `${id} feet must move with character rather than staying pinned to a pedestal`);
  }
});

test('autonomous idle timeline visibly cycles through walking, yawning, and roaring without command buttons', () => {
  // Active walk around t = 1.4s
  const autoWalk = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 1.4,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(autoWalk.walkActivity > 0.5, `Expected autonomous walk at t=1.4s, got ${autoWalk.walkActivity}`);
  assert.ok(Math.abs(autoWalk.walkX) > 0.05, `Expected autonomous walkX patrol at t=1.4s, got ${autoWalk.walkX}`);

  // Active yawn around t = 6.0s
  const autoYawn = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 6.0,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(autoYawn.yawnIntensity > 0.7, `Expected autonomous yawn at t=6.0s, got ${autoYawn.yawnIntensity}`);
  assert.ok(autoYawn.jawOpenNorm > 0.6, `Expected open jaw during yawn, got ${autoYawn.jawOpenNorm}`);
  assert.ok(autoYawn.blinkFactor > 0.65, `Expected drowsy eye squint during yawn, got ${autoYawn.blinkFactor}`);

  // Active roar around t = 8.6s
  const autoRoar = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 8.6,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(autoRoar.roarIntensity > 0.7, `Expected autonomous roar at t=8.6s, got ${autoRoar.roarIntensity}`);
  assert.ok(autoRoar.jawOpenNorm > 0.7, `Expected open jaw during roar, got ${autoRoar.jawOpenNorm}`);
  assert.equal(autoRoar.blinkFactor, 0, 'Roaring companion keeps eyes fierce and open');
});

test('roar, yawn, and blink curves behave naturally and respect reduced motion', () => {
  const openFactor = computeBlinkFactor(0.4, 4.0, 'idle', 'happy', false);
  assert.equal(openFactor, 0);

  const peakTime = 4.0 * 0.58 + 0.17 * 0.42;
  const closedFactor = computeBlinkFactor(peakTime, 4.0, 'idle', 'happy', false);
  assert.ok(closedFactor > 0.8, `Expected peak blink close > 0.8, got ${closedFactor}`);

  const reducedFactor = computeBlinkFactor(peakTime, 4.0, 'idle', 'happy', true);
  assert.equal(reducedFactor, 0);

  const roarPose = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 2.0,
    action: 'roar',
    actionProgress: 0.5,
    mood: 'energized',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(roarPose.roarIntensity > 0.8, 'Roar peak should emit strong roarIntensity');
  assert.ok(roarPose.jawOpenNorm > 0.8, 'Roar peak should open jaw wide');
  assert.equal(roarPose.blinkFactor, 0, 'Roaring companion keeps eyes fierce and open');

  const yawnPose = computeLivingPose({
    companionId: 'koalagotchi',
    timeSec: 2.0,
    action: 'yawn',
    actionProgress: 0.5,
    mood: 'sleepy',
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  });
  assert.ok(yawnPose.yawnIntensity > 0.8, 'Yawn peak should emit strong yawnIntensity');
  assert.ok(yawnPose.jawOpenNorm > 0.7, 'Yawn peak should open jaw wide');
  assert.ok(yawnPose.blinkFactor > 0.7, 'Yawning companion should softly squint eyes');
});

test('tier landmarks adapt mouth, eye, and hip coordinates cleanly across base, apex, and kaiju tiers', () => {
  for (const id of ALL_COMPANIONS) {
    for (const tier of ['base', 'apex', 'kaiju'] as const) {
      const lm = resolveTierLivingLandmarks(id, tier);
      assert.ok(lm.hipY > 0.55 && lm.hipY < 0.78, `${id}/${tier} hipY out of range: ${lm.hipY}`);
      assert.ok(lm.mouth.x >= 0.14 && lm.mouth.x <= 0.86, `${id}/${tier} mouth.x out of range: ${lm.mouth.x}`);
      assert.ok(lm.mouth.y >= 0.12 && lm.mouth.y <= 0.62, `${id}/${tier} mouth.y out of range: ${lm.mouth.y}`);
    }
  }
  const kaijuPlaty = resolveTierLivingLandmarks('platygotchi', 'kaiju');
  assert.ok(kaijuPlaty.mouth.x < 0.3, `Platygotchi kaiju bill/mouth faces left (~0.24), got ${kaijuPlaty.mouth.x}`);
});

test('landmark transform tracks pointer gaze and pet reactions cleanly', () => {
  const rig = SPECIES_LIVING_RIGS.platygotchi;
  const lookLeft = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 10.5,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: -0.9,
    pointerY: 0,
    reducedMotion: false,
  });
  const lookRight = computeLivingPose({
    companionId: 'platygotchi',
    timeSec: 10.5,
    action: 'idle',
    actionProgress: 0,
    mood: 'happy',
    pointerX: 0.9,
    pointerY: 0,
    reducedMotion: false,
  });

  assert.ok(lookRight.headTiltRad > lookLeft.headTiltRad, 'Head should tilt smoothly toward cursor');

  const eye = rig.eyes[1];
  const ptLeft = transformLandmarkPoint(eye.x, eye.y, rig, lookLeft);
  const ptRight = transformLandmarkPoint(eye.x, eye.y, rig, lookRight);
  assert.ok(ptRight.x > ptLeft.x, 'Eye landmark transform must follow body/head rotation');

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
