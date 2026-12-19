/**
 * PlatyPi OS 1.1 — Screen Auto-Resize & Display Fit Engine
 *
 * Provides intelligent auto-resizing to fit Android phones, tablets, and Pi Touch screens,
 * paired with manual user adjustment options (scale slider, one-tap presets, and safe-area notch padding).
 */

export type ScreenFitMode = 'auto' | 'custom' | 'width-lock' | 'standard';

export interface ScreenFitPreferences {
  mode: ScreenFitMode;
  customScale: number; // between 0.65 and 1.40
  safeAreaPadding: boolean;
  compactGutters: boolean;
}

export const DEFAULT_SCREEN_FIT_PREFERENCES: ScreenFitPreferences = {
  mode: 'auto',
  customScale: 0.88,
  safeAreaPadding: true,
  compactGutters: true,
};

export const PLATYPI_SCREEN_FIT_STORAGE_KEY = 'platypi_screen_fit_v1';

export interface ScreenFitPreset {
  id: string;
  scale: number;
  label: string;
  description: string;
}

export const SCREEN_FIT_PRESETS: readonly ScreenFitPreset[] = [
  {
    id: 'ultra-fit',
    scale: 0.75,
    label: '75% Ultra-Fit',
    description: 'Maximum content density for compact Android phones (320px–360px width)',
  },
  {
    id: 'pocket-fit',
    scale: 0.85,
    label: '85% Pocket Fit',
    description: 'Optimal balance for modern Android smartphones (375px–412px width)',
  },
  {
    id: 'balanced-fit',
    scale: 0.92,
    label: '92% Balanced',
    description: 'Gentle compression for large screen phones (420px–480px width)',
  },
  {
    id: 'standard',
    scale: 1.0,
    label: '100% Standard',
    description: 'Native 1:1 unscaled responsive layout',
  },
  {
    id: 'readable',
    scale: 1.1,
    label: '110% Readable',
    description: 'Larger touch targets and text for accessibility and comfort',
  },
  {
    id: 'tablet-wide',
    scale: 1.25,
    label: '125% Tablet / Wide',
    description: 'Expanded scaling for tablets, desktop monitors, and Pi Touch 2',
  },
];

/**
 * Clamps scale factor between 0.65 (65%) and 1.40 (140%).
 */
export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1.0;
  return Math.min(1.4, Math.max(0.65, Math.round(scale * 100) / 100));
}

/**
 * Normalizes stored preferences safely.
 */
export function normalizeScreenFitPreferences(
  raw: unknown
): ScreenFitPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SCREEN_FIT_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;

  let mode: ScreenFitMode = 'auto';
  if (
    obj.mode === 'auto' ||
    obj.mode === 'custom' ||
    obj.mode === 'width-lock' ||
    obj.mode === 'standard'
  ) {
    mode = obj.mode;
  }

  const customScale =
    typeof obj.customScale === 'number'
      ? clampScale(obj.customScale)
      : DEFAULT_SCREEN_FIT_PREFERENCES.customScale;

  const safeAreaPadding =
    typeof obj.safeAreaPadding === 'boolean'
      ? obj.safeAreaPadding
      : DEFAULT_SCREEN_FIT_PREFERENCES.safeAreaPadding;

  const compactGutters =
    typeof obj.compactGutters === 'boolean'
      ? obj.compactGutters
      : DEFAULT_SCREEN_FIT_PREFERENCES.compactGutters;

  return {
    mode,
    customScale,
    safeAreaPadding,
    compactGutters,
  };
}

/**
 * Loads preferences from localStorage safely.
 */
export function loadScreenFitPreferences(): ScreenFitPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SCREEN_FIT_PREFERENCES };
    }
    const raw = window.localStorage.getItem(PLATYPI_SCREEN_FIT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCREEN_FIT_PREFERENCES };
    return normalizeScreenFitPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SCREEN_FIT_PREFERENCES };
  }
}

/**
 * Saves preferences to localStorage safely.
 */
export function saveScreenFitPreferences(prefs: ScreenFitPreferences): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      PLATYPI_SCREEN_FIT_STORAGE_KEY,
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore storage quota or access errors
  }
}

/**
 * Calculates the optimal auto-fit scale based on viewport width, height, and device characteristics.
 * Ensures the entire app UI fits onto Android phone screens with zero awkward horizontal truncation.
 */
