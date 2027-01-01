import type { CompanionId, EvolutionStageInfo } from '../data/seedData';

export type GotchiModelTier = EvolutionStageInfo['modelTier'];

export interface OcclusionFeatureBox {
  /** Center X in 400x400 viewBox space */
  x: number;
  /** Center Y in 400x400 viewBox space */
  y: number;
  /** Horizontal radius in 400x400 viewBox space */
  rx: number;
  /** Vertical radius in 400x400 viewBox space */
  ry: number;
}

export interface GotchiHeadAnchor {
  /** Horizontal center of the skull crown in the 400x400 portrait viewBox */
  crownX: number;
  /** Vertical hairline / brow-cap seating line in the 400x400 portrait viewBox */
  crownY: number;
  /** Forehead / upper-brow line where hat bands and hairlines settle */
  browY: number;
  /** Approximate skull width (excluding wide ears/quills) in 400x400 units */
  headWidth: number;
  /** Base scale factor mapping normalized [-50..50] headgear units onto the skull */
  headScale: number;
  /** Slight vertical compression/scale tweak for hats so tall brims stay in frame */
  hatScale: number;
  /** Natural skull roll angle in degrees matching the 3D portrait */
  headTiltDeg: number;
  /** Horizontal facing direction: -1 left, 0 front, 1 right */
  facingDir: -1 | 0 | 1;
  /** Horizontal center of the eye line for AR HUD visor anchoring */
  visorX: number;
  /** Vertical center of the eye line for AR HUD visor anchoring */
  visorY: number;
  /** Full eye-to-eye visor width in 400x400 units */
  visorW: number;
  /** Visor height in 400x400 units */
  visorH: number;
  /** Visor roll angle in degrees matching eye line tilt */
  visorTiltDeg: number;
  /** Half-width offset (in normalized [-50..50] skull space) for ear/horn/loc mounts */
  earSpreadX: number;
  /** Extra vertical offset applied specifically to hats */
  hatOffsetY: number;
  /** Extra vertical offset applied specifically to hair crests */
  hairOffsetY: number;
  /** Y center in 400x400 units where floating neural halo orbits cleanly above ears/crest */
  haloY: number;
  /** Soft contact shadow ellipse radii in normalized skull units */
  shadowRx: number;
  shadowRy: number;
  /** Optional subtle center offset X for hats when skull is turned 3/4 */
  hatOffsetX: number;
  /** Y ceiling clamp to keep tall crests inside portrait bounds */
  topScaleClamp: number;
  /** Optional casque/crest top Y (for cassogotchi) */
  casqueTopY?: number;
  /** Modular Gear hardware anchors in 400x400 viewBox space */
  chestX: number;
  chestY: number;
  packX: number;
  packY: number;
  moduleX: number;
  moduleY: number;
  gearScale: number;
  /** Horizontal & vertical coordinates for modular Tier 2/3 optical monocle/scanner */
  opticX?: number;
  opticY?: number;
  /** Species anatomy flags used by the canvas compositor for organic integration */
  hasQuillHalo?: boolean;
  hasHeadphones?: boolean;
  hasBuiltInShades?: boolean;
  /** Foreground portrait patches (ears, headphone cups, bill/casque rim) re-stamped cleanly above rear hair/hat layers */
  foregroundPatches?: OcclusionFeatureBox[];
}

const CASSOGOTCHI_BASE_ANCHOR: GotchiHeadAnchor = {
  crownX: 162,
  crownY: 60,
  browY: 74,
  headWidth: 62,
  headScale: 0.68,
  hatScale: 0.74,
  headTiltDeg: -4,
  facingDir: -1,
  visorX: 158,
  visorY: 85,
  visorW: 54,
  visorH: 17,
  visorTiltDeg: -4,
  earSpreadX: 38,
  hatOffsetX: 1,
  hatOffsetY: -6,
  hairOffsetY: -10,
  haloY: 16,
  shadowRx: 38,
  shadowRy: 8,
  topScaleClamp: 0.92,
  casqueTopY: 22,
  chestX: 184,
  chestY: 198,
  packX: 244,
  packY: 186,
  moduleX: 178,
  moduleY: 236,
  gearScale: 0.82,
  opticX: 163,
  opticY: 84,
};

