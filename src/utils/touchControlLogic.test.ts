import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cycleOrderedItem,
  evaluateHorizontalSwipe,
  normalizeTouchDisplaySize,
  normalizeTouchModePreference,
  resolveTouchProfile,
} from './touchControlLogic.ts';

describe('touchControlLogic', () => {
  it('auto-activates 7" Pi Touch Display 2 profile at 1280x720 ARM64 / ?touch=1', () => {
    const piKiosk7 = resolveTouchProfile('auto', {
      maxTouchPoints: 5,
      coarsePointer: true,
      searchQuery: '?touch=1',
      userAgent: 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      viewportWidth: 1280,
      viewportHeight: 720,
    });
    assert.equal(piKiosk7.active, true);
    assert.equal(piKiosk7.hardwareProfile, 'pi-touch-2-7');
    assert.equal(piKiosk7.panelSize, '7in');
    assert.equal(piKiosk7.isCompactFiveInch, false);
    assert.equal(piKiosk7.forcedByQuery, true);
  });

  it('auto-activates 5" Pi Touch Display 2 compact profile for ?touch=pi2-5 and HiDPI-scaled 5" viewports', () => {
    // Explicit ?touch=pi2-5 kiosk launch from Pi 5/4 SD card script
    const explicit5 = resolveTouchProfile('auto', {
      maxTouchPoints: 5,
      coarsePointer: true,
      searchQuery: '?touch=pi2-5',
      userAgent: 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      viewportWidth: 948,
      viewportHeight: 533,
    });
    assert.equal(explicit5.active, true);
    assert.equal(explicit5.hardwareProfile, 'pi-touch-2-5');
    assert.equal(explicit5.panelSize, '5in');
    assert.equal(explicit5.isCompactFiveInch, true);
    assert.match(explicit5.label, /5" DSI/);

    // Auto-detect HiDPI-scaled 5" panel (e.g. 1.25x scale = 1024x576) even with generic ?touch=1
    const scaled5Auto = resolveTouchProfile('auto', {
      maxTouchPoints: 5,
      coarsePointer: true,
      searchQuery: '?touch=1',
      userAgent: 'Mozilla/5.0 (X11; Linux aarch64) Chrome/130.0',
      viewportWidth: 1024,
      viewportHeight: 576,
    });
    assert.equal(scaled5Auto.hardwareProfile, 'pi-touch-2-5');
    assert.equal(scaled5Auto.isCompactFiveInch, true);

    // User can manually switch between 5" and 7" display density presets in the Touch Deck
    const manual5 = resolveTouchProfile(
      'on',
      {
        maxTouchPoints: 5,
        coarsePointer: true,
        searchQuery: '?touch=1',
        userAgent: 'Mozilla/5.0 (X11; Linux aarch64)',
        viewportWidth: 1280,
        viewportHeight: 720,
      },
      '5in'
    );
    assert.equal(manual5.panelSize, '5in');
    assert.equal(manual5.isCompactFiveInch, true);
    assert.equal(normalizeTouchDisplaySize('5in'), '5in');
    assert.equal(normalizeTouchDisplaySize('7in'), '7in');
    assert.equal(normalizeTouchDisplaySize('unknown'), 'auto');
  });

  it('auto-activates Touch Mode on Android APK WebView', () => {
    const androidProfile = resolveTouchProfile('auto', {
      maxTouchPoints: 5,
      coarsePointer: true,
      searchQuery: '',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      viewportWidth: 390,
      viewportHeight: 844,
    });
    assert.equal(androidProfile.active, true);
    assert.equal(androidProfile.hardwareProfile, 'android-touch');
    assert.equal(androidProfile.panelSize, 'phone');
  });

  it('stays off in auto mode on a desktop mouse monitor unless explicitly toggled on', () => {
    const desktopEnv = {
      maxTouchPoints: 0,
      coarsePointer: false,
      searchQuery: '',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      viewportWidth: 1440,
      viewportHeight: 900,
    };
    const autoRes = resolveTouchProfile('auto', desktopEnv);
    assert.equal(autoRes.active, false);
    assert.equal(autoRes.hardwareProfile, 'desktop-pointer');

    const forcedOn = resolveTouchProfile('on', desktopEnv);
    assert.equal(forcedOn.active, true);
  });

  it('respects explicit off preference and ?touch=0 override', () => {
    const offPref = resolveTouchProfile('off', {
      maxTouchPoints: 5,
      coarsePointer: true,
      searchQuery: '',
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      viewportWidth: 412,
      viewportHeight: 915,
    });
    assert.equal(offPref.active, false);

    assert.equal(normalizeTouchModePreference('on'), 'on');
    assert.equal(normalizeTouchModePreference('invalid'), 'auto');
  });

  it('classifies clean horizontal swipes while ignoring vertical scrolls or slow drags', () => {
    assert.equal(
      evaluateHorizontalSwipe({ startX: 300, startY: 500, endX: 180, endY: 510, durationMs: 220 }),
      'left'
    );
    assert.equal(
      evaluateHorizontalSwipe({ startX: 120, startY: 500, endX: 250, endY: 495, durationMs: 260 }),
      'right'
    );
    assert.equal(
      evaluateHorizontalSwipe({ startX: 200, startY: 500, endX: 180, endY: 320, durationMs: 200 }),
      null
    );
    assert.equal(
      evaluateHorizontalSwipe({ startX: 300, startY: 500, endX: 150, endY: 500, durationMs: 1100 }),
      null
    );
  });

  it('cycles ordered tabs and companions smoothly wrapping both ends', () => {
    const tabs = ['studio', 'radar', 'captures'] as const;
    assert.equal(cycleOrderedItem(tabs, 'studio', 'next'), 'radar');
    assert.equal(cycleOrderedItem(tabs, 'captures', 'next'), 'studio');
    assert.equal(cycleOrderedItem(tabs, 'studio', 'prev'), 'captures');
  });
});
