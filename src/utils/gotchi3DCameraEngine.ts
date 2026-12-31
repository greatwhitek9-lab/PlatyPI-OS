/**
 * Pure math & gesture state machine for the 360-degree live Gotchi camera rig.
 * Keeps long-press detection, spherical orbit clamping, shortest-arc preset snapping,
 * and zoom bounds deterministic and unit-testable outside Three.js / React.
 */

export const LONG_PRESS_TRIGGER_MS = 360;
export const LONG_PRESS_CANCEL_MOVE_PX = 14;

export const MIN_ORBIT_POLAR_RAD = 0.28; // Overhead inspection (~16 deg from vertical axis)
export const MAX_ORBIT_POLAR_RAD = Math.PI * 0.56; // Slightly upward heroic angle without clipping under plinth
export const MIN_ORBIT_DISTANCE = 2.35;
export const MAX_ORBIT_DISTANCE = 5.8;

export interface GotchiOrbitCameraState {
  /** Continuous horizontal azimuth in radians (0 = straight front +Z, +PI/2 = right profile, PI = back, -PI/2 = left) */
  azimuthRad: number;
  /** Vertical polar angle from +Y axis in radians */
  polarRad: number;
  /** Distance from look target */
  distance: number;
}

export const DEFAULT_GOTCHI_ORBIT_CAMERA: GotchiOrbitCameraState = {
  azimuthRad: 0.24,
  polarRad: 1.36,
  distance: 3.65,
};

export type GotchiCameraPresetId = 'front' | 'right' | 'back' | 'left' | 'top';

export type LongPressPhase = 'idle' | 'charging' | 'engaged' | 'cancelled';