const CASSOGOTCHI_KAIJU_ANCHOR: GotchiHeadAnchor = {
  crownX: 124,
  crownY: 96,
  browY: 108,
  headWidth: 64,
  headScale: 0.66,
  hatScale: 0.72,
  headTiltDeg: -4,
  facingDir: -1,
  visorX: 118,
  visorY: 110,
  visorW: 58,
  visorH: 18,
  visorTiltDeg: -4,
  earSpreadX: 36,
  hatOffsetX: 0,
  hatOffsetY: -4,
  hairOffsetY: -6,
  haloY: 28,
  shadowRx: 38,
  shadowRy: 8,
  topScaleClamp: 0.86,
  casqueTopY: 36,
  chestX: 178,
  chestY: 186,
  packX: 244,
  packY: 116,
  moduleX: 188,
  moduleY: 238,
  gearScale: 0.9,
  opticX: 126,
  opticY: 109,
};

/**
 * Per-species anatomical head & gear anchors measured directly from the 1024x1024 base portraits
 * mapped into the square 400x400 coordinate space.
 */
export const SPECIES_HEAD_ANCHORS: Record<CompanionId, GotchiHeadAnchor> = {
  platygotchi: {
    crownX: 164,
    crownY: 84,
    browY: 95,
    headWidth: 84,
    headScale: 0.84,
    hatScale: 0.9,
    headTiltDeg: -3,
    facingDir: -1,
    visorX: 150,
    visorY: 106,
    visorW: 76,
    visorH: 20,
    visorTiltDeg: -3,
    earSpreadX: 38,
    hatOffsetX: 1,
    hatOffsetY: 1,
    hairOffsetY: -1,
    haloY: 46,
    shadowRx: 42,
    shadowRy: 9,
    topScaleClamp: 1.0,
    chestX: 206,
    chestY: 166,
    packX: 266,
    packY: 98,
    moduleX: 158,
    moduleY: 224,
    gearScale: 0.95,
    opticX: 172,
    opticY: 105,
    foregroundPatches: [{ x: 118, y: 126, rx: 32, ry: 16 }],
  },
  koalagotchi: {
    crownX: 211,
    crownY: 82,
    browY: 102,
    headWidth: 102,
    headScale: 1.02,
    hatScale: 1.06,
    headTiltDeg: 0,
    facingDir: 0,
    visorX: 214,
    visorY: 122,
    visorW: 96,
    visorH: 24,
    visorTiltDeg: 0,
    earSpreadX: 43,
    hatOffsetX: -1,
    hatOffsetY: -5,
    hairOffsetY: -5,
    haloY: 26,
    shadowRx: 46,
    shadowRy: 10,
    topScaleClamp: 0.9,
    chestX: 208,
    chestY: 206,
    packX: 254,
    packY: 186,
    moduleX: 206,
    moduleY: 242,
    gearScale: 1.0,
    opticX: 242,
    opticY: 124,
    hasHeadphones: true,
    foregroundPatches: [
      { x: 146, y: 120, rx: 19, ry: 26 },
      { x: 272, y: 118, rx: 19, ry: 26 },
    ],
  },
  gatorgotchi: {
    crownX: 192,
    crownY: 40,
    browY: 44,
    headWidth: 78,
    headScale: 0.78,
    hatScale: 0.84,
    headTiltDeg: -2,
    facingDir: -1,
    visorX: 185,
    visorY: 51,
    visorW: 84,
    visorH: 22,
    visorTiltDeg: -2,
    earSpreadX: 34,
    hatOffsetX: 0,
    hatOffsetY: -2,
    hairOffsetY: -2,
    haloY: 13,
    shadowRx: 42,
    shadowRy: 8,
    topScaleClamp: 0.74,
    chestX: 202,
    chestY: 152,
    packX: 262,
    packY: 132,
    moduleX: 204,
    moduleY: 212,
    gearScale: 0.95,
    opticX: 208,
    opticY: 49,
    hasBuiltInShades: true,
  },
  dingogotchi: {
    crownX: 261,
    crownY: 84,
    browY: 95,
    headWidth: 68,
    headScale: 0.68,
    hatScale: 0.8,
    headTiltDeg: 2,
    facingDir: 1,
    visorX: 262,
    visorY: 104,
    visorW: 66,
    visorH: 20,
    visorTiltDeg: 2,
    earSpreadX: 38,
    hatOffsetX: -1,
    hatOffsetY: 0,
    hairOffsetY: -2,
    haloY: 40,
    shadowRx: 40,
    shadowRy: 9,
    topScaleClamp: 1.0,
    chestX: 228,
    chestY: 176,
    packX: 158,
    packY: 124,
    moduleX: 182,
    moduleY: 202,
    gearScale: 0.88,
    opticX: 279,
    opticY: 104,
    foregroundPatches: [
      { x: 245, y: 68, rx: 11, ry: 17 },
      { x: 280, y: 70, rx: 11, ry: 17 },
    ],
  },
  echidnagotchi: {
    crownX: 214,
    crownY: 80,
    browY: 92,
    headWidth: 88,
    headScale: 0.88,
    hatScale: 0.92,
    headTiltDeg: 2,
    facingDir: 1,
    visorX: 216,
    visorY: 104,
    visorW: 72,
    visorH: 20,
    visorTiltDeg: 2,
    earSpreadX: 40,
    hatOffsetX: 1,
    hatOffsetY: 0,
    hairOffsetY: -2,
    haloY: 22,
    shadowRx: 42,
    shadowRy: 9,
    topScaleClamp: 0.92,
    chestX: 208,
    chestY: 172,
    packX: 144,
    packY: 158,
    moduleX: 210,
    moduleY: 224,
    gearScale: 0.94,
    opticX: 236,
    opticY: 104,
    hasQuillHalo: true,
  },
  wombatgotchi: {
    crownX: 210,
    crownY: 56,
    browY: 65,
    headWidth: 96,
    headScale: 0.96,
    hatScale: 1.0,
    headTiltDeg: 1,
    facingDir: 1,
    visorX: 219,
    visorY: 78,
    visorW: 88,
    visorH: 26,
    visorTiltDeg: 1,
    earSpreadX: 42,
    hatOffsetX: -2,
    hatOffsetY: -1,
    hairOffsetY: -2,
    haloY: 22,
    shadowRx: 44,
    shadowRy: 9,
    topScaleClamp: 0.82,
    chestX: 208,
    chestY: 158,
    packX: 128,
    packY: 124,
    moduleX: 212,
    moduleY: 222,
    gearScale: 0.96,
    opticX: 244,
    opticY: 78,
    hasBuiltInShades: true,
    foregroundPatches: [
      { x: 168, y: 48, rx: 12, ry: 14 },
      { x: 248, y: 46, rx: 12, ry: 14 },
    ],
  },
  tassiegotchi: {
    crownX: 190,
    crownY: 74,
    browY: 96,
    headWidth: 168,
    headScale: 1.62,
    hatScale: 1.72,
    headTiltDeg: -3,
    facingDir: -1,
    visorX: 182,
    visorY: 122,
    visorW: 176,
    visorH: 46,
    visorTiltDeg: -3,
    earSpreadX: 50,
    hatOffsetX: -2,
    hatOffsetY: 3,
    hairOffsetY: -2,
    haloY: 30,
    shadowRx: 48,
    shadowRy: 10,
    topScaleClamp: 0.68,
    chestX: 200,
    chestY: 314,
    packX: 112,
    packY: 258,
    moduleX: 218,
    moduleY: 352,
    gearScale: 1.25,
    opticX: 136,
    opticY: 114,
    foregroundPatches: [
      { x: 110, y: 54, rx: 22, ry: 26 },
      { x: 274, y: 48, rx: 22, ry: 28 },
    ],
  },
  cassogotchi: CASSOGOTCHI_BASE_ANCHOR,
  netgotchi: { ...CASSOGOTCHI_BASE_ANCHOR },
};

