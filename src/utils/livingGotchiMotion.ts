import { CompanionId, CompanionMood } from '../data/seedData';
import { getGotchiHeadAnchor, type GotchiModelTier } from './gotchiHeadAnchors';

export type LivingActionState =
  | 'idle'
  | 'walk'
  | 'roar'
  | 'yawn'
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

export interface MouthLandmark {
  /** Normalized horizontal center [0..1] in source square artwork */
  x: number;
  /** Normalized vertical center [0..1] in source square artwork */
  y: number;
  /** Mouth width (normalized) */
  w: number;
  /** Mouth height when open (normalized) */
  h: number;
  /** Interior mouth shadow tint */
  interiorColor: string;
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
  /** Gentle whole-body idle float/breath bounce (normalized to canvas height) */
  breathAmpY: number;
  /** Subtle uniform breathing scale (ratio, <= 0.016 to prevent any distortion) */
  breathAmpScale: number;
  /** Natural idle sway/weight-shift period in seconds */
  swayPeriodSec: number;
  /** Idle roaming stride span (normalized horizontal fraction) */
  roamSpanX: number;
  /** Walking stride cadence in steps/sec */
  walkCadenceHz: number;
  /** Seconds between natural organic blinks */
  blinkIntervalSec: number;
  /** Normalized Y near feet contact plane for dynamic stage shadow */
  footPlaneY: number;
  /** Normalized Y of torso/pivot center (uniform scale & tilt anchor) */
  pivotY: number;
  /** Normalized Y of hip joint dividing upper torso from articulated legs */
  hipY?: number;
  /** Horizontal offset from center (normalized) to each hip pivot */
  legPivotOffsetX?: number;
  /** Normalized Y of head landmark center */
  headY: number;
  /** Ambient studio lighting rim hue */
  auraColor: string;
  /** Natural eyes for organic blinking & gaze catchlights */
  eyes: EyeLandmark[];
  /** Mouth/snout/beak center for roaring & yawning */
  mouth: MouthLandmark;
  /** Optional cybernetic monocle lens (e.g., Dingogotchi, Tassiegotchi) */
  optic?: CyberOpticLandmark;
  /** Optional glowing visor/shield/glasses sweep */
  visor?: VisorGlintLandmark;
}

