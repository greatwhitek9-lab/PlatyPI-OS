import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrbitDragDelta,
  applyOrbitZoomDelta,
  DEFAULT_GOTCHI_ORBIT_CAMERA,
  describeCameraFacingLabel,
  evaluateLongPressHold,
  getNormalizedAzimuthDeg,
  getOrbitPresetState,
  LONG_PRESS_CANCEL_MOVE_PX,
  LONG_PRESS_TRIGGER_MS,
  MAX_ORBIT_DISTANCE,
  MAX_ORBIT_POLAR_RAD,
  MIN_ORBIT_DISTANCE,
  MIN_ORBIT_POLAR_RAD,
  sphericalToCartesian,
} from './gotchi3DCameraEngine.ts';

test('evaluateLongPressHold enforces hold timing and cancels on early movement', () => {
  const idle = evaluateLongPressHold({
    active: false,
    alreadyEngaged: false,
    elapsedMs: 0,
    movedPx: 0,
  });
  assert.equal(idle.phase, 'idle');

  const charging = evaluateLongPressHold({
    active: true,
    alreadyEngaged: false,
    elapsedMs: LONG_PRESS_TRIGGER_MS * 0.5,
    movedPx: 3,
  });
  assert.equal(charging.phase, 'charging');
  assert.ok(charging.progress >= 0.45 && charging.progress < 1);

  const cancelledSwipe = evaluateLongPressHold({
    active: true,
    alreadyEngaged: false,
    elapsedMs: 120,
    movedPx: LONG_PRESS_CANCEL_MOVE_PX + 5,
  });
  assert.equal(cancelledSwipe.phase, 'cancelled');

  const engaged = evaluateLongPressHold({
    active: true,
    alreadyEngaged: false,
    elapsedMs: LONG_PRESS_TRIGGER_MS + 10,
    movedPx: 4,
  });
  assert.equal(engaged.phase, 'engaged');
  assert.equal(engaged.progress, 1);
});

test('applyOrbitDragDelta supports continuous 360 horizontal spin and clamps pitch', () => {
  let cam = { ...DEFAULT_GOTCHI_ORBIT_CAMERA, azimuthRad: 0 };

  // Swipe left across container rotates camera around toward right/back
  cam = applyOrbitDragDelta(cam, -380, 0, 380);
  const degAfterOneSwipe = getNormalizedAzimuthDeg(cam.azimuthRad);
  assert.ok(degAfterOneSwipe > 250 && degAfterOneSwipe < 330, `Got ${degAfterOneSwipe} deg`);

  // Second drag completes full 360 cycle cleanly
  cam = applyOrbitDragDelta(cam, -380, 0, 380);
  assert.ok(cam.azimuthRad > Math.PI * 2);

  // Extreme upward/downward drags stay safely clamped
  const pitchedTop = applyOrbitDragDelta(cam, 0, 2000, 380);
  assert.equal(pitchedTop.polarRad, MIN_ORBIT_POLAR_RAD);
  const pitchedBottom = applyOrbitDragDelta(cam, 0, -2000, 380);
  assert.equal(pitchedBottom.polarRad, MAX_ORBIT_POLAR_RAD);
});

test('applyOrbitZoomDelta and sphericalToCartesian keep camera inside valid bounds', () => {
  const zoomIn = applyOrbitZoomDelta(DEFAULT_GOTCHI_ORBIT_CAMERA, -20);
  assert.equal(zoomIn.distance, MIN_ORBIT_DISTANCE);

  const zoomOut = applyOrbitZoomDelta(DEFAULT_GOTCHI_ORBIT_CAMERA, 20);
  assert.equal(zoomOut.distance, MAX_ORBIT_DISTANCE);

  const frontVec = sphericalToCartesian({ azimuthRad: 0, polarRad: Math.PI / 2, distance: 4 }, 0.85);
  assert.ok(Math.abs(frontVec.x) < 1e-6);
  assert.ok(frontVec.z > 3.9);

  const backVec = sphericalToCartesian({ azimuthRad: Math.PI, polarRad: Math.PI / 2, distance: 4 }, 0.85);
  assert.ok(backVec.z < -3.9);
});

test('describeCameraFacingLabel and getOrbitPresetState resolve all sides via shortest arc', () => {
  assert.equal(describeCameraFacingLabel(0), 'Front');
  assert.equal(describeCameraFacingLabel(90), 'Right Side');
  assert.equal(describeCameraFacingLabel(180), 'Rear View');
  assert.equal(describeCameraFacingLabel(270), 'Left Side');
  assert.equal(describeCameraFacingLabel(45, 0.4), 'Overhead');

  // Already spun near 2*PI; snapping to 'left' (3/2 PI) should take -PI/2 rather than spinning all the way back
  const spun = { azimuthRad: Math.PI * 2 + 0.1, polarRad: 1.35, distance: 3.65 };
  const leftPreset = getOrbitPresetState('left', spun);
  assert.ok(Math.abs(leftPreset.azimuthRad - spun.azimuthRad) <= Math.PI + 0.01);
  assert.equal(getNormalizedAzimuthDeg(leftPreset.azimuthRad), 270);
});