/**
 * Evolved (`apex` / `kaiju`) portrait coordinates measured directly from evolved artwork
 * so headgear, hair crests, and modular gear snap accurately across all 6 evolution stages.
 */
export const EVOLVED_MODEL_ANCHORS: Partial<
  Record<CompanionId, Partial<Record<Exclude<GotchiModelTier, 'base'>, GotchiHeadAnchor>>>
> = {
  platygotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.platygotchi,
      crownX: 208,
      crownY: 60,
      browY: 72,
      headScale: 0.78,
      hatScale: 0.84,
      headTiltDeg: 2,
      facingDir: 1,
      visorX: 224,
      visorY: 82,
      visorW: 72,
      visorH: 20,
      visorTiltDeg: 2,
      haloY: 28,
      chestX: 192,
      chestY: 164,
      packX: 122,
      packY: 92,
      moduleX: 226,
      moduleY: 226,
      foregroundPatches: [{ x: 254, y: 98, rx: 26, ry: 14 }],
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.platygotchi,
      crownX: 138,
      crownY: 94,
      browY: 106,
      headScale: 0.82,
      hatScale: 0.88,
      headTiltDeg: -4,
      facingDir: -1,
      visorX: 124,
      visorY: 116,
      visorW: 68,
      visorH: 20,
      visorTiltDeg: -4,
      haloY: 58,
      hatOffsetY: -2,
      hairOffsetY: -4,
      chestX: 194,
      chestY: 168,
      packX: 268,
      packY: 118,
      moduleX: 226,
      moduleY: 222,
      opticX: 148,
      opticY: 112,
      foregroundPatches: [{ x: 88, y: 138, rx: 28, ry: 14 }],
    },
  },
  koalagotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.koalagotchi,
      crownX: 202,
      crownY: 72,
      browY: 92,
      headScale: 0.94,
      hatScale: 0.98,
      visorX: 206,
      visorY: 112,
      visorW: 86,
      visorH: 22,
      haloY: 22,
      chestX: 206,
      chestY: 198,
      packX: 140,
      packY: 146,
      moduleX: 204,
      moduleY: 244,
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.koalagotchi,
      crownX: 214,
      crownY: 62,
      browY: 78,
      headScale: 0.84,
      hatScale: 0.88,
      facingDir: 0,
      visorX: 218,
      visorY: 92,
      visorW: 76,
      visorH: 20,
      haloY: 22,
      chestX: 202,
      chestY: 168,
      packX: 270,
      packY: 120,
      moduleX: 204,
      moduleY: 224,
      foregroundPatches: [
        { x: 144, y: 66, rx: 22, ry: 22 },
        { x: 268, y: 74, rx: 22, ry: 22 },
      ],
    },
  },
  gatorgotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.gatorgotchi,
      crownX: 170,
      crownY: 56,
      browY: 64,
      headScale: 0.64,
      hatScale: 0.72,
      visorX: 164,
      visorY: 70,
      visorW: 60,
      visorH: 18,
      haloY: 24,
      chestX: 190,
      chestY: 148,
      packX: 248,
      packY: 148,
      moduleX: 188,
      moduleY: 218,
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.gatorgotchi,
      crownX: 236,
      crownY: 76,
      browY: 86,
      headScale: 0.76,
      hatScale: 0.82,
      facingDir: 1,
      headTiltDeg: 3,
      visorX: 248,
      visorY: 94,
      visorW: 72,
      visorH: 20,
      visorTiltDeg: 3,
      haloY: 36,
      chestX: 198,
      chestY: 178,
      packX: 132,
      packY: 118,
      moduleX: 210,
      moduleY: 232,
    },
  },
  dingogotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.dingogotchi,
      crownX: 218,
      crownY: 68,
      browY: 78,
      headScale: 0.64,
      hatScale: 0.72,
      facingDir: 1,
      headTiltDeg: 2,
      visorX: 220,
      visorY: 83,
      visorW: 54,
      visorH: 16,
      visorTiltDeg: 2,
      haloY: 32,
      chestX: 200,
      chestY: 156,
      packX: 142,
      packY: 92,
      moduleX: 196,
      moduleY: 206,
      opticX: 229,
      opticY: 83,
      foregroundPatches: [
        { x: 201, y: 62, rx: 10, ry: 14 },
        { x: 236, y: 62, rx: 10, ry: 14 },
      ],
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.dingogotchi,
      crownX: 218,
      crownY: 68,
      browY: 78,
      headScale: 0.64,
      hatScale: 0.72,
      facingDir: 1,
      headTiltDeg: 2,
      visorX: 220,
      visorY: 83,
      visorW: 54,
      visorH: 16,
      visorTiltDeg: 2,
      haloY: 32,
      chestX: 200,
      chestY: 156,
      packX: 142,
      packY: 92,
      moduleX: 196,
      moduleY: 206,
      opticX: 229,
      opticY: 83,
      foregroundPatches: [
        { x: 201, y: 62, rx: 10, ry: 14 },
        { x: 236, y: 62, rx: 10, ry: 14 },
      ],
    },
  },
  echidnagotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.echidnagotchi,
      crownX: 262,
      crownY: 92,
      browY: 104,
      headScale: 0.72,
      hatScale: 0.78,
      visorX: 270,
      visorY: 112,
      visorW: 62,
      visorH: 18,
      haloY: 42,
      chestX: 208,
      chestY: 172,
      packX: 136,
      packY: 102,
      moduleX: 216,
      moduleY: 232,
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.echidnagotchi,
      crownX: 262,
      crownY: 92,
      browY: 104,
      headScale: 0.72,
      hatScale: 0.78,
      visorX: 270,
      visorY: 112,
      visorW: 62,
      visorH: 18,
      haloY: 42,
      chestX: 208,
      chestY: 172,
      packX: 136,
      packY: 102,
      moduleX: 216,
      moduleY: 232,
    },
  },
  wombatgotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.wombatgotchi,
      crownX: 198,
      crownY: 56,
      browY: 66,
      headScale: 0.74,
      hatScale: 0.8,
      facingDir: 0,
      headTiltDeg: 0,
      visorX: 200,
      visorY: 74,
      visorW: 64,
      visorH: 20,
      visorTiltDeg: 0,
      haloY: 24,
      chestX: 198,
      chestY: 156,
      packX: 140,
      packY: 100,
      moduleX: 198,
      moduleY: 226,
      hasBuiltInShades: false,
      foregroundPatches: [],
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.wombatgotchi,
      crownX: 198,
      crownY: 56,
      browY: 66,
      headScale: 0.74,
      hatScale: 0.8,
      facingDir: 0,
      headTiltDeg: 0,
      visorX: 200,
      visorY: 74,
      visorW: 64,
      visorH: 20,
      visorTiltDeg: 0,
      haloY: 24,
      chestX: 198,
      chestY: 156,
      packX: 140,
      packY: 100,
      moduleX: 198,
      moduleY: 226,
      hasBuiltInShades: false,
      foregroundPatches: [],
    },
  },
  tassiegotchi: {
    apex: {
      ...SPECIES_HEAD_ANCHORS.tassiegotchi,
      crownX: 204,
      crownY: 72,
      browY: 84,
      headWidth: 74,
      headScale: 0.76,
      hatScale: 0.82,
      headTiltDeg: 0,
      facingDir: 0,
      visorX: 204,
      visorY: 94,
      visorW: 66,
      visorH: 20,
      visorTiltDeg: 0,
      earSpreadX: 40,
      hatOffsetX: 0,
      hatOffsetY: -2,
      hairOffsetY: -4,
      haloY: 32,
      topScaleClamp: 0.92,
      chestX: 206,
      chestY: 166,
      packX: 282,
      packY: 112,
      moduleX: 174,
      moduleY: 274,
      gearScale: 0.95,
      hasBuiltInShades: true,
      foregroundPatches: [
        { x: 178, y: 66, rx: 10, ry: 12 },
        { x: 228, y: 66, rx: 10, ry: 12 },
      ],
    },
    kaiju: {
      ...SPECIES_HEAD_ANCHORS.tassiegotchi,
      crownX: 204,
      crownY: 72,
      browY: 84,
      headWidth: 74,
      headScale: 0.76,
      hatScale: 0.82,
      headTiltDeg: 0,
      facingDir: 0,
      visorX: 204,
      visorY: 94,
      visorW: 66,
      visorH: 20,
      visorTiltDeg: 0,
      earSpreadX: 40,
      hatOffsetX: 0,
      hatOffsetY: -2,
      hairOffsetY: -4,
      haloY: 32,
      topScaleClamp: 0.92,
      chestX: 206,
      chestY: 166,
      packX: 282,
      packY: 112,
      moduleX: 174,
      moduleY: 274,
      gearScale: 0.95,
      hasBuiltInShades: true,
      foregroundPatches: [
        { x: 178, y: 66, rx: 10, ry: 12 },
        { x: 228, y: 66, rx: 10, ry: 12 },
      ],
    },
  },
  cassogotchi: {
    apex: CASSOGOTCHI_KAIJU_ANCHOR,
    kaiju: CASSOGOTCHI_KAIJU_ANCHOR,
  },
  netgotchi: {
    apex: { ...CASSOGOTCHI_KAIJU_ANCHOR },
    kaiju: { ...CASSOGOTCHI_KAIJU_ANCHOR },
  },
};

