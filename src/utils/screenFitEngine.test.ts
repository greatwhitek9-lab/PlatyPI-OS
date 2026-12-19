import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampScale,
  normalizeScreenFitPreferences,
  calculateAutoFitScale,
  resolveEffectiveScale,
  formatScalePercent,
  DEFAULT_SCREEN_FIT_PREFERENCES,
} from './screenFitEngine.ts';

test('clampScale clamps values to [0.65, 1.40] and handles invalid numbers', () => {
  assert.equal(clampScale(0.5), 0.65);
  assert.equal(clampScale(0.85), 0.85);
  assert.equal(clampScale(1.0), 1.0);
  assert.equal(clampScale(1.6), 1.4);
  assert.equal(clampScale(NaN), 1.0);
  assert.equal(clampScale(Infinity), 1.0);
});

test('normalizeScreenFitPreferences provides safe defaults', () => {
  const norm1 = normalizeScreenFitPreferences(null);
  assert.deepEqual(norm1, DEFAULT_SCREEN_FIT_PREFERENCES);

  const norm2 = normalizeScreenFitPreferences({
    mode: 'custom',
    customScale: 0.77,
    safeAreaPadding: false,
    compactGutters: false,
  });
  assert.equal(norm2.mode, 'custom');
  assert.equal(norm2.customScale, 0.77);
  assert.equal(norm2.safeAreaPadding, false);
  assert.equal(norm2.compactGutters, false);
});

test('calculateAutoFitScale detects narrow Android phone viewports and scales appropriately', () => {
  // 360px portrait Android phone
  const narrow360 = calculateAutoFitScale({
    viewportWidth: 360,
    viewportHeight: 780,
    isAndroid: true,
  });
  assert.equal(narrow360.scale, 0.8);
  assert.equal(narrow360.isMobileDevice, true);

  // 390px portrait Android phone
  const phone390 = calculateAutoFitScale({
    viewportWidth: 390,
    viewportHeight: 844,
    isAndroid: true,
  });
  assert.equal(phone390.scale, 0.85);

  // 412px portrait Android phone (Pixel / Galaxy S)
  const phone412 = calculateAutoFitScale({
    viewportWidth: 412,
    viewportHeight: 915,
    isAndroid: true,
  });
  assert.equal(phone412.scale, 0.9);

  // 1280px Desktop screen
  const desktop = calculateAutoFitScale({
    viewportWidth: 1280,
    viewportHeight: 720,
    isAndroid: false,
  });
  assert.equal(desktop.scale, 1.0);
  assert.equal(desktop.isMobileDevice, false);

  // Low-height mobile landscape (e.g. 740x360)
  const mobileLandscape = calculateAutoFitScale({
    viewportWidth: 740,
    viewportHeight: 360,
    isAndroid: true,
  });
  assert.ok(mobileLandscape.scale < 1.0);
  assert.equal(mobileLandscape.isMobileDevice, true);
});

test('resolveEffectiveScale respects preferences modes: auto, custom, width-lock, standard', () => {
  const viewport = { viewportWidth: 360, viewportHeight: 780, isAndroid: true };

  // 1. Auto mode
  const autoResolved = resolveEffectiveScale({
    preferences: { ...DEFAULT_SCREEN_FIT_PREFERENCES, mode: 'auto' },
    ...viewport,
  });
  assert.equal(autoResolved.activeMode, 'auto');
  assert.equal(autoResolved.effectiveScale, 0.8);
  assert.equal(autoResolved.isAutoApplied, true);

  // 2. Standard mode (forces 1.0)
  const standardResolved = resolveEffectiveScale({
    preferences: { ...DEFAULT_SCREEN_FIT_PREFERENCES, mode: 'standard' },
    ...viewport,
  });
  assert.equal(standardResolved.activeMode, 'standard');
  assert.equal(standardResolved.effectiveScale, 1.0);
  assert.equal(standardResolved.isAutoApplied, false);

  // 3. Custom mode
  const customResolved = resolveEffectiveScale({
    preferences: {
      ...DEFAULT_SCREEN_FIT_PREFERENCES,
      mode: 'custom',
      customScale: 0.72,
    },
    ...viewport,
  });
  assert.equal(customResolved.activeMode, 'custom');
  assert.equal(customResolved.effectiveScale, 0.72);
  assert.equal(customResolved.isAutoApplied, false);

  // 4. Width-lock mode
  const widthLockResolved = resolveEffectiveScale({
    preferences: { ...DEFAULT_SCREEN_FIT_PREFERENCES, mode: 'width-lock' },
    ...viewport,
  });
  assert.equal(widthLockResolved.activeMode, 'width-lock');
  assert.ok(widthLockResolved.effectiveScale > 0.65 && widthLockResolved.effectiveScale < 1.0);
});

test('formatScalePercent formats percentage correctly', () => {
  assert.equal(formatScalePercent(0.85), '85%');
  assert.equal(formatScalePercent(1.0), '100%');
  assert.equal(formatScalePercent(1.1), '110%');
});
