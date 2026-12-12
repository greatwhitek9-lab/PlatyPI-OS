export type TouchModePreference = 'auto' | 'on' | 'off';
export type TouchDisplaySize = 'auto' | '5in' | '7in';

export const PLATYPI_TOUCH_MODE_STORAGE_KEY = 'platypi_touch_mode_v1';
export const PLATYPI_TOUCH_SIZE_STORAGE_KEY = 'platypi_touch_size_v1';

export interface TouchEnvironmentSnapshot {
  maxTouchPoints: number;
  coarsePointer: boolean;
  searchQuery: string;
  userAgent: string;
  viewportWidth: number;
  viewportHeight: number;
}

export type TouchHardwareProfile =
  | 'pi-touch-2-5'
  | 'pi-touch-2-7'
  | 'android-touch'
  | 'tablet-touch'
  | 'desktop-pointer';

export type ResolvedTouchPanelSize = '5in' | '7in' | 'phone' | 'standard';

export interface ResolvedTouchProfile {
  active: boolean;
  hardwareProfile: TouchHardwareProfile;
  panelSize: ResolvedTouchPanelSize;
  isCompactFiveInch: boolean;
  label: string;
  forcedByQuery: boolean;
}

export function normalizeTouchModePreference(raw: string | null | undefined): TouchModePreference {
  if (raw === 'on' || raw === 'off' || raw === 'auto') return raw;
  return 'auto';
}

export function normalizeTouchDisplaySize(raw: string | null | undefined): TouchDisplaySize {
  if (raw === '5in' || raw === '7in' || raw === 'auto') return raw;
  return 'auto';
}

/**
 * Resolves whether PlatyPi Touch Control Mode (44–50px targets, bottom Touch Dock,
 * swipe navigation, and on-screen keyboard) should be active and tunes ergonomics
 * for Raspberry Pi Touch Display 2 (both 5" high-DPI and 7" DSI models) and Android APK.
 */
export function resolveTouchProfile(
  preference: TouchModePreference,
  env: TouchEnvironmentSnapshot,
  sizePreference: TouchDisplaySize = 'auto'
): ResolvedTouchProfile {
  const params = new URLSearchParams(env.searchQuery.startsWith('?') ? env.searchQuery : `?${env.searchQuery}`);
  const touchParam = (params.get('touch') ?? '').toLowerCase();
  const panelParam = (params.get('panel') ?? '').toLowerCase();

  const forcedFiveByQuery =
    touchParam === 'pi2-5' ||
    touchParam === '5' ||
    touchParam === '5in' ||
    panelParam === '5' ||
    panelParam === '5in';
  const forcedSevenByQuery =
    touchParam === 'pi2-7' ||
    touchParam === '7' ||
    touchParam === '7in' ||
    panelParam === '7' ||
    panelParam === '7in';

  const forcedByQuery =
    touchParam === '1' ||
    touchParam === 'true' ||
    touchParam === 'pi2' ||
    forcedFiveByQuery ||
    forcedSevenByQuery;
  const disabledByQuery = touchParam === '0' || touchParam === 'false';

  const ua = env.userAgent || '';
  const isAndroid = /android/i.test(ua);
  const isLinuxArm = /linux.*(aarch64|arm64|armv7)/i.test(ua);
  const hasTouchHardware = env.maxTouchPoints > 0 || env.coarsePointer;

  const shortSide = Math.min(env.viewportWidth, env.viewportHeight);
  const longSide = Math.max(env.viewportWidth, env.viewportHeight);
  // Both 5" and 7" Pi Touch Display 2 panels are native 720x1280; 5" typically runs with 1.25x–1.5x
  // HiDPI scaling yielding an effective CSS viewport of ~854x480 to ~1024x576 (shortSide <= 600).
  const isScaledFiveInchAspect =
    !isAndroid && shortSide >= 420 && shortSide <= 600 && longSide >= 760 && longSide <= 1120;
  const isPiTouch2NativeAspect =
    (env.viewportWidth === 1280 && env.viewportHeight === 720) ||
    (env.viewportWidth === 720 && env.viewportHeight === 1280) ||
    (env.viewportWidth <= 1280 && env.viewportHeight <= 800 && isLinuxArm);

  let active: boolean;
  if (disabledByQuery) {
    active = false;
  } else if (preference === 'on' || forcedByQuery) {
    active = true;
  } else if (preference === 'off') {
    active = false;
  } else {
    active = hasTouchHardware || isAndroid;
  }

  let panelSize: ResolvedTouchPanelSize = 'standard';
  if (sizePreference === '5in') {
    panelSize = '5in';
  } else if (sizePreference === '7in') {
    panelSize = '7in';
  } else if (forcedFiveByQuery) {
    panelSize = '5in';
  } else if (forcedSevenByQuery) {
    panelSize = '7in';
  } else if (isAndroid) {
    panelSize = 'phone';
  } else if (isScaledFiveInchAspect && (hasTouchHardware || forcedByQuery || isLinuxArm)) {
    panelSize = '5in';
  } else if (touchParam === 'pi2' || forcedByQuery || (hasTouchHardware && isPiTouch2NativeAspect)) {
    panelSize = '7in';
  }

  let hardwareProfile: TouchHardwareProfile = 'desktop-pointer';
  if (panelSize === '5in') {
    hardwareProfile = 'pi-touch-2-5';
  } else if (panelSize === '7in') {
    hardwareProfile = 'pi-touch-2-7';
  } else if (isAndroid) {
    hardwareProfile = 'android-touch';
  } else if (hasTouchHardware) {
    hardwareProfile = 'tablet-touch';
  }

  const label =
    hardwareProfile === 'pi-touch-2-5'
      ? 'Pi Touch 2 (5" DSI)'
      : hardwareProfile === 'pi-touch-2-7'
        ? 'Pi Touch 2 (7" DSI)'
        : hardwareProfile === 'android-touch'
          ? 'Android Touch'
          : hardwareProfile === 'tablet-touch'
            ? 'Touchscreen'
            : active
              ? 'Touch Mode (Forced)'
              : 'Pointer Mode';

  return {
    active,
    hardwareProfile,
    panelSize,
    isCompactFiveInch: panelSize === '5in',
    label,
    forcedByQuery,
  };
}

export type HorizontalSwipeDirection = 'left' | 'right' | null;

/**
 * Classifies a touch swipe gesture for tab switching without interfering with vertical scrolls.
 */
export function evaluateHorizontalSwipe(input: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  durationMs: number;
}): HorizontalSwipeDirection {
  const dx = input.endX - input.startX;
  const dy = input.endY - input.startY;
  if (input.durationMs <= 0 || input.durationMs > 750) return null;
  if (Math.abs(dx) < 68) return null;
  if (Math.abs(dy) > 48) return null;
  if (Math.abs(dx) < Math.abs(dy) * 1.6) return null;
  return dx < 0 ? 'left' : 'right';
}

export function cycleOrderedItem<T>(items: readonly T[], current: T, direction: 'next' | 'prev'): T {
  if (items.length === 0) return current;
  const idx = items.indexOf(current);
  if (idx === -1) return items[0];
  const delta = direction === 'next' ? 1 : -1;
  return items[(idx + delta + items.length) % items.length];
}