/** Resolve which model tier matches the current active image URL or stage number. */
export function resolveModelTier(
  stage: number,
  imageSrc?: string
): GotchiModelTier {
  if (imageSrc) {
    if (imageSrc.includes('_kaiju_')) return 'kaiju';
    if (imageSrc.includes('_apex_')) return 'apex';
    if (imageSrc.includes('_base_')) return 'base';
  }
  if (stage >= 5) return 'kaiju';
  if (stage >= 3) return 'apex';
  return 'base';
}

export function getGotchiHeadAnchor(
  companionId: CompanionId,
  modelTier: GotchiModelTier = 'base'
): GotchiHeadAnchor {
  if (modelTier !== 'base') {
    const evolved = EVOLVED_MODEL_ANCHORS[companionId]?.[modelTier];
    if (evolved) return evolved;
  }
  return SPECIES_HEAD_ANCHORS[companionId] ?? SPECIES_HEAD_ANCHORS.platygotchi;
}

/** Build an SVG transform string positioning local crown-space artwork onto a species' head. */
export function buildCrownTransform(
  anchor: GotchiHeadAnchor,
  options?: {
    kind?: 'hair' | 'hat';
    flipByFacing?: boolean;
    extraOffsetY?: number;
    extraScale?: number;
  }
): string {
  const kind = options?.kind ?? 'hat';
  const offsetX = kind === 'hat' ? anchor.hatOffsetX : 0;
  const offsetY =
    (kind === 'hat' ? anchor.hatOffsetY : anchor.hairOffsetY) + (options?.extraOffsetY ?? 0);
  const baseScale = kind === 'hat' ? anchor.hatScale : anchor.headScale;
  const scale = Number((baseScale * (options?.extraScale ?? 1)).toFixed(3));
  const flipX = options?.flipByFacing && anchor.facingDir === -1 ? -scale : scale;
  const x = Number((anchor.crownX + offsetX).toFixed(2));
  const y = Number((anchor.crownY + offsetY).toFixed(2));
  return `translate(${x} ${y}) rotate(${anchor.headTiltDeg}) scale(${flipX} ${scale})`;
}