export const SPECIES_LIVING_RIGS: Record<CompanionId, SpeciesLivingRig> = {
  platygotchi: {
    breathPeriodSec: 3.1,
    breathAmpY: 0.009,
    breathAmpScale: 0.012,
    swayPeriodSec: 4.2,
    roamSpanX: 0.16,
    walkCadenceHz: 1.85,
    blinkIntervalSec: 3.6,
    footPlaneY: 0.82,
    pivotY: 0.62,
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
    mouth: { x: 0.335, y: 0.338, w: 0.068, h: 0.044, interiorColor: '#3b1d1a' },
  },
  koalagotchi: {
    breathPeriodSec: 3.4,
    breathAmpY: 0.0085,
    breathAmpScale: 0.012,
    swayPeriodSec: 4.4,
    roamSpanX: 0.15,
    walkCadenceHz: 1.65,
    blinkIntervalSec: 3.9,
    footPlaneY: 0.825,
    pivotY: 0.62,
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
    mouth: { x: 0.54, y: 0.402, w: 0.056, h: 0.04, interiorColor: '#271923' },
  },
  gatorgotchi: {
    breathPeriodSec: 3.3,
    breathAmpY: 0.009,
    breathAmpScale: 0.013,
    swayPeriodSec: 4.6,
    roamSpanX: 0.17,
    walkCadenceHz: 1.7,
    blinkIntervalSec: 4.2,
    footPlaneY: 0.82,
    pivotY: 0.58,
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
    mouth: { x: 0.445, y: 0.188, w: 0.088, h: 0.052, interiorColor: '#451515' },
    visor: {
      x: 0.462,
      y: 0.122,
      w: 0.19,
      h: 0.052,
      color: '#fbbf24',
    },
  },
  dingogotchi: {
    breathPeriodSec: 2.8,
    breathAmpY: 0.01,
    breathAmpScale: 0.013,
    swayPeriodSec: 3.7,
    roamSpanX: 0.19,
    walkCadenceHz: 2.1,
    blinkIntervalSec: 3.4,
    footPlaneY: 0.81,
    pivotY: 0.58,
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
    mouth: { x: 0.635, y: 0.342, w: 0.068, h: 0.048, interiorColor: '#3f1515' },
    optic: {
      x: 0.697,
      y: 0.261,
      r: 0.031,
      color: '#f59e0b',
    },
  },
  echidnagotchi: {
    breathPeriodSec: 3.2,
    breathAmpY: 0.0085,
    breathAmpScale: 0.012,
    swayPeriodSec: 4.1,
    roamSpanX: 0.15,
    walkCadenceHz: 1.75,
    blinkIntervalSec: 3.8,
    footPlaneY: 0.81,
    pivotY: 0.59,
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
    mouth: { x: 0.535, y: 0.346, w: 0.052, h: 0.038, interiorColor: '#1e1b24' },
    visor: {
      x: 0.618,
      y: 0.398,
      w: 0.092,
      h: 0.105,
      color: '#38bdf8',
    },
  },
  wombatgotchi: {
    breathPeriodSec: 3.5,
    breathAmpY: 0.008,
    breathAmpScale: 0.012,
    swayPeriodSec: 4.5,
    roamSpanX: 0.14,
    walkCadenceHz: 1.55,
    blinkIntervalSec: 4.1,
    footPlaneY: 0.82,
    pivotY: 0.6,
    headY: 0.23,
    auraColor: '#2dd4bf',
    eyes: [],
    mouth: { x: 0.548, y: 0.292, w: 0.068, h: 0.044, interiorColor: '#251a1d' },
    visor: {
      x: 0.548,
      y: 0.196,
      w: 0.185,
      h: 0.07,
      color: '#2dd4bf',
    },
  },
  tassiegotchi: {
    breathPeriodSec: 2.8,
    breathAmpY: 0.0095,
    breathAmpScale: 0.013,
    swayPeriodSec: 3.8,
    roamSpanX: 0.18,
    walkCadenceHz: 2.05,
    blinkIntervalSec: 3.5,
    footPlaneY: 0.815,
    pivotY: 0.59,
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
    mouth: { x: 0.475, y: 0.376, w: 0.074, h: 0.05, interiorColor: '#3f1515' },
    optic: {
      x: 0.34,
      y: 0.285,
      r: 0.036,
      color: '#14b8a6',
    },
  },
  cassogotchi: {
    breathPeriodSec: 2.9,
    breathAmpY: 0.009,
    breathAmpScale: 0.012,
    swayPeriodSec: 3.9,
    roamSpanX: 0.17,
    walkCadenceHz: 1.95,
    blinkIntervalSec: 3.6,
    footPlaneY: 0.815,
    pivotY: 0.59,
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
    mouth: { x: 0.5, y: 0.346, w: 0.064, h: 0.044, interiorColor: '#1e1b29' },
    visor: {
      x: 0.5,
      y: 0.25,
      w: 0.22,
      h: 0.06,
      color: '#0284c7',
    },
  },
  netgotchi: {
    breathPeriodSec: 2.9,
    breathAmpY: 0.009,
    breathAmpScale: 0.012,
    swayPeriodSec: 3.9,
    roamSpanX: 0.17,
    walkCadenceHz: 1.95,
    blinkIntervalSec: 3.6,
    footPlaneY: 0.815,
    pivotY: 0.59,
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
    mouth: { x: 0.5, y: 0.346, w: 0.064, h: 0.044, interiorColor: '#1e1b29' },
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
  /** Whole-body horizontal roam position across open stage (normalized) */
  walkX: number;
  /** Whole-body vertical lift/stride hop/bounce (normalized, negative = up) */
  walkY: number;
  /** Strictly uniform aspect-preserving scale factor (same for X and Y) */
  uniformScale: number;
  /** Whole-body fluid rotation/tilt in radians around rig.pivotY */
  bodyTiltRad: number;
  /** Vertical upper-body breath float (normalized) */
  bodyLiftY: number;
  /** Deprecated alias kept equal to uniformScale - 1 for test/telemetry compat */
  chestExpandX: number;
  /** Head gaze horizontal lean (normalized) */
  headShiftX: number;
  /** Head gaze vertical lean (normalized) */
  headShiftY: number;
  /** Head tilt in radians */
  headTiltRad: number;
  /** Blink closure factor [0..1] (0 = open, 1 = fully closed) */
  blinkFactor: number;
  /** Roar intensity [0..1] (sonic flare, jaw open, shockwaves) */
  roarIntensity: number;
  /** Yawn intensity [0..1] (drowsy stretch, open mouth, sleepy mist) */
  yawnIntensity: number;
  /** Walking speed [0..1] for footstep dust particles & stride cadence */
  walkActivity: number;
  /** Stride step phase [0..1) */
  walkPhase: number;
  /** Articulated left leg vertical lift [0..1 normalized to canvas height] */
  leftLegLiftY: number;
  /** Articulated left leg horizontal stride offset (normalized) */
  leftLegSwingX: number;
  /** Articulated left leg rotation in radians */
  leftLegRotRad: number;
  /** Articulated right leg vertical lift [0..1 normalized to canvas height] */
  rightLegLiftY: number;
  /** Articulated right leg horizontal stride offset (normalized) */
  rightLegSwingX: number;
  /** Articulated right leg rotation in radians */
  rightLegRotRad: number;
  /** Articulated lower jaw / beak opening factor [0..1] */
  jawOpenNorm: number;
  /** Subtle screen shake from roaring/evolving (normalized) */
  cameraShakeX: number;
  cameraShakeY: number;
  /** Subtle optic/visor pulse intensity [0..1] */
  opticPulse: number;
  /** Gaze look-offset [-1..1] */
  gazeX: number;
  gazeY: number;
  /** Transient excitement glow [0..1] */
  actionGlow: number;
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
 * smoothly to 1 for a crisp ~170ms blink (with occasional natural double-blinks),
 * soft sleepy squinting during rest/yawn, and fierce open glare during roar.
 */
export function computeBlinkFactor(
  timeSec: number,
  intervalSec: number,
  action: LivingActionState,
  mood: CompanionMood,
  reducedMotion: boolean,
  yawnIntensity = 0
): number {
  if (reducedMotion) return 0;
  if (action === 'roar') {
    return 0;
  }
  if (action === 'rest') {
    return 0.8 + 0.12 * Math.sin(timeSec * 1.4);
  }
  if (action === 'pet') {
    return 0.68;
  }
  if (action === 'yawn' || yawnIntensity > 0.12) {
    return clamp(0.18 + yawnIntensity * 0.72, 0, 0.92);
  }

  const safeInterval = Math.max(1.8, intervalSec);
  const cycleIndex = Math.floor(timeSec / safeInterval);
  const localT = timeSec - cycleIndex * safeInterval;
  const blinkDuration = mood === 'sleepy' ? 0.24 : 0.17;
  const blinkStart = safeInterval * 0.58;

  const evalPulse = (start: number, dur: number) => {
    if (localT < start || localT > start + dur) return 0;
    const u = (localT - start) / dur;
    return u < 0.42 ? smoothstep(0, 0.42, u) : 1 - smoothstep(0.42, 1, u);
  };

  let factor = evalPulse(blinkStart, blinkDuration);
  if (cycleIndex % 3 === 1) {
    factor = Math.max(factor, evalPulse(blinkStart + blinkDuration + 0.1, blinkDuration * 0.88));
  }
  return clamp(factor, 0, 1);
}

/**
 * Computes full, distortion-free, fluid character pose for the current frame.
 * Zero horizontal/vertical slice stretching; moves as one cohesive character across the stage.
 */
export function computeLivingPose(params: {
  companionId: CompanionId;
  timeSec: number;
  action: LivingActionState;
  actionProgress: number;
  mood: CompanionMood;
  pointerX: number;
  pointerY: number;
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
      walkX: 0,
      walkY: 0,
      uniformScale: 1,
      bodyTiltRad: 0,
      bodyLiftY: 0,
      chestExpandX: 0,
      headShiftX: 0,
      headShiftY: 0,
      headTiltRad: 0,
      blinkFactor: 0,
      roarIntensity: 0,
      yawnIntensity: 0,
      walkActivity: 0,
      walkPhase: 0,
      leftLegLiftY: 0,
      leftLegSwingX: 0,
      leftLegRotRad: 0,
      rightLegLiftY: 0,
      rightLegSwingX: 0,
      rightLegRotRad: 0,
      jawOpenNorm: 0,
      cameraShakeX: 0,
      cameraShakeY: 0,
      opticPulse: 0.35,
      gazeX: 0,
      gazeY: 0,
      actionGlow: 0,
    };
  }

  const moodTempo =
    mood === 'energized' ? 1.2 : mood === 'sleepy' ? 0.74 : mood === 'focused' ? 0.98 : 1.04;
  const breathPhase = (timeSec * moodTempo * Math.PI * 2) / rig.breathPeriodSec;
  const breathCycle = Math.sin(breathPhase);
  const breathOrganic = breathCycle * 0.82 + Math.sin(breathPhase * 2 - 0.5) * 0.18;

  const swayPhase = (timeSec * Math.PI * 2) / rig.swayPeriodSec;
  const gentleTilt = Math.sin(swayPhase) * 0.024 + Math.sin(swayPhase * 0.5 + 1.1) * 0.009;

  // Front-loaded autonomous 12.0s life cycle so walking, yawning, roaring, and blinking
  // visibly happen on stage without requiring any command buttons.
  const lifePeriod = 12.0;
  const lifeT = ((timeSec % lifePeriod) + lifePeriod) % lifePeriod;

  let walkX = 0;
  let walkY = -breathOrganic * rig.breathAmpY;
  let uniformScale = 1 + breathOrganic * rig.breathAmpScale;
  let bodyTiltRad = gentleTilt;
  let roarIntensity = 0;
  let yawnIntensity = 0;
  let walkActivity = 0;
  let cameraShakeX = 0;
  let cameraShakeY = 0;
  let actionGlow = 0;

  const p = clamp(actionProgress, 0, 1);
  const envelope = Math.sin(p * Math.PI);

  if (action === 'idle') {
    // 0.2s .. 4.6s: Active patrol walk across the open stage with true bipedal stride
    if (lifeT >= 0.2 && lifeT <= 4.6) {
      const u = (lifeT - 0.2) / 4.4; // 0 -> 1
      const moveWeight = Math.sin(u * Math.PI);
      const pace = Math.sin(u * Math.PI * 2); // walks right, walks left, returns smoothly to center
      walkX = pace * rig.roamSpanX * moveWeight;
      const stride = Math.sin(timeSec * rig.walkCadenceHz * Math.PI * 2);
      const strideAbs = Math.abs(stride);
      walkY += -strideAbs * 0.022 * moveWeight;
      bodyTiltRad = stride * 0.045 * moveWeight;
      uniformScale += 0.012 * moveWeight;
      walkActivity = clamp(moveWeight * 0.96, 0, 1);
    }

    // 4.8s .. 7.2s: Deep stretch & visible jaw-dropping yawn
    if (lifeT >= 4.8 && lifeT <= 7.2) {
      const yu = (lifeT - 4.8) / 2.4;
      yawnIntensity = Math.sin(yu * Math.PI) * (mood === 'energized' ? 0.88 : 1.0);
      walkY += -0.016 * yawnIntensity;
      bodyTiltRad += -0.048 * yawnIntensity;
      uniformScale += 0.02 * yawnIntensity;
    }

    // 7.4s .. 9.6s: Fierce sonic battle roar with crouch anticipation, jaw flare, & shockwaves
    if (lifeT >= 7.4 && lifeT <= 9.6) {
      const ru = (lifeT - 7.4) / 2.2;
      if (ru < 0.22) {
        const cu = ru / 0.22;
        walkY += 0.018 * Math.sin(cu * Math.PI * 0.5);
        bodyTiltRad += 0.042 * cu;
        uniformScale -= 0.016 * cu;
        actionGlow = 0.28 * cu;
      } else {
        const pu = (ru - 0.22) / 0.78;
        const arch = Math.sin(pu * Math.PI);
        const moodScale = mood === 'sleepy' ? 0.85 : 1.0;
        roarIntensity = clamp(arch * 1.08 * moodScale, 0, 1);
        walkY += -0.028 * arch;
        bodyTiltRad += -0.068 * arch;
        uniformScale += 0.042 * arch;
        actionGlow = 0.86 * roarIntensity;
        cameraShakeX = Math.sin(timeSec * 52) * 0.0065 * roarIntensity;
        cameraShakeY = Math.cos(timeSec * 47) * 0.005 * roarIntensity;
      }
    }
  } else if (action === 'walk') {
    const stride = Math.sin(p * Math.PI * 7);
    const strideAbs = Math.abs(stride);
    walkX = Math.sin(p * Math.PI * 2) * (rig.roamSpanX * 1.15) * envelope;
    walkY += -strideAbs * 0.028 * envelope;
    bodyTiltRad = stride * 0.055 * envelope;
    uniformScale += 0.012 * Math.sin(p * Math.PI);
    walkActivity = envelope;
  } else if (action === 'roar') {
    if (p < 0.22) {
      const u = p / 0.22;
      walkY += 0.022 * Math.sin(u * Math.PI * 0.5);
      bodyTiltRad = 0.045 * u;
      uniformScale -= 0.018 * u;
      actionGlow = 0.35 * u;
    } else if (p < 0.78) {
      const u = (p - 0.22) / 0.56;
      const arch = Math.sin(u * Math.PI);
      roarIntensity = clamp(arch * 1.1, 0, 1);
      walkY += -0.032 * arch;
      bodyTiltRad = -0.075 * arch;
      uniformScale += 0.048 * arch;
      actionGlow = 0.92 * arch;
      cameraShakeX = Math.sin(timeSec * 52) * 0.0085 * roarIntensity;
      cameraShakeY = Math.cos(timeSec * 47) * 0.0065 * roarIntensity;
    } else {
      const u = (p - 0.78) / 0.22;
      walkY += -0.008 * (1 - u);
      bodyTiltRad = -0.02 * (1 - u);
      uniformScale += 0.01 * (1 - u);
      actionGlow = 0.25 * (1 - u);
    }
  } else if (action === 'yawn') {
    const stretch = Math.sin(p * Math.PI);
    yawnIntensity = stretch;
    walkY += -0.018 * stretch;
    bodyTiltRad = -0.052 * stretch;
    uniformScale += 0.022 * stretch;
  } else if (action === 'pet') {
    walkY += -0.016 * Math.abs(Math.sin(p * Math.PI * 2)) * envelope;
    walkX = Math.sin(p * Math.PI * 2) * 0.022 * envelope;
    bodyTiltRad = Math.sin(p * Math.PI * 3) * 0.065 * envelope;
    uniformScale += 0.018 * envelope;
    actionGlow = 0.72 * envelope;
  } else if (action === 'feed') {
    walkY += -Math.abs(Math.sin(p * Math.PI * 4)) * 0.032 * envelope;
    bodyTiltRad = Math.sin(p * Math.PI * 2) * 0.048 * envelope;
    uniformScale += 0.024 * Math.sin(p * Math.PI * 3) * envelope;
    actionGlow = 0.56 * envelope;
  } else if (action === 'play') {
    const hop = Math.abs(Math.sin(p * Math.PI * 2.5));
    walkY += -hop * 0.052;
    walkX = Math.sin(p * Math.PI * 2) * 0.14 * envelope;
    bodyTiltRad = Math.sin(p * Math.PI * 2.5) * 0.095;
    uniformScale += 0.026 * hop;
    walkActivity = 0.85 * envelope;
    actionGlow = 0.72 * envelope;
  } else if (action === 'rest') {
    walkY += 0.016 * envelope + 0.005 * Math.sin(timeSec * 1.4);
    bodyTiltRad = 0.032 * envelope;
    uniformScale -= 0.014 * envelope;
  } else if (action === 'skill') {
    walkY += -0.028 * envelope;
    bodyTiltRad = -0.038 * Math.sin(p * Math.PI * 2) * envelope;
    uniformScale += 0.028 * envelope;
    actionGlow = 0.88 * envelope;
  } else if (action === 'evolve') {
    if (p < 0.16) {
      const u = p / 0.16;
      walkY += 0.016 * Math.sin(u * Math.PI * 0.5);
      uniformScale -= 0.016 * u;
      actionGlow = 0.45 * u;
    } else if (p < 0.56) {
      const u = (p - 0.16) / 0.4;
      const arch = Math.sin(u * Math.PI);
      roarIntensity = arch * 0.85;
      walkY += -0.055 * arch;
      uniformScale += 0.05 * arch;
      bodyTiltRad = Math.sin(u * Math.PI * 2) * 0.045 * arch;
      actionGlow = 0.45 + 0.55 * Math.sin(u * Math.PI * 0.5);
    } else {
      const u = (p - 0.56) / 0.44;
      const decay = Math.exp(-u * 3.8);
      walkY += -0.015 * Math.cos(u * Math.PI * 2.5) * decay;
      uniformScale += 0.016 * decay;
      actionGlow = (1 - u) * 0.82;
    }
  }

  // Subtle natural gaze glances when cursor isn't hovering
  const autoLookX = Math.sin(timeSec * 0.78) * 0.36 + Math.sin(timeSec * 1.65 + 0.8) * 0.16;
  const autoLookY = Math.cos(timeSec * 0.56 + 0.4) * 0.22;
  const gazeX = clamp(pointerX * 0.92 + autoLookX * (1 - Math.min(1, Math.abs(pointerX) * 1.2)), -1, 1);
  const gazeY = clamp(pointerY * 0.92 + autoLookY * (1 - Math.min(1, Math.abs(pointerY) * 1.2)), -1, 1);

  bodyTiltRad += gazeX * 0.032;
  const headShiftX = walkX + gazeX * 0.01;
  const headShiftY = walkY + gazeY * 0.006;

  // Compute true opposing bipedal stride kinematics for left & right legs
  const strideAngle = timeSec * rig.walkCadenceHz * Math.PI * 2;
  const leftSwingRaw = Math.sin(strideAngle);
  const rightSwingRaw = Math.sin(strideAngle + Math.PI);
  const leftLegLiftY = Math.max(0, leftSwingRaw) * 0.028 * walkActivity;
  const rightLegLiftY = Math.max(0, rightSwingRaw) * 0.028 * walkActivity;
  const leftLegSwingX = leftSwingRaw * 0.022 * walkActivity;
  const rightLegSwingX = rightSwingRaw * 0.022 * walkActivity;
  const leftLegRotRad = -leftSwingRaw * 0.075 * walkActivity;
  const rightLegRotRad = -rightSwingRaw * 0.075 * walkActivity;

  const jawOpenNorm = clamp(Math.max(roarIntensity, yawnIntensity * 0.92), 0, 1);

  const blinkFactor = computeBlinkFactor(
    timeSec,
    rig.blinkIntervalSec,
    roarIntensity > 0.2 ? 'roar' : action,
    mood,
    reducedMotion,
    yawnIntensity
  );

  const opticPulse = 0.5 + 0.5 * Math.sin(timeSec * 3.2 + (action !== 'idle' ? 1.4 : 0));
  const walkPhase = (((timeSec * rig.walkCadenceHz) % 1) + 1) % 1;

  return {
    breathCycle: breathOrganic,
    walkX,
    walkY,
    uniformScale,
    bodyTiltRad,
    bodyLiftY: walkY,
    chestExpandX: uniformScale - 1,
    headShiftX,
    headShiftY,
    headTiltRad: bodyTiltRad,
    blinkFactor,
    roarIntensity,
    yawnIntensity,
    walkActivity,
    walkPhase,
    leftLegLiftY,
    leftLegSwingX,
    leftLegRotRad,
    rightLegLiftY,
    rightLegSwingX,
    rightLegRotRad,
    jawOpenNorm,
    cameraShakeX,
    cameraShakeY,
    opticPulse,
    gazeX,
    gazeY,
    actionGlow,
  };
}

export interface TierLivingLandmarks {
  headY: number;
  hipY: number;
  legPivotOffsetX: number;
  facingDir: -1 | 0 | 1;
  eyes: EyeLandmark[];
  mouth: MouthLandmark;
  optic?: CyberOpticLandmark;
  visor?: VisorGlintLandmark;
}

/**
 * Resolves anatomically calibrated eyes, mouth/jaw, optic, visor, and hip rig landmarks
 * for any evolution stage / modelTier (`base`, `apex`, `kaiju`) using gotchiHeadAnchors.
 */
export function resolveTierLivingLandmarks(
  companionId: CompanionId,
  modelTier: GotchiModelTier = 'base'
): TierLivingLandmarks {
  const rig = SPECIES_LIVING_RIGS[companionId];
  const anchor = getGotchiHeadAnchor(companionId, modelTier);
  const hipY = rig.hipY ?? 0.685;
  const legPivotOffsetX = rig.legPivotOffsetX ?? 0.09;

  if (modelTier === 'base') {
    return {
      headY: rig.headY,
      hipY,
      legPivotOffsetX,
      facingDir: anchor.facingDir,
      eyes: rig.eyes,
      mouth: rig.mouth,
      optic: rig.optic,
      visor: rig.visor,
    };
  }

  const headY = clamp((anchor.crownY + anchor.visorY) * 0.5 / 400, 0.12, 0.55);
  const visorCenterX = anchor.visorX / 400;
  const visorCenterY = anchor.visorY / 400;
  const visorW = anchor.visorW / 400;
  const visorH = anchor.visorH / 400;
  const tiltRad = (anchor.visorTiltDeg * Math.PI) / 180;
  const eyeHalfDx = Math.max(0.024, visorW * 0.31) * Math.cos(tiltRad);
  const eyeHalfDy = Math.max(0.024, visorW * 0.31) * Math.sin(tiltRad);
  const lidColor = rig.eyes[0]?.lidColor ?? '#475569';
  const catchlightColor = rig.eyes[0]?.catchlightColor ?? '#f8fafc';

  const eyes: EyeLandmark[] = anchor.hasBuiltInShades
    ? []
    : [
        {
          x: clamp(visorCenterX - eyeHalfDx, 0.12, 0.88),
          y: clamp(visorCenterY - eyeHalfDy, 0.08, 0.55),
          rx: rig.eyes[0]?.rx ?? 0.02,
          ry: rig.eyes[0]?.ry ?? 0.015,
          lidColor,
          catchlightColor,
        },
        {
          x: clamp(visorCenterX + eyeHalfDx, 0.12, 0.88),
          y: clamp(visorCenterY + eyeHalfDy, 0.08, 0.55),
          rx: rig.eyes[1]?.rx ?? rig.eyes[0]?.rx ?? 0.02,
          ry: rig.eyes[1]?.ry ?? rig.eyes[0]?.ry ?? 0.015,
          lidColor,
          catchlightColor,
        },
      ];

  let mouthX = clamp(visorCenterX + anchor.facingDir * visorW * 0.28, 0.16, 0.84);
  let mouthY = clamp(visorCenterY + Math.max(0.068, visorH * 1.65), 0.14, 0.62);

  // Platygotchi foregroundPatch marks the exact beak/bill position in base/apex/kaiju artwork
  if (companionId === 'platygotchi' && anchor.foregroundPatches?.[0]) {
    const bill = anchor.foregroundPatches[0];
    mouthX = clamp((anchor.visorX * 0.28 + bill.x * 0.72) / 400, 0.16, 0.84);
    mouthY = clamp((bill.y + 14) / 400, 0.14, 0.62);
  }

  return {
    headY,
    hipY,
    legPivotOffsetX,
    facingDir: anchor.facingDir,
    eyes,
    mouth: {
      x: mouthX,
      y: mouthY,
      w: rig.mouth.w,
      h: rig.mouth.h,
      interiorColor: rig.mouth.interiorColor,
    },
    optic:
      anchor.opticX !== undefined && anchor.opticY !== undefined
        ? {
            x: anchor.opticX / 400,
            y: anchor.opticY / 400,
            r: rig.optic?.r ?? 0.032,
            color: rig.optic?.color ?? '#f59e0b',
          }
        : undefined,
    visor:
      rig.visor || anchor.hasBuiltInShades
        ? {
            x: visorCenterX,
            y: visorCenterY,
            w: visorW,
            h: visorH,
            color: rig.visor?.color ?? rig.auraColor,
          }
        : undefined,
  };
}

/**
 * Maps a normalized landmark coordinate (xNorm, yNorm in [0..1]) through the exact
 * rigid + uniform-scale + rotation transform used to render the Gotchi sprite.
 * Guarantees 0% stretching and pixel-accurate alignment for eyes, eyelids, mouth, and optics.
 */
export function transformLandmarkPoint(
  xNorm: number,
  yNorm: number,
  rig: SpeciesLivingRig,
  pose: LivingPose
): { x: number; y: number } {
  const px = 0.5;
  const py = rig.pivotY;
  const dx = (xNorm - px) * pose.uniformScale;
  const dy = (yNorm - py) * pose.uniformScale;
  const cos = Math.cos(pose.bodyTiltRad);
  const sin = Math.sin(pose.bodyTiltRad);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;

  return {
    x: px + pose.walkX + rx,
    y: py + pose.walkY + ry,
  };
}
