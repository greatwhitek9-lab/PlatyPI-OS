import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOT_CRASH_DURATION_MS,
  MAX_CRASH_FRAME_DELTA_MS,
  advanceBootCrashElapsedMs,
  getBootCrashFrameState,
  resolveBootCrashPhase,
  shouldPlayBootCrashIntro,
} from './bootCrashSequenceEngine.ts';

describe('bootCrashSequenceEngine', () => {
  it('only plays during splash when reduced motion is off and not yet played', () => {
    assert.equal(shouldPlayBootCrashIntro({ stage: 'splash', reducedMotion: false }), true);
    assert.equal(shouldPlayBootCrashIntro({ stage: 'splash', reducedMotion: true }), false);
    assert.equal(shouldPlayBootCrashIntro({ stage: 'locked', reducedMotion: false }), false);
    assert.equal(shouldPlayBootCrashIntro({ stage: 'ready', reducedMotion: false }), false);
    assert.equal(
      shouldPlayBootCrashIntro({ stage: 'splash', reducedMotion: false, alreadyPlayed: true }),
      false
    );
  });

  it('progresses cleanly through all five crash phases from desktop freeze to handoff', () => {
    assert.equal(resolveBootCrashPhase(0), 'desktop-freeze');
    assert.equal(resolveBootCrashPhase(0.15), 'desktop-freeze');
    assert.equal(resolveBootCrashPhase(0.32), 'window-tear');
    assert.equal(resolveBootCrashPhase(0.6), 'tv-static-surge');
    assert.equal(resolveBootCrashPhase(0.84), 'crt-collapse');
    assert.equal(resolveBootCrashPhase(0.96), 'reboot-handoff');
  });

  it('freezes desktop first, surges TV static with tear slices, then collapses CRT to black handoff', () => {
    const start = getBootCrashFrameState(0.02);
    assert.equal(start.desktopVisible, true);
    assert.equal(start.showCrashDialog, false);
    assert.equal(start.staticOpacity, 0);

    const panic = getBootCrashFrameState(0.16);
    assert.equal(panic.showCrashDialog, true);
    assert.ok(panic.rgbSplitPx > 0);
    assert.ok(panic.staticOpacity <= 0.15);

    const tear = getBootCrashFrameState(0.38);
    assert.ok(tear.tearSlices.length >= 6);
    assert.ok(tear.staticOpacity > 0.35);

    const surge = getBootCrashFrameState(0.62);
    assert.equal(surge.desktopVisible, false);
    assert.ok(surge.staticOpacity >= 0.85);
    assert.ok(surge.osdText === 'NO SIGNAL' || surge.osdText === 'RECOVERING...');

    const collapseMid = getBootCrashFrameState(0.84);
    assert.ok(collapseMid.crtScaleY < 0.5);
    assert.ok(collapseMid.crtLineOpacity > 0.2);

    const handoffEnd = getBootCrashFrameState(1);
    assert.equal(handoffEnd.staticOpacity, 0);
    assert.equal(handoffEnd.blackoutOpacity, 0);
    assert.equal(handoffEnd.desktopVisible, false);
  });

  it('clamps out-of-range or NaN progress safely', () => {
    assert.equal(getBootCrashFrameState(-1).progress, 0);
    assert.equal(getBootCrashFrameState(2.5).progress, 1);
    assert.equal(getBootCrashFrameState(Number.NaN).progress, 0);
  });

  it('clamps per-frame elapsed deltas so cold-boot hitches never skip straight past static', () => {
    assert.equal(advanceBootCrashElapsedMs(0, 2000), MAX_CRASH_FRAME_DELTA_MS);
    assert.equal(advanceBootCrashElapsedMs(100, -50), 100);
    assert.equal(
      advanceBootCrashElapsedMs(BOOT_CRASH_DURATION_MS - 10, 50),
      BOOT_CRASH_DURATION_MS
    );
    assert.equal(advanceBootCrashElapsedMs(Number.NaN, 16), 16);
  });
});
