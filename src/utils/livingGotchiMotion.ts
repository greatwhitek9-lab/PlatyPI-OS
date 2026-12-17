import { CompanionId, CompanionMood } from '../data/seedData';

export type LivingActionState =
  | 'idle'
  | 'pet'
  | 'feed'
  | 'play'
  | 'rest'
  | 'skill'
  | 'evolve';

export interface EyeLandmark {
  /** Normalized horizontal coordinate [0..1] in source square artwork */
  x: number;
  /** Normalized vertical coordinate [0..1] in source square artwork */
  y: number;
  /** Horizontal eyelid radius (normalized) */
  rx: number;
  /** Vertical eyelid radius (normalized) */
  ry: number;
  /** Lid fur/scale tint matching surrounding skin */
  lidColor: string;
  /** Catchlight tint */
  catchlightColor: string;
}

export interface CyberOpticLandmark {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface VisorGlintLandmark {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface SpeciesLivingRig {
  /** Breathing period in seconds */
  breathPeriodSec: number;
  /** Vertical chest breath amplitude (normalized to canvas height) */
  breathAmpY: number;
  /** Horizontal chest expansion amplitude (scale ratio) */
  breathAmpScaleX: number;
  /** Head/upper-body subtle sway period in seconds */
  swayPeriodSec: number;
  /** Head sway amplitude (normalized to canvas width) */
  swayAmpX: number;
  /** Micro head-nod/ear-crest lag amplitude (normalized) */
  crestLagY: number;
  /** Seconds between natural organic blinks */
  blinkIntervalSec: number;
  /** Normalized Y below which feet & pedestal remain 100% locked/anchored */
  pedestalY: number;
  /** Normalized Y of chest center (peak breathing expansion) */
  chestY: number;
  /** Normalized Y of head pivot (peak gaze & sway responsiveness) */
  headY: number;
  /** Ambient studio lighting rim hue */
  auraColor: string;
  /** Natural eyes for organic blinking & gaze catchlights */
  eyes: EyeLandmark[];
  /** Optional cybernetic monocle lens (e.g., Dingogotchi) */
  optic?: CyberOpticLandmark;
  /** Optional glowing visor/shield/glasses sweep */
  visor?: VisorGlintLandmark;
}

export const SPECIES_LIVING_RIGS: Record<CompanionId, SpeciesLivingRig> = {
  platygotchi: {
    breathPeriodSec: 3.3,
    breathAmpY: 0.0095,
    breathAmpScaleX: 0.015,
    swayPeriodSec: 5.4,
    swayAmpX: 0.0085,
    crestLagY: 0.0045,
    blinkIntervalSec: 4.1,
    pedestalY: 0.79,
    chestY: 0.56,
    headY: 0.29,
    auraColor: '#14b8a6',
    eyes: [
      {
        x: 0.322,
        y: 0.256,
        rx: 0.018,
        ry: 0.015,
        lidColor: '#7a4d2f',
        catchlightColor: '#fff7ed',
      },
      {
        x: 0.431,
        y: 0.262,
        rx: 0.024,
        ry: 0.019,
        lidColor: '#7a4d2f',
        catchlightColor: '#fff7ed',
      },
    ],
  },
  koalagotchi: {
    breathPeriodSec: 3.9,
    breathAmpY: 0.0085,
    breathAmpScaleX: 0.014,
    swayPeriodSec: 6.1,
    swayAmpX: 0.0095,
    crestLagY: 0.004,
    blinkIntervalSec: 4.6,
    pedestalY: 0.8,
    chestY: 0.58,
    headY: 0.31,
    auraColor: '#38bdf8',
    eyes: [
      {
        x: 0.473,
        y: 0.312,
        rx: 0.022,
        ry: 0.017,
        lidColor: '#7c7f85',
        catchlightColor: '#f8fafc',
      },
      {
        x: 0.605,
        y: 0.312,
        rx: 0.02,
        ry: 0.016,
        lidColor: '#7c7f85',
        catchlightColor: '#f8fafc',
      },
    ],
  },
  gatorgotchi: {
    breathPeriodSec: 3.7,
    breathAmpY: 0.009,
    breathAmpScaleX: 0.017,
    swayPeriodSec: 6.4,
    swayAmpX: 0.0065,
    crestLagY: 0.0035,
    blinkIntervalSec: 5.2,
    pedestalY: 0.79,
    chestY: 0.54,
    headY: 0.2,
    auraColor: '#f59e0b',
    eyes: [
      {
        x: 0.405,
        y: 0.123,
        rx: 0.02,
        ry: 0.014,
        lidColor: '#566047',
        catchlightColor: '#fef3c7',
      },
      {
        x: 0.52,
        y: 0.122,
        rx: 0.024,
        ry: 0.016,
        lidColor: '#566047',
        catchlightColor: '#fef3c7',
      },
    ],
    visor: {
      x: 0.462,
      y: 0.122,
      w: 0.19,
      h: 0.052,
      color: '#fbbf24',
    },
  },
  dingogotchi: {
    breathPeriodSec: 3.0,
    breathAmpY: 0.009,
    breathAmpScaleX: 0.014,
    swayPeriodSec: 4.9,
    swayAmpX: 0.009,
    crestLagY: 0.005,
    blinkIntervalSec: 3.8,
    pedestalY: 0.77,
    chestY: 0.52,
    headY: 0.27,
    auraColor: '#e65c2e',
    eyes: [
      {
        x: 0.609,
        y: 0.261,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#bf8549',
        catchlightColor: '#fffbeb',
      },
    ],
    optic: {
      x: 0.697,
      y: 0.261,
      r: 0.031,
      color: '#f59e0b',
    },
  },
  echidnagotchi: {
    breathPeriodSec: 3.4,
    breathAmpY: 0.0085,
    breathAmpScaleX: 0.016,
    swayPeriodSec: 5.7,
    swayAmpX: 0.007,
    crestLagY: 0.004,
    blinkIntervalSec: 4.4,
    pedestalY: 0.77,
    chestY: 0.54,
    headY: 0.27,
    auraColor: '#06b6d4',
    eyes: [
      {
        x: 0.491,
        y: 0.256,
        rx: 0.019,
        ry: 0.014,
        lidColor: '#292624',
        catchlightColor: '#e0f2fe',
      },
      {
        x: 0.591,
        y: 0.259,
        rx: 0.016,
        ry: 0.013,
        lidColor: '#292624',
        catchlightColor: '#e0f2fe',
      },
    ],
    visor: {
      x: 0.618,
      y: 0.398,
      w: 0.092,
      h: 0.105,
      color: '#38bdf8',
    },
  },
  wombatgotchi: {
    breathPeriodSec: 4.1,
    breathAmpY: 0.008,
    breathAmpScaleX: 0.016,
    swayPeriodSec: 6.2,
    swayAmpX: 0.0075,
    crestLagY: 0.0035,
    blinkIntervalSec: 5.0,
    pedestalY: 0.79,
    chestY: 0.54,
    headY: 0.23,
    auraColor: '#2dd4bf',
    eyes: [],
    visor: {
      x: 0.548,
      y: 0.196,
      w: 0.185,
      h: 0.07,
      color: '#2dd4bf',
    },
  },
  tassiegotchi: {
    breathPeriodSec: 3.1,
    breathAmpY: 0.009,
    breathAmpScaleX: 0.015,
    swayPeriodSec: 5.0,
    swayAmpX: 0.0085,
    crestLagY: 0.0045,
    blinkIntervalSec: 3.9,
    pedestalY: 0.78,
    chestY: 0.54,
    headY: 0.27,
    auraColor: '#f59e0b',
    eyes: [
      {
        x: 0.575,
        y: 0.295,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#262930',
        catchlightColor: '#fef3c7',
      },
    ],
    optic: {
      x: 0.34,
      y: 0.285,
      r: 0.036,
      color: '#14b8a6',
    },
  },
  cassogotchi: {
    breathPeriodSec: 3.2,
    breathAmpY: 0.009,
    breathAmpScaleX: 0.015,
    swayPeriodSec: 5.2,
    swayAmpX: 0.008,
    crestLagY: 0.004,
    blinkIntervalSec: 4.0,
    pedestalY: 0.78,
    chestY: 0.54,
    headY: 0.25,
    auraColor: '#0284c7',
    eyes: [
      {
        x: 0.44,
        y: 0.26,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#0c4a6e',
        catchlightColor: '#e0f2fe',
      },
      {
        x: 0.56,
        y: 0.26,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#0c4a6e',
        catchlightColor: '#e0f2fe',
      },
    ],
    visor: {
      x: 0.5,
      y: 0.25,
      w: 0.22,
      h: 0.06,
      color: '#0284c7',
    },
  },
  netgotchi: {
    breathPeriodSec: 3.2,
    breathAmpY: 0.009,
    breathAmpScaleX: 0.015,
    swayPeriodSec: 5.2,
    swayAmpX: 0.008,
    crestLagY: 0.004,
    blinkIntervalSec: 4.0,
    pedestalY: 0.78,
    chestY: 0.54,
    headY: 0.25,
    auraColor: '#0284c7',
    eyes: [
      {
        x: 0.44,
        y: 0.26,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#0c4a6e',
        catchlightColor: '#e0f2fe',
      },
      {
        x: 0.56,
        y: 0.26,
        rx: 0.02,
        ry: 0.015,
        lidColor: '#0c4a6e',
        catchlightColor: '#e0f2fe',
      },
    ],
    visor: {
      x: 0.5,
      y: 0.25,
      w: 0.22,
      h: 0.06,
      color: '#0284c7',
    },
  },
};

export interface LivingPose {
  /** Signed breathing cycle [-1..1] */
  breathCycle: number;
  /** Vertical upper-body lift (normalized) */
  bodyLiftY: number;
  /** Horizontal chest expansion ratio (e.g. 0.015) */
  chestExpandX: number;
  /** Horizontal head sway + cursor gaze lean (normalized) */
  headShiftX: number;
  /** Vertical head nod + action bounce (normalized) */
  headShiftY: number;
  /** Head micro-tilt in radians */
  headTiltRad: number;
  /** Blink closure factor [0..1] (0 = open, 1 = fully closed) */
  blinkFactor: number;
  /** Subtle optic/visor pulse intensity [0..1] */
  opticPulse: number;
  /** Gaze look-offset [-1..1] */
  gazeX: number;
  gazeY: number;
  /** Transient excitement glow [0..1] for pet/skill/evolve */
  actionGlow: number;
}

export interface SliceDeformation {
  dx: number;
  dy: number;
  scaleX: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic organic blink curve. Returns 0 when eyes are open and rises
 * smoothly to 1 for a crisp ~160ms blink (with occasional natural double-blinks).
 */
export function computeBlinkFactor(
  timeSec: number,
  intervalSec: number,
  action: LivingActionState,
  mood: CompanionMood,
  reducedMotion: boolean
): number {
  if (reducedMotion) return 0;
  if (action === 'rest') {
    // Soft half-closed sleepy eyelids during rest
    return 0.78 + 0.12 * Math.sin(timeSec * 1.4);
  }
  if (action === 'pet') {
    // Happy gentle squint while being petted
    return 0.65;
  }

  const safeInterval = Math.max(1.8, intervalSec);
  const cycleIndex = Math.floor(timeSec / safeInterval);
  const localT = timeSec - cycleIndex * safeInterval;
  const blinkDuration = mood === 'sleepy' ? 0.24 : 0.17;
  const blinkStart = safeInterval * 0.62;

  const evalPulse = (start: number, dur: number) => {
    if (localT < start || localT > start + dur) return 0;
    const u = (localT - start) / dur;
    // Fast close, slightly gentler open
    return u < 0.42 ? smoothstep(0, 0.42, u) : 1 - smoothstep(0.42, 1, u);
  };

  let factor = evalPulse(blinkStart, blinkDuration);
  // Every 4th cycle, add a realistic quick double-blink
  if (cycleIndex % 4 === 2) {
    factor = Math.max(factor, evalPulse(blinkStart + blinkDuration + 0.11, blinkDuration * 0.9));
  }
  return clamp(factor, 0, 1);
}

/**
 * Computes full organic pose parameters for the current animation frame.
 * Pure, deterministic, and strictly bounded so the character feels alive without jitter.
 */
export function computeLivingPose(params: {
  companionId: CompanionId;
  timeSec: number;
  action: LivingActionState;
  actionProgress: number; // 0..1 while an action is playing, 0 when idle
  mood: CompanionMood;
  pointerX: number; // -1..1
  pointerY: number; // -1..1
  reducedMotion: boolean;
}): LivingPose {
  const {
    companionId,
    timeSec,
    action,
    actionProgress,
    mood,
    pointerX,
    pointerY,
    reducedMotion,
  } = params;
  const rig = SPECIES_LIVING_RIGS[companionId];

  if (reducedMotion) {
    return {
      breathCycle: 0,
      bodyLiftY: 0,
      chestExpandX: 0,
      headShiftX: 0,
      headShiftY: 0,
      headTiltRad: 0,
      blinkFactor: 0,
      opticPulse: 0.35,
      gazeX: 0,
      gazeY: 0,
      actionGlow: 0,
    };
  }

  const moodTempo =
    mood === 'energized' ? 1.18 : mood === 'sleepy' ? 0.72 : mood === 'focused' ? 0.95 : 1.0;

  const breathPhase = (timeSec * moodTempo * Math.PI * 2) / rig.breathPeriodSec;
  const breathCycle = Math.sin(breathPhase);
  // Subtle secondary harmonic makes inhale/exhale feel biological instead of robotic sine
  const breathOrganic = breathCycle * 0.82 + Math.sin(breathPhase * 2 - 0.6) * 0.18;

  const swayPhase = (timeSec * Math.PI * 2) / rig.swayPeriodSec;
  const idleSwayX = Math.sin(swayPhase) * rig.swayAmpX + Math.sin(swayPhase * 0.5 + 1.1) * (rig.swayAmpX * 0.35);

  const gazeX = clamp(pointerX, -1, 1);
  const gazeY = clamp(pointerY, -1, 1);

  const p = clamp(actionProgress, 0, 1);
  const envelope = Math.sin(p * Math.PI); // Smoothly enters & exits 0 -> 1 -> 0

  let actionLiftY = 0;
  let actionShiftX = 0;
  let actionChestScale = 0;
  let actionTilt = 0;
  let actionGlow = 0;

  if (action === 'pet') {
    actionLiftY = -0.011 * Math.sin(p * Math.PI * 2) * envelope;
    actionShiftX = Math.sin(p * Math.PI * 3) * 0.012 * envelope;
    actionTilt = Math.sin(p * Math.PI * 2) * 0.045 * envelope;
    actionGlow = 0.55 * envelope;
  } else if (action === 'feed') {
    // Happy rhythmic munch bounce
    actionLiftY = -Math.abs(Math.sin(p * Math.PI * 3)) * 0.022 * (1 - p * 0.35);
    actionChestScale = 0.022 * Math.sin(p * Math.PI * 3) * envelope;
    actionGlow = 0.4 * envelope;
  } else if (action === 'play') {
    // Energetic sparring hop & lean
    actionLiftY = -Math.abs(Math.sin(p * Math.PI * 2)) * 0.032;
    actionShiftX = Math.sin(p * Math.PI * 2) * 0.018;
    actionTilt = Math.sin(p * Math.PI * 2) * 0.055;
    actionGlow = 0.5 * envelope;
  } else if (action === 'rest') {
    // Deep calm exhale slump
    actionLiftY = 0.01 * envelope;
    actionChestScale = -0.008 * envelope;
  } else if (action === 'skill') {
    // Focused tactical surge
    actionLiftY = -0.02 * envelope;
    actionChestScale = 0.018 * envelope;
    actionGlow = 0.72 * envelope;
  } else if (action === 'evolve') {
    // Dramatic power rise
    actionLiftY = -0.028 * envelope;
    actionChestScale = 0.028 * envelope;
    actionGlow = 0.95 * envelope;
  }

  const bodyLiftY = -breathOrganic * rig.breathAmpY + actionLiftY;
  const chestExpandX = breathOrganic * rig.breathAmpScaleX + actionChestScale;
  const headShiftX = idleSwayX + gazeX * 0.014 + actionShiftX;
  const headShiftY =
    bodyLiftY - Math.sin(breathPhase - 0.55) * rig.crestLagY + gazeY * 0.007;
  const headTiltRad = idleSwayX * 1.9 + gazeX * 0.024 + actionTilt;

  const blinkFactor = computeBlinkFactor(
    timeSec,
    rig.blinkIntervalSec,
    action,
    mood,
    reducedMotion
  );

  const opticPulse = 0.5 + 0.5 * Math.sin(timeSec * 2.4 + (action !== 'idle' ? 1.2 : 0));

  return {
    breathCycle: breathOrganic,
    bodyLiftY,
    chestExpandX,
    headShiftX,
    headShiftY,
    headTiltRad,
    blinkFactor,
    opticPulse,
    gazeX,
    gazeY,
    actionGlow,
  };
}

/**
 * Computes per-horizontal-slice deformation for a normalized vertical position yNorm [0..1].
 * Crucially, everything at or below `rig.pedestalY` returns exact zero displacement and
 * unit scale so feet & stone/metal pedestals remain solidly planted on the studio floor.
 */
export function computeSliceDeformation(
  yNorm: number,
  rig: SpeciesLivingRig,
  pose: LivingPose
): SliceDeformation {
  if (yNorm >= rig.pedestalY) {
    return { dx: 0, dy: 0, scaleX: 1 };
  }

  // Smooth ground-to-torso ramp: 0 at pedestal, 1 at chest & above
  const groundLiftWeight = smoothstep(rig.pedestalY, rig.chestY - 0.06, yNorm);

  // Bell-shaped ribcage expansion peaking around chestY
  const chestDist = (yNorm - rig.chestY) / 0.24;
  const chestBell = Math.exp(-chestDist * chestDist) * smoothstep(rig.pedestalY, rig.pedestalY - 0.14, yNorm);

  // Upper-body / head sway weight increasing toward crown & ears/antenna
  const headWeight = smoothstep(rig.chestY + 0.14, rig.headY - 0.12, yNorm);

  // Rotational shear contribution from micro head-tilt around chest pivot
  const pivotDy = Math.max(0, rig.chestY - yNorm);
  const tiltShiftX = Math.sin(pose.headTiltRad) * pivotDy * 0.45 * headWeight;

  const dx = pose.headShiftX * headWeight + tiltShiftX;
  const dy =
    pose.bodyLiftY * groundLiftWeight +
    (pose.headShiftY - pose.bodyLiftY) * headWeight;
  const scaleX = 1 + pose.chestExpandX * chestBell;

  return { dx, dy, scaleX };
}

/**
 * Maps a normalized landmark coordinate (e.g., an eye or visor center) through the
 * exact same slice deformation so eyelids, catchlights, and optic glints stay locked
 * pixel-for-pixel onto the moving portrait.
 */
export function transformLandmarkPoint(
  xNorm: number,
  yNorm: number,
  rig: SpeciesLivingRig,
  pose: LivingPose
): { x: number; y: number } {
  const def = computeSliceDeformation(yNorm, rig, pose);
  const x = 0.5 + (xNorm - 0.5) * def.scaleX + def.dx;
  const y = yNorm + def.dy;
  return { x, y };
}