/** Build an SVG transform string positioning normalized visor-space artwork over the species' eyes. */
export function buildVisorTransform(anchor: GotchiHeadAnchor): string {
  const sx = Number((anchor.visorW / 100).toFixed(3));
  const sy = Number((anchor.visorH / 26).toFixed(3));
  return `translate(${anchor.visorX} ${anchor.visorY}) rotate(${anchor.visorTiltDeg}) scale(${sx} ${sy})`;
}

/** Convert subtle normalized LivingGotchiCanvas head delta motion into a GPU-composited CSS transform. */
export function computeOverlayMotionStyle(
  dxNorm: number,
  dyNorm: number,
  tiltRad: number
): string {
  const safeDx = Number.isFinite(dxNorm) ? Math.max(-0.08, Math.min(0.08, dxNorm)) : 0;
  const safeDy = Number.isFinite(dyNorm) ? Math.max(-0.08, Math.min(0.08, dyNorm)) : 0;
  const safeDeg = Number.isFinite(tiltRad)
    ? Math.max(-10, Math.min(10, (tiltRad * 180) / Math.PI))
    : 0;
  const pctX = (safeDx * 100).toFixed(3);
  const pctY = (safeDy * 100).toFixed(3);
  const deg = safeDeg.toFixed(3);
  return `translate3d(${pctX}%, ${pctY}%, 0) rotate(${deg}deg)`;
}