export interface LongPressEvaluation {
  phase: LongPressPhase;
  progress: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Evaluates a pointer hold gesture:
 * - Quick move beyond LONG_PRESS_CANCEL_MOVE_PX before trigger cancels (preserving swipe/hover).
 * - Reaching LONG_PRESS_TRIGGER_MS engages 360° orbit cleanly.
 */
export function evaluateLongPressHold(params: {
  active: boolean;
  alreadyEngaged: boolean;
  elapsedMs: number;
  movedPx: number;
  triggerMs?: number;
  cancelMovePx?: number;
}): LongPressEvaluation {
  const triggerMs = params.triggerMs ?? LONG_PRESS_TRIGGER_MS;
  const cancelMovePx = params.cancelMovePx ?? LONG_PRESS_CANCEL_MOVE_PX;

  if (!params.active) {
    return { phase: 'idle', progress: 0 };
  }
  if (params.alreadyEngaged) {
    return { phase: 'engaged', progress: 1 };
  }
  if (!Number.isFinite(params.movedPx) || params.movedPx > cancelMovePx) {
    return { phase: 'cancelled', progress: 0 };
  }
  const safeElapsed = Number.isFinite(params.elapsedMs) ? Math.max(0, params.elapsedMs) : 0;
  if (safeElapsed >= triggerMs) {
    return { phase: 'engaged', progress: 1 };
  }
  return {
    phase: 'charging',
    progress: clampNumber(safeElapsed / Math.max(1, triggerMs), 0, 0.999),
  };
}

/**
 * Converts a 2D pointer drag delta (pixels) into smooth 360-degree spherical camera motion.
 * Dragging finger/cursor right rotates the camera around the Gotchi cleanly without azimuth gimbal lock.
 */
export function applyOrbitDragDelta(
  state: GotchiOrbitCameraState,
  dxPx: number,
  dyPx: number,
  viewportSpanPx: number = 380
): GotchiOrbitCameraState {
  const span = Math.max(140, Number.isFinite(viewportSpanPx) ? viewportSpanPx : 380);
  const safeDx = Number.isFinite(dxPx) ? dxPx : 0;
  const safeDy = Number.isFinite(dyPx) ? dyPx : 0;

  // Full container width drag yields ~300 degrees horizontal orbit for brisk 1-swipe 360 inspection
  const yawRadDelta = -(safeDx / span) * (Math.PI * 1.65);
  const pitchRadDelta = -(safeDy / span) * (Math.PI * 0.95);

  return {
    azimuthRad: state.azimuthRad + yawRadDelta,
    polarRad: clampNumber(
      state.polarRad + pitchRadDelta,
      MIN_ORBIT_POLAR_RAD,
      MAX_ORBIT_POLAR_RAD
    ),
    distance: clampNumber(state.distance, MIN_ORBIT_DISTANCE, MAX_ORBIT_DISTANCE),
  };
}

export function applyOrbitZoomDelta(
  state: GotchiOrbitCameraState,
  distanceDelta: number
): GotchiOrbitCameraState {
  const safeDelta = Number.isFinite(distanceDelta) ? distanceDelta : 0;
  return {
    ...state,
    distance: clampNumber(state.distance + safeDelta, MIN_ORBIT_DISTANCE, MAX_ORBIT_DISTANCE),
  };
}

/** Normalizes any continuous azimuth angle (radians) to [0, 360) integer degrees. */
export function getNormalizedAzimuthDeg(azimuthRad: number): number {
  if (!Number.isFinite(azimuthRad)) return 0;
  const deg = ((azimuthRad * 180) / Math.PI) % 360;
  const positive = (deg + 360) % 360;
  return Math.round(positive) % 360;
}

/** Human-readable camera vantage label for the current 360° bearing. */
export function describeCameraFacingLabel(azimuthDeg: number, polarRad?: number): string {
  if (typeof polarRad === 'number' && Number.isFinite(polarRad) && polarRad < 0.62) {
    return 'Overhead';
  }
  const d = ((Math.round(azimuthDeg) % 360) + 360) % 360;
  if (d >= 337.5 || d < 22.5) return 'Front';
  if (d < 67.5) return 'Front-Right';
  if (d < 112.5) return 'Right Side';
  if (d < 157.5) return 'Back-Right';
  if (d < 202.5) return 'Rear View';
  if (d < 247.5) return 'Back-Left';
  if (d < 292.5) return 'Left Side';
  return 'Front-Left';
}

/** Computes the closest equivalent target angle so presets take the shortest 360° path. */
export function shortestAngularTarget(currentRad: number, desiredNormalizedRad: number): number {
  const twoPi = Math.PI * 2;
  const curMod = ((currentRad % twoPi) + twoPi) % twoPi;
  const desMod = ((desiredNormalizedRad % twoPi) + twoPi) % twoPi;
  let diff = desMod - curMod;
  if (diff > Math.PI) diff -= twoPi;
  if (diff < -Math.PI) diff += twoPi;
  return currentRad + diff;
}

export function getOrbitPresetState(
  preset: GotchiCameraPresetId,
  currentState: GotchiOrbitCameraState
): GotchiOrbitCameraState {
  switch (preset) {
    case 'front':
      return {
        azimuthRad: shortestAngularTarget(currentState.azimuthRad, 0),
        polarRad: 1.38,
        distance: 3.65,
      };
    case 'right':
      return {
        azimuthRad: shortestAngularTarget(currentState.azimuthRad, Math.PI * 0.5),
        polarRad: 1.36,
        distance: 3.65,
      };
    case 'back':
      return {
        azimuthRad: shortestAngularTarget(currentState.azimuthRad, Math.PI),
        polarRad: 1.34,
        distance: 3.7,
      };
    case 'left':
      return {
        azimuthRad: shortestAngularTarget(currentState.azimuthRad, Math.PI * 1.5),
        polarRad: 1.36,
        distance: 3.65,
      };
    case 'top':
      return {
        azimuthRad: currentState.azimuthRad,
        polarRad: 0.48,
        distance: 3.9,
      };
  }
}

/** Converts spherical orbit coordinates around lookTargetY into Cartesian camera XYZ. */
export function sphericalToCartesian(
  state: GotchiOrbitCameraState,
  targetY: number = 0.85
): { x: number; y: number; z: number } {
  const polar = clampNumber(state.polarRad, MIN_ORBIT_POLAR_RAD, MAX_ORBIT_POLAR_RAD);
  const dist = clampNumber(state.distance, MIN_ORBIT_DISTANCE, MAX_ORBIT_DISTANCE);
  const sinPolar = Math.sin(polar);
  return {
    x: dist * sinPolar * Math.sin(state.azimuthRad),
    y: targetY + dist * Math.cos(polar),
    z: dist * sinPolar * Math.cos(state.azimuthRad),
  };
}