export function calculateAutoFitScale(params: {
  viewportWidth: number;
  viewportHeight: number;
  isAndroid?: boolean;
  devicePixelRatio?: number;
}): {
  scale: number;
  presetLabel: string;
  reason: string;
  isMobileDevice: boolean;
} {
  const { viewportWidth, viewportHeight, isAndroid = false, devicePixelRatio = 1 } = params;

  const width = Math.max(280, viewportWidth || 1280);
  const height = Math.max(280, viewportHeight || 720);
  const isLandscape = width > height;

  const isMobile =
    isAndroid ||
    width < 768 ||
    (isLandscape && height <= 520 && width <= 960);

  // If on desktop / large monitor, default to 1.0 (unscaled standard)
  if (!isMobile && width >= 1024) {
    return {
      scale: 1.0,
      presetLabel: '100% Standard',
      reason: 'Standard desktop/tablet widescreen display',
      isMobileDevice: false,
    };
  }

  // Mobile landscape (e.g. phone turned sideways: 720x360 or 800x400)
  if (isLandscape && height <= 500) {
    const scale = clampScale(Math.min(0.85, (height / 480) * 0.9));
    return {
      scale,
      presetLabel: `${Math.round(scale * 100)}% Landscape Fit`,
      reason: 'Fitted for low-height mobile landscape screen',
      isMobileDevice: true,
    };
  }

  // Narrow portrait phones:
  // e.g. 320px - 360px (Samsung Galaxy A/S series, compact Androids):
  // 360px / 412px target = ~0.82–0.85x
  if (width <= 360) {
    const scale = 0.8;
    return {
      scale,
      presetLabel: '80% Ultra-Fit',
      reason: 'Fitted for compact phone screen (<=360px) to prevent horizontal overflow',
      isMobileDevice: true,
    };
  }

  // 361px - 390px (e.g. Pixel 4a, iPhone 12/13/14, Xiaomi):
  if (width <= 390) {
    const scale = 0.85;
    return {
      scale,
      presetLabel: '85% Pocket Fit',
      reason: 'Fitted for standard Android smartphone (360px–390px)',
      isMobileDevice: true,
    };
  }

  // 391px - 430px (e.g. Pixel 7/8/9, Galaxy S23/S24+, iPhone Pro Max):
  if (width <= 430) {
    const scale = 0.9;
    return {
      scale,
      presetLabel: '90% Phone Fit',
      reason: 'Fitted for modern Android smartphone width (390px–430px)',
      isMobileDevice: true,
    };
  }

  // 431px - 600px (Large foldables / small tablets / Pi Touch 5"):
  if (width <= 600) {
    const scale = 0.95;
    return {
      scale,
      presetLabel: '95% Balanced Fit',
      reason: 'Fitted for large foldable or compact tablet display',
      isMobileDevice: true,
    };
  }

  // 601px - 900px (Tablets, Pi Touch 7"):
  if (width < 1024) {
    return {
      scale: 1.0,
      presetLabel: '100% Standard',
      reason: 'Standard tablet viewport',
      isMobileDevice: true,
    };
  }

  return {
    scale: 1.0,
    presetLabel: '100% Standard',
    reason: 'Standard display',
    isMobileDevice: false,
  };
}

/**
 * Resolves the actual effective scale multiplier to apply to the workspace.
 */
export function resolveEffectiveScale(params: {
  preferences: ScreenFitPreferences;
  viewportWidth: number;
  viewportHeight: number;
  isAndroid?: boolean;
  devicePixelRatio?: number;
}): {
  effectiveScale: number;
  activeMode: ScreenFitMode;
  label: string;
  autoComputedScale: number;
  isAutoApplied: boolean;
} {
  const { preferences, viewportWidth, viewportHeight, isAndroid = false, devicePixelRatio = 1 } = params;

  const autoResult = calculateAutoFitScale({
    viewportWidth,
    viewportHeight,
    isAndroid,
    devicePixelRatio,
  });

  if (preferences.mode === 'standard') {
    return {
      effectiveScale: 1.0,
      activeMode: 'standard',
      label: '100% (Standard 1:1)',
      autoComputedScale: autoResult.scale,
      isAutoApplied: false,
    };
  }

  if (preferences.mode === 'width-lock') {
    // Width lock dynamically clamps so minimum virtual card width (380px) fits into viewport
    const width = Math.max(280, viewportWidth);
    const calculatedLock = clampScale(width / 412);
    return {
      effectiveScale: calculatedLock,
      activeMode: 'width-lock',
      label: `${Math.round(calculatedLock * 100)}% (Width-Locked)`,
      autoComputedScale: autoResult.scale,
      isAutoApplied: false,
    };
  }

  if (preferences.mode === 'custom') {
    const custom = clampScale(preferences.customScale);
    return {
      effectiveScale: custom,
      activeMode: 'custom',
      label: `${Math.round(custom * 100)}% (Manual Custom)`,
      autoComputedScale: autoResult.scale,
      isAutoApplied: false,
    };
  }

  // Default: 'auto'
  return {
    effectiveScale: autoResult.scale,
    activeMode: 'auto',
    label: `${Math.round(autoResult.scale * 100)}% (Auto-Fitted: ${autoResult.presetLabel})`,
    autoComputedScale: autoResult.scale,
    isAutoApplied: true,
  };
}

/**
 * Formats a scale number into a friendly percentage string, e.g. "88%".
 */
export function formatScalePercent(scale: number): string {
  return `${Math.round(clampScale(scale) * 100)}%`;
}
