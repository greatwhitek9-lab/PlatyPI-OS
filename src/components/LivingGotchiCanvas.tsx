import React, { useEffect, useRef, useState } from 'react';
import { CompanionId, CompanionMood } from '../data/seedData';
import {
  computeLivingPose,
  LivingActionState,
  resolveTierLivingLandmarks,
  SPECIES_LIVING_RIGS,
  type TierLivingLandmarks,
  transformLandmarkPoint,
} from '../utils/livingGotchiMotion';

import { DEFAULT_GOTCHI_APPEARANCES, type GotchiAppearance } from '../utils/cyberpunkThemes';
import { resolveModelTier } from '../utils/gotchiHeadAnchors';
import {
  composeGotchiPortraitCanvas,
  type EquippedGearTiers,
} from '../utils/gotchiPortraitTransforms';
import {
  computeEvolutionTimeline,
  createEvolutionParticlePool,
  EVOLUTION_SEQUENCE_DURATION_MS,
  getSpeciesEvolutionPalette,
  spawnChargeOrbitalParticles,
  spawnEvolutionBurst,
  spawnRevealStarlightParticles,
  stepEvolutionParticles,
} from '../utils/evolutionFxEngine';

interface LivingGotchiCanvasProps {
  companionId: CompanionId;
  companionName: string;
  stageTitle: string;
  stage?: number;
  imageSrc: string;
  imageFilter: string;
  appearance?: GotchiAppearance;
  equippedTiers?: EquippedGearTiers;
  action: LivingActionState;
  mood: CompanionMood;
  pointerTarget: { x: number; y: number };
  onPet: () => void;
  onImageError?: () => void;
  frameCapFps?: number;
  /** Optional zero-rerender callback invoked each animation frame with normalized head delta */
  onHeadPoseTransform?: (dxNorm: number, dyNorm: number, tiltRad: number) => void;
  /** True when the Evolution Trial panel is open and ready to trigger (enables swirling charge-up FX) */
  evolutionTrialActive?: boolean;
  /** Monotonically incremented whenever an evolution trial unlocks to fire particle burst & crossfade morph */
  evolutionBurstNonce?: number;
}

const CANVAS_SIZE = 576;
const DEFAULT_FRAME_FPS = 30;

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftPhase: number;
  alpha: number;
}

const AMBIENT_MOTES: AmbientMote[] = [
  { x: 0.11, y: 0.22, r: 2.3, speedY: 0.022, driftPhase: 0.4, alpha: 0.46 },
  { x: 0.89, y: 0.18, r: 2.1, speedY: 0.019, driftPhase: 1.9, alpha: 0.42 },
  { x: 0.08, y: 0.58, r: 1.9, speedY: 0.024, driftPhase: 3.1, alpha: 0.38 },
  { x: 0.92, y: 0.52, r: 2.4, speedY: 0.021, driftPhase: 4.5, alpha: 0.4 },
  { x: 0.15, y: 0.72, r: 2.0, speedY: 0.016, driftPhase: 2.3, alpha: 0.35 },
  { x: 0.86, y: 0.7, r: 2.0, speedY: 0.022, driftPhase: 5.2, alpha: 0.35 },
  { x: 0.21, y: 0.14, r: 1.7, speedY: 0.018, driftPhase: 0.9, alpha: 0.34 },
  { x: 0.79, y: 0.12, r: 1.8, speedY: 0.017, driftPhase: 3.7, alpha: 0.34 },
  { x: 0.06, y: 0.38, r: 1.8, speedY: 0.021, driftPhase: 2.7, alpha: 0.32 },
  { x: 0.94, y: 0.34, r: 1.7, speedY: 0.02, driftPhase: 1.2, alpha: 0.32 },
  { x: 0.25, y: 0.64, r: 1.6, speedY: 0.025, driftPhase: 4.1, alpha: 0.28 },
  { x: 0.75, y: 0.62, r: 1.7, speedY: 0.023, driftPhase: 5.7, alpha: 0.28 },
];

function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const attrReduced = document.documentElement.getAttribute('data-reduced-motion') === 'on';
  const safeModeQuery = window.location.search.includes('safeMode=1');
  return Boolean(mediaReduced || attrReduced || safeModeQuery);
}

function getActionDurationMs(action: LivingActionState): number {
  switch (action) {
    case 'walk':
      return 3600;
    case 'roar':
      return 1800;
    case 'yawn':
      return 2400;
    case 'pet':
      return 850;
    case 'feed':
      return 750;
    case 'play':
      return 800;
    case 'rest':
      return 1400;
    case 'skill':
      return 650;
    case 'evolve':
      return EVOLUTION_SEQUENCE_DURATION_MS;
    default:
      return 0;
  }
}

/**
 * Isolates the Gotchi figure from its dark charcoal studio backdrop and painted stone
 * pedestal slab using border-seeded RGB flood-fill + edge gradient guard + soft alpha
 * feathering. Runs once per portrait bake (off the hot animation loop) so the character
 * can walk and roam freely across an open studio floor without pedestal confinement.
 */
function createFreeRoamingSprite(
  sourceCanvas: HTMLCanvasElement,
  footPlaneY: number
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d', { willReadFrequently: true });
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx || !srcCtx) return sourceCanvas;

  outCtx.drawImage(sourceCanvas, 0, 0);

  let imgData: ImageData;
  try {
    imgData = outCtx.getImageData(0, 0, w, h);
  } catch {
    return sourceCanvas;
  }

  const data = imgData.data;
  const total = w * h;

  // Sample outer backdrop RGB from corners & upper edges
  const sampleCoords = [
    [4, 4],
    [w - 5, 4],
    [Math.floor(w * 0.5), 4],
    [4, Math.floor(h * 0.35)],
    [w - 5, Math.floor(h * 0.35)],
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  let validSamples = 0;
  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    if (data[idx + 3] > 200) {
      refR += data[idx];
      refG += data[idx + 1];
      refB += data[idx + 2];
      validSamples += 1;
    }
  }
  if (validSamples > 0) {
    refR /= validSamples;
    refG /= validSamples;
    refB /= validSamples;
  }

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isStudioBackdrop = (
    x: number,
    y: number,
    pIdx: number,
    fromR: number,
    fromG: number,
    fromB: number
  ): boolean => {
    const i4 = pIdx * 4;
    const a = data[i4 + 3];
    if (a < 24) return true;

    // Never flood-fill inside the central character torso/head core
    const xNorm = x / w;
    const yNorm = y / h;
    if (yNorm < 0.67) {
      const coreDx = (xNorm - 0.5) / 0.22;
      const coreDy = (yNorm - 0.43) / 0.24;
      if (coreDx * coreDx + coreDy * coreDy < 1.0) {
        return false;
      }
    }

    const r = data[i4];
    const g = data[i4 + 1];
    const b = data[i4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const sat = maxCh - minCh;
    const distRef = Math.hypot(r - refR, g - refG, b - refB);
    const distNeighbor = Math.hypot(r - fromR, g - fromG, b - fromB);
    return sat <= 14 && lum <= 76 && distRef <= 54 && distNeighbor <= 11;
  };

  const enqueueSeed = (x: number, y: number) => {
    const pIdx = y * w + x;
    if (visited[pIdx]) return;
    if (isStudioBackdrop(x, y, pIdx, refR, refG, refB)) {
      visited[pIdx] = 1;
      bgMask[pIdx] = 1;
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueSeed(x, 0);
    enqueueSeed(x, 1);
    enqueueSeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueSeed(0, y);
    enqueueSeed(1, y);
    enqueueSeed(w - 1, y);
    enqueueSeed(w - 2, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur / w) | 0;
    const c4 = cur * 4;
    const cr = data[c4];
    const cg = data[c4 + 1];
    const cb = data[c4 + 2];

    const neighbors: Array<[number, number, number]> = [];
    if (cx > 0) neighbors.push([cx - 1, cy, cur - 1]);
    if (cx < w - 1) neighbors.push([cx + 1, cy, cur + 1]);
    if (cy > 0) neighbors.push([cx, cy - 1, cur - w]);
    if (cy < h - 1) neighbors.push([cx, cy + 1, cur + w]);

    for (let k = 0; k < neighbors.length; k++) {
      const [nx, ny, nb] = neighbors[k];
      if (visited[nb]) continue;
      visited[nb] = 1;
      if (isStudioBackdrop(nx, ny, nb, cr, cg, cb)) {
        bgMask[nb] = 1;
        queue[tail++] = nb;
      }
    }
  }

  // Clear flooded studio backdrop
  for (let p = 0; p < total; p++) {
    if (bgMask[p]) {
      data[p * 4 + 3] = 0;
    }
  }

  // Cleanly fade out the painted round pedestal slab around and between feet so the character walks freely on the cyber floor
  const pedStart = Math.max(0.76, footPlaneY - 0.04);
  const pedEnd = Math.min(0.89, footPlaneY + 0.032);
  for (let y = Math.floor(h * 0.74); y < h; y++) {
    const yNorm = y / h;
    for (let x = 0; x < w; x++) {
      const pIdx = y * w + x;
      const i4 = pIdx * 4;
      const a = data[i4 + 3];
      if (a === 0) continue;

      const xNorm = x / w;
      const dxCenter = Math.abs(xNorm - 0.5);
      const r = data[i4];
      const g = data[i4 + 1];
      const b = data[i4 + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);

      // Center gap pedestal between the two feet (eliminates center seam when legs swing)
      if (yNorm >= pedStart && dxCenter < 0.05 && sat <= 20) {
        const gapFade = Math.min(1, (0.05 - dxCenter) / 0.035) * Math.min(1, (yNorm - pedStart) / 0.03);
        data[i4 + 3] = Math.round(data[i4 + 3] * Math.max(0, 1 - gapFade));
      }

      // Outer wings of the painted round stone disc beyond the stance width
      if (yNorm >= pedStart && dxCenter > 0.22 && sat <= 22) {
        const wingFade = Math.min(1, (dxCenter - 0.22) / 0.08);
        const yFade = Math.min(1, (yNorm - pedStart) / 0.035);
        data[i4 + 3] = Math.round(data[i4 + 3] * Math.max(0, 1 - wingFade * yFade));
      }

      // Smooth bottom-edge fade directly beneath feet soles
      if (yNorm >= pedStart + 0.025) {
        const t = Math.min(1, Math.max(0, (yNorm - (pedStart + 0.025)) / (pedEnd - (pedStart + 0.025))));
        const fade = t * t * (3 - 2 * t);
        data[i4 + 3] = Math.round(data[i4 + 3] * Math.max(0, 1 - fade));
      }
    }
  }

  // Smooth 1px outer silhouette feathering to eliminate jagged edges
  const alphaCopy = new Uint8ClampedArray(total);
  for (let p = 0; p < total; p++) {
    alphaCopy[p] = data[p * 4 + 3];
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const a = alphaCopy[p];
      if (a === 0) continue;
      const minNb = Math.min(
        alphaCopy[p - 1],
        alphaCopy[p + 1],
        alphaCopy[p - w],
        alphaCopy[p + w]
      );
      if (minNb === 0) {
        data[p * 4 + 3] = Math.round(a * 0.42);
      } else if (minNb < 180) {
        data[p * 4 + 3] = Math.round(a * 0.78);
      }
    }
  }

  outCtx.putImageData(imgData, 0, 0);
  return out;
}

interface FeatheredRigParts {
  torsoCanvas: HTMLCanvasElement;
  leftLegCanvas: HTMLCanvasElement;
  rightLegCanvas: HTMLCanvasElement;
  jawPatchCanvas: HTMLCanvasElement;
  jawPatchBox: { x: number; y: number; w: number; h: number };
}

function smoothMask01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Splits an isolated free-roaming Gotchi sprite into soft-feathered anatomical parts
 * (upper torso/head, opposing left & right legs, and a feathered lower-jaw patch)
 * so walking strides and roaring/yawning jaw drops render naturally with zero hard seams
 * and zero non-uniform pixel stretching.
 */
function createFeatheredRigParts(
  freeSprite: HTMLCanvasElement,
  landmarks: TierLivingLandmarks
): FeatheredRigParts | null {
  const w = freeSprite.width;
  const h = freeSprite.height;
  const srcCtx = freeSprite.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return null;

  let srcData: ImageData;
  try {
    srcData = srcCtx.getImageData(0, 0, w, h);
  } catch {
    return null;
  }

  const makePartCanvas = (alphaFn: (x: number, y: number, origA: number) => number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cCtx = c.getContext('2d');
    if (!cCtx) return c;
    const out = cCtx.createImageData(w, h);
    const dst = out.data;
    const src = srcData.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const oa = src[idx + 3];
        if (oa === 0) continue;
        const na = alphaFn(x, y, oa);
        if (na <= 0) continue;
        dst[idx] = src[idx];
        dst[idx + 1] = src[idx + 1];
        dst[idx + 2] = src[idx + 2];
        dst[idx + 3] = na;
      }
    }
    cCtx.putImageData(out, 0, 0);
    return c;
  };

  const hipPx = Math.round(landmarks.hipY * h);
  const centerX = Math.round(w * 0.5);

  const torsoCanvas = makePartCanvas((_x, y, oa) => {
    if (y <= hipPx + 2) return oa;
    if (y >= hipPx + 26) return 0;
    const fade = 1 - smoothMask01((y - (hipPx + 2)) / 24);
    return Math.round(oa * fade);
  });

  const leftLegCanvas = makePartCanvas((x, y, oa) => {
    if (y < hipPx - 12 || x > centerX + 12) return 0;
    const topFade = y < hipPx + 12 ? smoothMask01((y - (hipPx - 12)) / 24) : 1;
    const midFade = x > centerX - 12 ? 1 - smoothMask01((x - (centerX - 12)) / 24) : 1;
    return Math.round(oa * topFade * midFade);
  });

  const rightLegCanvas = makePartCanvas((x, y, oa) => {
    if (y < hipPx - 12 || x < centerX - 12) return 0;
    const topFade = y < hipPx + 12 ? smoothMask01((y - (hipPx - 12)) / 24) : 1;
    const midFade = x < centerX + 12 ? smoothMask01((x - (centerX - 12)) / 24) : 1;
    return Math.round(oa * topFade * midFade);
  });

  // Feathered elliptical lower-jaw / chin patch just below the mouth cavity center
  const patchW = Math.max(52, Math.round(landmarks.mouth.w * w * 1.95));
  const patchH = Math.max(42, Math.round(landmarks.mouth.h * h * 1.85));
  const jawCenterX = Math.round(landmarks.mouth.x * w);
  const jawCenterY = Math.round((landmarks.mouth.y + landmarks.mouth.h * 0.7) * h);
  const boxX = Math.max(0, Math.min(w - patchW, jawCenterX - Math.floor(patchW * 0.5)));
  const boxY = Math.max(0, Math.min(h - patchH, jawCenterY - Math.floor(patchH * 0.5)));

  const jawPatchCanvas = document.createElement('canvas');
  jawPatchCanvas.width = patchW;
  jawPatchCanvas.height = patchH;
  const jCtx = jawPatchCanvas.getContext('2d');
  if (jCtx) {
    const jImg = jCtx.createImageData(patchW, patchH);
    const jd = jImg.data;
    const src = srcData.data;
    const rx = patchW * 0.48;
    const ry = patchH * 0.48;
    for (let py = 0; py < patchH; py++) {
      for (let px = 0; px < patchW; px++) {
        const sx = boxX + px;
        const sy = boxY + py;
        const sIdx = (sy * w + sx) * 4;
        const oa = src[sIdx + 3];
        if (oa === 0) continue;
        const dist = Math.hypot((px - patchW * 0.5) / rx, (py - patchH * 0.5) / ry);
        if (dist >= 1) continue;
        const fade = dist <= 0.44 ? 1 : 1 - smoothMask01((dist - 0.44) / 0.56);
        const dIdx = (py * patchW + px) * 4;
        jd[dIdx] = src[sIdx];
        jd[dIdx + 1] = src[sIdx + 1];
        jd[dIdx + 2] = src[sIdx + 2];
        jd[dIdx + 3] = Math.round(oa * fade);
      }
    }
    jCtx.putImageData(jImg, 0, 0);
  }

  return {
    torsoCanvas,
    leftLegCanvas,
    rightLegCanvas,
    jawPatchCanvas,
    jawPatchBox: { x: boxX, y: boxY, w: patchW, h: patchH },
  };
}

const DEFAULT_GEAR_TIERS: EquippedGearTiers = { head: 1, rig: 1, module: 1 };

export const LivingGotchiCanvas: React.FC<LivingGotchiCanvasProps> = ({
  companionId,
  companionName,
  stageTitle,
  stage = 1,
  imageSrc,
  imageFilter,
  appearance,
  equippedTiers = DEFAULT_GEAR_TIERS,
  action,
  mood,
  pointerTarget,
  onPet,
  onImageError,
  frameCapFps = DEFAULT_FRAME_FPS,
  onHeadPoseTransform,
  evolutionTrialActive = false,
  evolutionBurstNonce = 0,
}) => {
  const resolvedAppearance = appearance ?? DEFAULT_GOTCHI_APPEARANCES[companionId];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const composedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const freeSpriteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigPartsRef = useRef<FeatheredRigParts | null>(null);
  const previousFreeSpriteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previousImageSrcRef = useRef<string>(imageSrc);
  const [imageReady, setImageReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const propsRef = useRef({
    companionId,
    stage,
    imageSrc,
    imageFilter,
    action,
    mood,
    pointerTarget,
    frameCapFps,
    onHeadPoseTransform,
    evolutionTrialActive,
  });
  propsRef.current = {
    companionId,
    stage,
    imageSrc,
    imageFilter,
    action,
    mood,
    pointerTarget,
    frameCapFps,
    onHeadPoseTransform,
    evolutionTrialActive,
  };

  const smoothPointerRef = useRef({ x: 0, y: 0 });
  const actionStartRef = useRef<{ action: LivingActionState; startedAtMs: number }>({
    action: 'idle',
    startedAtMs: 0,
  });
  const particlePoolRef = useRef(createEvolutionParticlePool(144));
  const evoSeqStartMsRef = useRef<number>(-1);
  const evoBurstSpawnedRef = useRef<boolean>(false);
  const lastEvoNonceRef = useRef<number>(evolutionBurstNonce);
  const lastStepMsRef = useRef<number>(0);
  const chargeSpawnAccumRef = useRef<number>(0);
  const revealSpawnAccumRef = useRef<number>(0);
  const lastFootDustSecRef = useRef<number>(0);
  const lastYawnMoteSecRef = useRef<number>(0);
  const lastRoarRingSecRef = useRef<number>(0);

  const roarRingsRef = useRef<
    Array<{ x: number; y: number; radius: number; maxRadius: number; alpha: number; color: string }>
  >([]);

  const reactionParticlesRef = useRef<
    Array<{
      kind: 'heart' | 'spark' | 'zzz' | 'orb' | 'dust' | 'mist';
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      age: number;
      maxAge: number;
      color: string;
    }>
  >([]);

  useEffect(() => {
    if (action !== 'idle') {
      actionStartRef.current = { action, startedAtMs: performance.now() };
      if (action === 'evolve' && evoSeqStartMsRef.current < 0) {
        evoSeqStartMsRef.current = performance.now();
        evoBurstSpawnedRef.current = false;
      } else if (action !== 'evolve' && action !== 'walk') {
        const pal = getSpeciesEvolutionPalette(companionId);
        const rig = SPECIES_LIVING_RIGS[companionId];
        const tierLm = resolveTierLivingLandmarks(companionId, resolveModelTier(stage, imageSrc));
        const cx = CANVAS_SIZE * 0.5;
        const headY = CANVAS_SIZE * tierLm.headY;
        const mouthX = CANVAS_SIZE * tierLm.mouth.x;
        const mouthY = CANVAS_SIZE * tierLm.mouth.y;

        if (action === 'roar') {
          for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
            roarRingsRef.current.push({
              x: mouthX,
              y: mouthY,
              radius: 16 + ringIdx * 28,
              maxRadius: CANVAS_SIZE * 0.62,
              alpha: 0.96 - ringIdx * 0.2,
              color: ringIdx === 0 ? pal.core : rig.auraColor,
            });
          }
          for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
            const speed = 130 + Math.random() * 165;
            reactionParticlesRef.current.push({
              kind: 'spark',
              x: mouthX + Math.cos(angle) * 16,
              y: mouthY + Math.sin(angle) * 16,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              size: 4 + Math.random() * 3.5,
              age: 0,
              maxAge: 0.72 + Math.random() * 0.35,
              color: i % 2 === 0 ? pal.core : rig.auraColor,
            });
          }
        } else if (action === 'yawn') {
          for (let i = 0; i < 7; i++) {
            reactionParticlesRef.current.push({
              kind: i < 3 ? 'mist' : 'zzz',
              x: mouthX + (Math.random() - 0.5) * 34,
              y: mouthY - 8 - i * 4,
              vx: (Math.random() - 0.5) * 24,
              vy: -(28 + Math.random() * 24),
              size: i < 3 ? 16 + Math.random() * 12 : 16 + Math.random() * 7,
              age: 0,
              maxAge: 1.65 + Math.random() * 0.45,
              color: i < 3 ? '#bae6fd' : '#93c5fd',
            });
          }
        } else {
          const count = action === 'rest' ? 4 : action === 'skill' ? 14 : 9;
          for (let i = 0; i < count; i++) {
            const angle =
              -Math.PI * 0.5 + (Math.random() - 0.5) * (action === 'skill' ? Math.PI * 2 : 1.7);
            const speed = action === 'rest' ? 22 + Math.random() * 14 : 55 + Math.random() * 95;
            reactionParticlesRef.current.push({
              kind:
                action === 'pet'
                  ? 'heart'
                  : action === 'rest'
                  ? 'zzz'
                  : action === 'feed'
                  ? 'orb'
                  : 'spark',
              x: cx + (Math.random() - 0.5) * 92,
              y: headY + (action === 'feed' ? 35 : -10) + (Math.random() - 0.5) * 32,
              vx: Math.cos(angle) * speed * (action === 'rest' ? 0.45 : 0.85),
              vy: action === 'rest' ? -(26 + Math.random() * 18) : Math.sin(angle) * speed - 30,
              size:
                action === 'pet' || action === 'rest'
                  ? 12 + Math.random() * 6
                  : 3.5 + Math.random() * 3.5,
              age: 0,
              maxAge: action === 'rest' ? 1.5 + Math.random() * 0.4 : 0.78 + Math.random() * 0.45,
              color: i % 3 === 0 ? pal.core : i % 2 === 0 ? pal.primary : pal.secondary,
            });
          }
        }
        if (reactionParticlesRef.current.length > 56) {
          reactionParticlesRef.current.splice(0, reactionParticlesRef.current.length - 56);
        }
      }
    } else {
      actionStartRef.current = { action: 'idle', startedAtMs: 0 };
    }
  }, [action, companionId]);

  useEffect(() => {
    if (evolutionBurstNonce > lastEvoNonceRef.current) {
      lastEvoNonceRef.current = evolutionBurstNonce;
      evoSeqStartMsRef.current = performance.now();
      evoBurstSpawnedRef.current = false;
      actionStartRef.current = { action: 'evolve', startedAtMs: evoSeqStartMsRef.current };
    }
  }, [evolutionBurstNonce]);

  // Preload active Gotchi artwork into an offscreen HTMLImageElement
  useEffect(() => {
    let cancelled = false;
    setImageReady(false);
    setImageFailed(false);

    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      if (cancelled) return;
      imgRef.current = null;
      setImageFailed(true);
      onImageError?.();
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [imageSrc, onImageError]);

  // Bake skin tint, hair/crest transformations, headwear, gear, AND isolate character onto transparent free-roaming sprite
  useEffect(() => {
    const img = imgRef.current;
    if (!imageReady || !img || !img.complete || img.naturalWidth === 0) return;

    if (previousImageSrcRef.current !== imageSrc && freeSpriteCanvasRef.current) {
      const snapshot = document.createElement('canvas');
      snapshot.width = freeSpriteCanvasRef.current.width;
      snapshot.height = freeSpriteCanvasRef.current.height;
      const sctx = snapshot.getContext('2d');
      if (sctx) {
        sctx.drawImage(freeSpriteCanvasRef.current, 0, 0);
        previousFreeSpriteCanvasRef.current = snapshot;
      }
      previousImageSrcRef.current = imageSrc;
    }

    const modelTier = resolveModelTier(stage, imageSrc);
    const baked = composeGotchiPortraitCanvas(img, CANVAS_SIZE, {
      companionId,
      stage,
      modelTier,
      appearance: resolvedAppearance,
      equippedTiers,
      imageFilter,
    });
    composedCanvasRef.current = baked;
    const rig = SPECIES_LIVING_RIGS[companionId];
    const freeSprite = createFreeRoamingSprite(baked, rig.footPlaneY);
    freeSpriteCanvasRef.current = freeSprite;
    const tierLandmarks = resolveTierLivingLandmarks(companionId, modelTier);
    rigPartsRef.current = createFeatheredRigParts(freeSprite, tierLandmarks);
  }, [
    imageReady,
    companionId,
    stage,
    imageSrc,
    imageFilter,
    resolvedAppearance.skinTone,
    resolvedAppearance.skinFinish,
    resolvedAppearance.hairStyle,
    resolvedAppearance.headwear,
    equippedTiers.head,
    equippedTiers.rig,
    equippedTiers.module,
  ]);

  // Main living-character animation loop
  useEffect(() => {
    if (!imageReady) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let lastRenderMs = 0;
    let frameTick = 0;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      rafId = window.requestAnimationFrame(drawFrame);

      if (document.hidden) return;
      const targetFps = Math.max(10, Math.min(60, propsRef.current.frameCapFps || DEFAULT_FRAME_FPS));
      const minFrameMs = Math.max(16, Math.round(1000 / targetFps));
      if (nowMs - lastRenderMs < minFrameMs) return;
      lastRenderMs = nowMs;

      const img = imgRef.current;
      if (!img || !img.complete || img.naturalWidth === 0) return;

      const {
        companionId: cid,
        stage: curStage,
        imageSrc: curImageSrc,
        imageFilter: filterCss,
        action: curAction,
        mood: curMood,
        pointerTarget: targetPtr,
        evolutionTrialActive: trialCharging,
      } = propsRef.current;

      const reduced = isReducedMotionActive();
      const rig = SPECIES_LIVING_RIGS[cid];
      const modelTier = resolveModelTier(curStage, curImageSrc);
      const landmarks = resolveTierLivingLandmarks(cid, modelTier);
      const evoPalette = getSpeciesEvolutionPalette(cid);
      const timeSec = Math.max(0, (nowMs - startMs) / 1000);
      const dtSec = lastStepMsRef.current > 0 ? Math.max(0.001, Math.min(0.05, (nowMs - lastStepMsRef.current) / 1000)) : 0.033;
      lastStepMsRef.current = nowMs;

      // Compute evolution timeline
      const evoElapsedMs =
        evoSeqStartMsRef.current >= 0 ? nowMs - evoSeqStartMsRef.current : -1;
      const evoTimeline = computeEvolutionTimeline(
        evoElapsedMs,
        EVOLUTION_SEQUENCE_DURATION_MS,
        trialCharging
      );
      if (evoSeqStartMsRef.current >= 0 && evoElapsedMs >= EVOLUTION_SEQUENCE_DURATION_MS) {
        evoSeqStartMsRef.current = -1;
        evoBurstSpawnedRef.current = false;
        previousFreeSpriteCanvasRef.current = null;
      }

      // Smooth pointer gaze damping
      const lerp = reduced ? 1 : 0.14;
      smoothPointerRef.current.x += (targetPtr.x - smoothPointerRef.current.x) * lerp;
      smoothPointerRef.current.y += (targetPtr.y - smoothPointerRef.current.y) * lerp;

      let actionProgress = 0;
      if (curAction !== 'idle' && actionStartRef.current.action === curAction) {
        const dur = getActionDurationMs(curAction);
        actionProgress = dur > 0 ? Math.min(1, (nowMs - actionStartRef.current.startedAtMs) / dur) : 0;
      }

      const pose = computeLivingPose({
        companionId: cid,
        timeSec,
        action: curAction,
        actionProgress,
        mood: curMood,
        pointerX: smoothPointerRef.current.x,
        pointerY: smoothPointerRef.current.y,
        reducedMotion: reduced,
      });

      const W = CANVAS_SIZE;
      const H = CANVAS_SIZE;
      const coreX = W * (0.5 + pose.walkX);
      const coreY = H * (Math.max(0.28, Math.min(0.62, rig.pivotY - 0.14)) + pose.walkY);

      if (!reduced) {
        if (evoTimeline.phase === 'burst' && !evoBurstSpawnedRef.current) {
          evoBurstSpawnedRef.current = true;
          spawnEvolutionBurst(particlePoolRef.current, coreX, coreY, evoPalette, 78);
        }
        if (evoTimeline.phase === 'charge') {
          chargeSpawnAccumRef.current += dtSec;
          if (chargeSpawnAccumRef.current >= 0.09) {
            chargeSpawnAccumRef.current = 0;
            spawnChargeOrbitalParticles(particlePoolRef.current, coreX, coreY, evoPalette, 3);
          }
        } else {
          chargeSpawnAccumRef.current = 0;
        }
        if (evoTimeline.phase === 'reveal') {
          revealSpawnAccumRef.current += dtSec;
          if (revealSpawnAccumRef.current >= 0.085) {
            revealSpawnAccumRef.current = 0;
            spawnRevealStarlightParticles(particlePoolRef.current, coreX, coreY, evoPalette, 4);
          }
        } else {
          revealSpawnAccumRef.current = 0;
        }

        // Autonomous or active walk footstep dust puffs under the stepping foot
        if (pose.walkActivity > 0.3 && timeSec - lastFootDustSecRef.current >= 0.22) {
          lastFootDustSecRef.current = timeSec;
          const footSide = pose.leftLegLiftY >= pose.rightLegLiftY ? -1 : 1;
          reactionParticlesRef.current.push({
            kind: 'dust',
            x: W * (0.5 + pose.walkX + footSide * landmarks.legPivotOffsetX),
            y: H * (rig.footPlaneY + 0.015),
            vx: -footSide * (18 + Math.random() * 14),
            vy: -(12 + Math.random() * 14),
            size: 7 + Math.random() * 6,
            age: 0,
            maxAge: 0.58,
            color: rig.auraColor,
          });
        }

        // Autonomous roar shockwave rings & fiery sparks projecting outward from snout tip
        if (pose.roarIntensity > 0.4 && timeSec - lastRoarRingSecRef.current >= 0.34) {
          lastRoarRingSecRef.current = timeSec;
          const mouthPt = transformLandmarkPoint(landmarks.mouth.x, landmarks.mouth.y, rig, pose);
          const dirX = landmarks.facingDir === 0 ? 0 : landmarks.facingDir;
          const mx = mouthPt.x * W + dirX * 22;
          const my = mouthPt.y * H;
          roarRingsRef.current.push({
            x: mx,
            y: my,
            radius: 18,
            maxRadius: W * 0.44,
            alpha: 0.52 * pose.roarIntensity,
            color: rig.auraColor,
          });
          for (let i = 0; i < 6; i++) {
            const baseAngle = dirX < 0 ? Math.PI : dirX > 0 ? 0 : -Math.PI * 0.2;
            const angle = baseAngle + (Math.random() - 0.5) * 1.6;
            const speed = 120 + Math.random() * 120;
            reactionParticlesRef.current.push({
              kind: 'spark',
              x: mx + Math.cos(angle) * 12,
              y: my + Math.sin(angle) * 12,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 20,
              size: 3 + Math.random() * 2.5,
              age: 0,
              maxAge: 0.52 + Math.random() * 0.25,
              color: i % 2 === 0 ? evoPalette.core : rig.auraColor,
            });
          }
        }

        // Autonomous yawn breath mist & sleepy Z motes drifting cleanly beside/ahead of snout
        if (pose.yawnIntensity > 0.38 && timeSec - lastYawnMoteSecRef.current >= 0.36) {
          lastYawnMoteSecRef.current = timeSec;
          const mouthPt = transformLandmarkPoint(landmarks.mouth.x, landmarks.mouth.y, rig, pose);
          const dirX = landmarks.facingDir === 0 ? 0.35 : landmarks.facingDir;
          const mx = mouthPt.x * W + dirX * 26;
          const my = mouthPt.y * H - 4;
          reactionParticlesRef.current.push({
            kind: 'mist',
            x: mx + (Math.random() - 0.5) * 14,
            y: my,
            vx: dirX * 22 + (Math.random() - 0.5) * 12,
            vy: -(24 + Math.random() * 16),
            size: 10 + Math.random() * 8,
            age: 0,
            maxAge: 1.05,
            color: '#bae6fd',
          });
          reactionParticlesRef.current.push({
            kind: 'zzz',
            x: mx + dirX * 8,
            y: my - 20,
            vx: dirX * 14 + (Math.random() - 0.5) * 10,
            vy: -(32 + Math.random() * 16),
            size: 15 + Math.random() * 5,
            age: 0,
            maxAge: 1.25,
            color: '#93c5fd',
          });
        }
      }

      const activeParticleCount = reduced
        ? 0
        : stepEvolutionParticles(particlePoolRef.current, dtSec, coreX, coreY);

      if (propsRef.current.onHeadPoseTransform) {
        const headPt = transformLandmarkPoint(0.5, landmarks.headY, rig, pose);
        propsRef.current.onHeadPoseTransform(
          headPt.x - 0.5,
          headPt.y - landmarks.headY,
          pose.headTiltRad
        );
      }

      const freeSprite = freeSpriteCanvasRef.current ?? composedCanvasRef.current;
      const prevFreeSprite = previousFreeSpriteCanvasRef.current;
      const sourceDrawable: CanvasImageSource = freeSprite ?? img;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.filter = 'none';

      try {

      // 1. Open Cyber Studio Backdrop (no boxed pedestal wall confinement!)
      const bgGrad = ctx.createRadialGradient(
        W * (0.5 + pose.walkX * 0.45 + pose.gazeX * 0.04),
        H * (0.4 + pose.breathCycle * 0.015),
        W * 0.06,
        W * 0.5,
        H * 0.48,
        W * 0.72
      );
      bgGrad.addColorStop(0, `${rig.auraColor}28`);
      bgGrad.addColorStop(0.52, '#111824');
      bgGrad.addColorStop(1, '#080B10');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle open cyber studio floor horizon & perspective telemetry grid (y >= 0.71 * H)
      const horizonY = H * 0.71;
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, H);
      floorGrad.addColorStop(0, 'rgba(13, 19, 28, 0)');
      floorGrad.addColorStop(0.32, '#0d141f');
      floorGrad.addColorStop(1, '#070a0f');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, W, H - horizonY);

      if (!reduced) {
        ctx.save();
        ctx.strokeStyle = rig.auraColor;
        ctx.lineWidth = 1;
        // Perspective depth rays across open stage floor
        for (let i = -5; i <= 5; i++) {
          ctx.globalAlpha = 0.14 - Math.abs(i) * 0.014;
          ctx.beginPath();
          ctx.moveTo(W * 0.5 + i * W * 0.075, horizonY);
          ctx.lineTo(W * 0.5 + i * W * 0.19, H);
          ctx.stroke();
        }
        // Horizontal perspective depth lines
        const depthSteps = [0.06, 0.15, 0.27, 0.43, 0.64, 0.9];
        for (const ds of depthSteps) {
          const ly = horizonY + ds * (H - horizonY);
          ctx.globalAlpha = 0.08 + ds * 0.09;
          ctx.beginPath();
          ctx.moveTo(0, ly);
          ctx.lineTo(W, ly);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Apply camera shake (roar rumble + evolution tremor) & evolution spring zoom
      const totalShakeX = (evoTimeline.shakeX + pose.cameraShakeX) * W;
      const totalShakeY = (evoTimeline.shakeY + pose.cameraShakeY) * H;
      if (!reduced && (evoTimeline.scaleBoost !== 1 || totalShakeX !== 0 || totalShakeY !== 0)) {
        ctx.translate(W * 0.5 + totalShakeX, H * 0.5 + totalShakeY);
        ctx.scale(evoTimeline.scaleBoost, evoTimeline.scaleBoost);
        ctx.translate(-W * 0.5, -H * 0.5);
      }

      // 2. Dynamic Ground Contact Shadow following the Gotchi freely across the stage
      const shadowCenterX = W * (0.5 + pose.walkX);
      const shadowCenterY = H * (rig.footPlaneY + 0.028);
      const liftRatio = Math.max(-0.4, Math.min(1.5, -pose.walkY / 0.05));
      const shadowScale = Math.max(0.68, 1 - liftRatio * 0.22);
      const shadowAlpha = Math.max(0.24, 0.62 - liftRatio * 0.24);

      const shadowGrad = ctx.createRadialGradient(
        shadowCenterX,
        shadowCenterY,
        W * 0.02,
        shadowCenterX,
        shadowCenterY,
        W * 0.22 * shadowScale
      );
      shadowGrad.addColorStop(0, `rgba(2, 6, 12, ${shadowAlpha.toFixed(2)})`);
      shadowGrad.addColorStop(0.58, `rgba(4, 10, 18, ${(shadowAlpha * 0.55).toFixed(2)})`);
      shadowGrad.addColorStop(1, 'rgba(4, 10, 18, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(
        shadowCenterX,
        shadowCenterY,
        Math.max(1, W * 0.22 * shadowScale),
        Math.max(1, H * 0.042 * shadowScale),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Subtle traveling aura ring beneath the companion's feet
      if (!reduced) {
        const ringPulse = 0.5 + 0.5 * Math.sin(timeSec * 2.8);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = rig.auraColor;
        ctx.lineWidth = 1.8 + pose.actionGlow * 1.5;
        ctx.globalAlpha = 0.22 + ringPulse * 0.16 + pose.actionGlow * 0.28;
        ctx.beginPath();
        ctx.ellipse(
          shadowCenterX,
          shadowCenterY,
          Math.max(1, W * (0.19 + ringPulse * 0.02) * shadowScale),
          Math.max(1, H * 0.032 * shadowScale),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // 3. Draw Gotchi Character with feathered bipedal stride legs, torso, and articulated lower jaw
      ctx.filter = !freeSprite && filterCss && filterCss !== 'none' ? filterCss : 'none';
      const rigParts = rigPartsRef.current;

      const drawArticulatedCharacter = (
        fallbackDrawable: CanvasImageSource,
        parts: FeatheredRigParts | null,
        alpha = 1
      ) => {
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.translate(W * (0.5 + pose.walkX), H * (rig.pivotY + pose.walkY));
        ctx.rotate(pose.bodyTiltRad);
        // Strictly uniform X/Y scale preserves natural proportions with zero distortion
        ctx.scale(pose.uniformScale, pose.uniformScale);
        ctx.translate(-W * 0.5, -H * rig.pivotY);

        if (parts && !reduced) {
          const hipY = landmarks.hipY * H;
          const leftHipX = (0.5 - landmarks.legPivotOffsetX) * W;
          const rightHipX = (0.5 + landmarks.legPivotOffsetX) * W;

          const drawLeg = (
            legCanvas: HTMLCanvasElement,
            hipX: number,
            swingX: number,
            liftY: number,
            rotRad: number
          ) => {
            ctx.save();
            ctx.translate(hipX + swingX * W, hipY - liftY * H);
            ctx.rotate(rotRad);
            ctx.translate(-hipX, -hipY);
            ctx.drawImage(legCanvas, 0, 0, W, H);
            ctx.restore();
          };

          // Draw trailing leg first so lifted leading leg sits cleanly in front
          if (pose.leftLegLiftY <= pose.rightLegLiftY) {
            drawLeg(parts.leftLegCanvas, leftHipX, pose.leftLegSwingX, pose.leftLegLiftY, pose.leftLegRotRad);
            drawLeg(parts.rightLegCanvas, rightHipX, pose.rightLegSwingX, pose.rightLegLiftY, pose.rightLegRotRad);
          } else {
            drawLeg(parts.rightLegCanvas, rightHipX, pose.rightLegSwingX, pose.rightLegLiftY, pose.rightLegRotRad);
            drawLeg(parts.leftLegCanvas, leftHipX, pose.leftLegSwingX, pose.leftLegLiftY, pose.leftLegRotRad);
          }

          // Upper torso/head overlaps hip joints seamlessly
          ctx.drawImage(parts.torsoCanvas, 0, 0, W, H);

          // Articulated lower jaw hinge & subtle forward sonic aura during roar/yawn (zero snout-covering circles!)
          if (pose.jawOpenNorm > 0.04) {
            const jaw = pose.jawOpenNorm;
            const jawDropPx = jaw * Math.max(9, landmarks.mouth.h * H * 0.44);
            ctx.drawImage(
              parts.jawPatchCanvas,
              parts.jawPatchBox.x,
              parts.jawPatchBox.y + jawDropPx,
              parts.jawPatchBox.w,
              parts.jawPatchBox.h
            );

            if (pose.roarIntensity > 0.14) {
              const dirX = landmarks.facingDir === 0 ? 0 : landmarks.facingDir;
              const mx = landmarks.mouth.x * W + dirX * 22;
              const my = landmarks.mouth.y * H;
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              const roarGlow = ctx.createRadialGradient(
                mx,
                my,
                2,
                mx,
                my,
                Math.max(12, landmarks.mouth.w * W * (0.95 + pose.roarIntensity * 0.65))
              );
              roarGlow.addColorStop(0, `${evoPalette.core}88`);
              roarGlow.addColorStop(0.55, `${rig.auraColor}55`);
              roarGlow.addColorStop(1, 'rgba(255,255,255,0)');
              ctx.globalAlpha *= pose.roarIntensity * 0.48;
              ctx.fillStyle = roarGlow;
              ctx.beginPath();
              ctx.arc(mx, my, Math.max(8, landmarks.mouth.w * W * 1.25), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        } else {
          ctx.drawImage(fallbackDrawable, 0, 0, W, H);
        }

        ctx.restore();
      };

      const isMorphing =
        prevFreeSprite &&
        evoTimeline.phase !== 'idle' &&
        evoTimeline.phase !== 'charge' &&
        evoTimeline.crossfadeProgress < 0.995;

      if (isMorphing && prevFreeSprite) {
        drawArticulatedCharacter(prevFreeSprite, null, 1);
        ctx.save();
        const wipeY = Math.max(0, Math.min(H, evoTimeline.revealScanY * H));
        ctx.beginPath();
        ctx.rect(0, wipeY, W, H - wipeY);
        ctx.clip();
        drawArticulatedCharacter(sourceDrawable, rigParts, Math.max(0.15, evoTimeline.crossfadeProgress));
        ctx.restore();
      } else {
        drawArticulatedCharacter(sourceDrawable, rigParts, 1);
      }

      ctx.filter = 'none';

      // 4. Living studio key-light breathing sheen sweeping smoothly across fur/armor
      if (!reduced) {
        const keyLightX = W * (0.48 + pose.walkX * 0.75 + pose.gazeX * 0.12 + Math.sin(timeSec * 1.15) * 0.06);
        const keyLightY = H * (0.28 + pose.walkY + pose.breathCycle * 0.03);
        const lightGrad = ctx.createRadialGradient(keyLightX, keyLightY, W * 0.04, keyLightX, keyLightY, W * 0.44);
        const sheenAlpha = 0.06 + pose.actionGlow * 0.1 + pose.roarIntensity * 0.08;
        lightGrad.addColorStop(0, `rgba(255, 255, 255, ${sheenAlpha.toFixed(3)})`);
        lightGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // 5. Organic eye catchlights & feathered natural blinking (tier-calibrated)
      for (const eye of landmarks.eyes) {
        const pt = transformLandmarkPoint(eye.x, eye.y, rig, pose);
        const cx = pt.x * W;
        const cy = pt.y * H;
        const rx = eye.rx * W * pose.uniformScale;
        const ry = eye.ry * H * pose.uniformScale;

        // Subtle live catchlight glint shifting with cursor gaze when eye is open
        if (!reduced && pose.blinkFactor < 0.45) {
          const glintAlpha = (1 - pose.blinkFactor * 2) * (0.42 + pose.roarIntensity * 0.35);
          const gx = cx - rx * 0.22 + pose.gazeX * rx * 0.28;
          const gy = cy - ry * 0.26 + pose.gazeY * ry * 0.22;
          ctx.fillStyle = pose.roarIntensity > 0.3 ? evoPalette.core : eye.catchlightColor;
          ctx.globalAlpha = Math.min(0.95, glintAlpha);
          ctx.beginPath();
          ctx.arc(gx, gy, Math.max(1.6, rx * (0.2 + pose.roarIntensity * 0.1)), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Smooth feathered upper-to-lower eyelid blink / drowsy yawn squint
        if (pose.blinkFactor > 0.04) {
          const lidH = ry * 1.18 * pose.blinkFactor;
          const lidGrad = ctx.createRadialGradient(
            cx,
            cy - ry * 0.3,
            rx * 0.15,
            cx,
            cy,
            rx * 1.25
          );
          lidGrad.addColorStop(0, eye.lidColor);
          lidGrad.addColorStop(0.78, eye.lidColor);
          lidGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(pose.bodyTiltRad);
          ctx.globalAlpha = Math.min(0.95, pose.blinkFactor * 1.05);
          ctx.fillStyle = lidGrad;
          ctx.beginPath();
          ctx.ellipse(0, -ry * (1 - pose.blinkFactor) * 0.45, rx * 1.15, Math.max(1.5, lidH), 0, 0, Math.PI * 2);
          ctx.fill();

          if (pose.blinkFactor > 0.55) {
            ctx.strokeStyle = 'rgba(10, 12, 16, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, ry * 0.08, rx * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 6. Cyber-optic monocle living aperture pulse
      if (landmarks.optic && !reduced) {
        const pt = transformLandmarkPoint(landmarks.optic.x, landmarks.optic.y, rig, pose);
        const ox = pt.x * W;
        const oy = pt.y * H;
        const or = landmarks.optic.r * W * pose.uniformScale;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const opticGrad = ctx.createRadialGradient(ox, oy, or * 0.1, ox, oy, or * 1.25);
        const pulseAlpha = 0.16 + pose.opticPulse * 0.18 + pose.actionGlow * 0.22;
        opticGrad.addColorStop(0, `rgba(254, 243, 199, ${(pulseAlpha * 0.9).toFixed(3)})`);
        opticGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(pulseAlpha * 0.65).toFixed(3)})`);
        opticGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = opticGrad;
        ctx.beginPath();
        ctx.arc(ox, oy, or * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Visor / Holo-shield / Tactical glasses gentle light sweep
      if (landmarks.visor && !reduced) {
        const pt = transformLandmarkPoint(landmarks.visor.x, landmarks.visor.y, rig, pose);
        const vx = pt.x * W;
        const vy = pt.y * H;
        const vw = landmarks.visor.w * W * pose.uniformScale;
        const vh = landmarks.visor.h * H * pose.uniformScale;
        const sweepU = (timeSec * 0.34) % 1;
        const sweepX = vx - vw * 0.5 + sweepU * vw;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.beginPath();
        ctx.ellipse(vx, vy, vw * 0.52, vh * 0.55, pose.bodyTiltRad, 0, Math.PI * 2);
        ctx.clip();

        const sweepGrad = ctx.createLinearGradient(sweepX - vw * 0.2, vy - vh * 0.5, sweepX + vw * 0.2, vy + vh * 0.5);
        const sweepAlpha = 0.14 + pose.opticPulse * 0.1 + pose.actionGlow * 0.18;
        sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
        sweepGrad.addColorStop(0.5, `rgba(224, 242, 254, ${sweepAlpha.toFixed(3)})`);
        sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(vx - vw * 0.6, vy - vh * 0.6, vw * 1.2, vh * 1.2);
        ctx.restore();
      }

      // 9. Roar Sonic Shockwave Rings expanding from mouth
      if (!reduced && roarRingsRef.current.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = roarRingsRef.current.length - 1; i >= 0; i--) {
          const ring = roarRingsRef.current[i];
          ring.radius += dtSec * W * 0.58;
          ring.alpha -= dtSec * 1.45;
          if (ring.alpha <= 0.02 || ring.radius >= ring.maxRadius) {
            roarRingsRef.current.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(1.5, 4.5 * (1 - ring.radius / ring.maxRadius));
          ctx.globalAlpha = ring.alpha;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 10. Species-distinct ambient perimeter signatures & floating studio dust motes
      if (!reduced) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        if (cid === 'platygotchi') {
          for (let r = 0; r < 2; r++) {
            const waveP = (((timeSec * 0.48 + r * 0.5) % 1) + 1) % 1;
            ctx.strokeStyle = rig.auraColor;
            ctx.lineWidth = 2.0;
            ctx.globalAlpha = (1 - waveP) * 0.36;
            ctx.beginPath();
            ctx.ellipse(
              shadowCenterX,
              shadowCenterY - 4,
              Math.max(1, W * (0.18 + waveP * 0.2)),
              Math.max(1, H * (0.028 + waveP * 0.032)),
              0,
              Math.PI * 0.08,
              Math.PI * 0.92
            );
            ctx.stroke();
          }
        } else if (cid === 'koalagotchi') {
          for (let b = 0; b < 5; b++) {
            const barH = 14 + (Math.sin(timeSec * 4.6 + b * 1.1) * 0.5 + 0.5) * 24;
            const by = H * 0.42 + (b - 2) * 15;
            ctx.strokeStyle = rig.auraColor;
            ctx.lineWidth = 3.0;
            ctx.lineCap = 'round';
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.moveTo(W * 0.055, by - barH * 0.45);
            ctx.lineTo(W * 0.055, by + barH * 0.45);
            ctx.moveTo(W * 0.945, by - barH * 0.45);
            ctx.lineTo(W * 0.945, by + barH * 0.45);
            ctx.stroke();
          }
        } else if (cid === 'gatorgotchi' || cid === 'dingogotchi') {
          const sweepA = timeSec * 1.65;
          ctx.strokeStyle = rig.auraColor;
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.38;
          ctx.beginPath();
          ctx.arc(W * 0.5, H * 0.48, W * 0.44, sweepA, sweepA + 0.62);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(W * 0.5, H * 0.48, W * 0.44, sweepA + Math.PI, sweepA + Math.PI + 0.48);
          ctx.stroke();
        } else if (cid === 'cassogotchi' || cid === 'netgotchi') {
          const nodes = [
            { x: W * 0.08, y: H * 0.2 },
            { x: W * 0.15, y: H * 0.34 },
            { x: W * 0.92, y: H * 0.22 },
            { x: W * 0.85, y: H * 0.36 },
          ];
          ctx.strokeStyle = rig.auraColor;
          ctx.lineWidth = 1.6;
          ctx.globalAlpha = 0.34 + 0.14 * Math.sin(timeSec * 3.0);
          ctx.beginPath();
          ctx.moveTo(nodes[0].x, nodes[0].y);
          ctx.lineTo(nodes[1].x, nodes[1].y);
          ctx.moveTo(nodes[2].x, nodes[2].y);
          ctx.lineTo(nodes[3].x, nodes[3].y);
          ctx.stroke();
        } else {
          const orbitA = timeSec * 1.15;
          for (let k = 0; k < 4; k++) {
            const a = orbitA + (k * Math.PI * 2) / 4;
            const ox = W * 0.5 + Math.cos(a) * W * 0.42;
            const oy = H * 0.5 + Math.sin(a) * H * 0.37;
            ctx.fillStyle = rig.auraColor;
            ctx.globalAlpha = 0.36 + 0.2 * Math.sin(timeSec * 3.2 + k);
            ctx.beginPath();
            ctx.arc(ox, oy, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (const mote of AMBIENT_MOTES) {
          const my = (((mote.y - timeSec * mote.speedY) % 0.84) + 0.84) % 0.84 + 0.05;
          const mx = mote.x + Math.sin(timeSec * 1.4 + mote.driftPhase) * 0.032;
          const twinkle = 0.4 + 0.6 * Math.sin(timeSec * 2.9 + mote.driftPhase);
          ctx.fillStyle = rig.auraColor;
          ctx.globalAlpha = mote.alpha * twinkle;
          ctx.beginPath();
          ctx.arc(mx * W, my * H, mote.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 11. Reaction & Footstep Dust & Yawn Mist Particles
      if (!reduced && reactionParticlesRef.current.length > 0) {
        ctx.save();
        const rps = reactionParticlesRef.current;
        for (let i = rps.length - 1; i >= 0; i--) {
          const rp = rps[i];
          rp.age += dtSec;
          if (rp.age >= rp.maxAge) {
            rps.splice(i, 1);
            continue;
          }
          rp.x += rp.vx * dtSec;
          rp.y += rp.vy * dtSec;
          if (rp.kind === 'spark' || rp.kind === 'orb') {
            rp.vy += 90 * dtSec;
          } else {
            rp.vx += Math.sin(timeSec * 4 + i) * 14 * dtSec;
          }
          const t = rp.age / rp.maxAge;
          const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
          ctx.globalAlpha = alpha * 0.85;

          if (rp.kind === 'heart') {
            const s = rp.size * 0.55;
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            ctx.moveTo(rp.x, rp.y + s * 0.55);
            ctx.bezierCurveTo(rp.x - s, rp.y - s * 0.25, rp.x - s * 0.95, rp.y - s * 1.15, rp.x, rp.y - s * 0.4);
            ctx.bezierCurveTo(rp.x + s * 0.95, rp.y - s * 1.15, rp.x + s, rp.y - s * 0.25, rp.x, rp.y + s * 0.55);
            ctx.fill();
          } else if (rp.kind === 'zzz') {
            ctx.fillStyle = '#93c5fd';
            ctx.font = `700 ${Math.round(rp.size + t * 5)}px ui-monospace, monospace`;
            ctx.fillText('Z', rp.x, rp.y);
          } else if (rp.kind === 'dust') {
            ctx.fillStyle = rp.color;
            ctx.globalAlpha = alpha * 0.34;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.size * (0.7 + t * 0.8), 0, Math.PI * 2);
            ctx.fill();
          } else if (rp.kind === 'mist') {
            ctx.fillStyle = rp.color;
            ctx.globalAlpha = alpha * 0.28;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.size * (0.65 + t * 0.9), 0, Math.PI * 2);
            ctx.fill();
          } else if (rp.kind === 'orb') {
            ctx.fillStyle = rp.color;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(rp.x, rp.y);
            ctx.lineTo(rp.x - rp.vx * 0.05, rp.y - rp.vy * 0.05);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 12. Subtle aura glow around character during active actions
      if (pose.actionGlow > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const auraGrad = ctx.createRadialGradient(
          W * (0.5 + pose.walkX),
          H * 0.46,
          W * 0.22,
          W * (0.5 + pose.walkX),
          H * 0.46,
          W * 0.54
        );
        auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        auraGrad.addColorStop(
          0.84,
          `${rig.auraColor}${Math.round(pose.actionGlow * 68)
            .toString(16)
            .padStart(2, '0')}`
        );
        auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // 13. Evolution FX: Ascension beam, dual shockwave rings, luminous wipe seam, particle burst & peak flash
      if (evoTimeline.phase !== 'idle' || activeParticleCount > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        if (evoTimeline.beamAlpha > 0.01) {
          const halfBeamW = W * evoTimeline.beamWidthRatio * 0.5;
          const beamGrad = ctx.createLinearGradient(coreX - halfBeamW, 0, coreX + halfBeamW, 0);
          beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
          beamGrad.addColorStop(0.32, evoPalette.primary);
          beamGrad.addColorStop(0.5, evoPalette.core);
          beamGrad.addColorStop(0.68, evoPalette.secondary);
          beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = evoTimeline.beamAlpha;
          ctx.fillStyle = beamGrad;
          ctx.fillRect(coreX - halfBeamW, 0, halfBeamW * 2, H);
        }

        if (isMorphing && evoTimeline.revealScanY >= 0 && evoTimeline.revealScanY <= 1) {
          const sy = evoTimeline.revealScanY * H;
          const seamGrad = ctx.createLinearGradient(0, sy - 24, 0, sy + 24);
          seamGrad.addColorStop(0, 'rgba(255,255,255,0)');
          seamGrad.addColorStop(0.5, evoPalette.core);
          seamGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = 0.85 * Math.sin(evoTimeline.crossfadeProgress * Math.PI);
          ctx.fillStyle = seamGrad;
          ctx.fillRect(0, sy - 24, W, 48);
        }

        if (!reduced && evoTimeline.shockwaveAlphaA > 0.02) {
          ctx.strokeStyle = evoPalette.primary;
          ctx.lineWidth = 5 * (1 - evoTimeline.shockwaveRadiusA * 0.65);
          ctx.globalAlpha = evoTimeline.shockwaveAlphaA;
          ctx.beginPath();
          ctx.arc(coreX, coreY, evoTimeline.shockwaveRadiusA * W, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (!reduced && evoTimeline.shockwaveAlphaB > 0.02) {
          ctx.strokeStyle = evoPalette.secondary;
          ctx.lineWidth = 3.5 * (1 - evoTimeline.shockwaveRadiusB * 0.6);
          ctx.globalAlpha = evoTimeline.shockwaveAlphaB;
          ctx.beginPath();
          ctx.arc(coreX, coreY, evoTimeline.shockwaveRadiusB * W, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (!reduced && evoTimeline.phase === 'charge') {
          const pulse = 0.85 + 0.15 * Math.sin(timeSec * 3.8);
          ctx.strokeStyle = evoPalette.primary;
          ctx.lineWidth = 2.4;
          ctx.globalAlpha = 0.42 * pulse;
          ctx.beginPath();
          ctx.ellipse(shadowCenterX, shadowCenterY, W * 0.31 * pulse, H * 0.055 * pulse, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (!reduced) {
          const pool = particlePoolRef.current;
          for (let i = 0; i < pool.particles.length; i++) {
            const p = pool.particles[i];
            if (!p.active || p.alpha <= 0.02) continue;
            ctx.globalAlpha = p.alpha;
            if (p.kind === 'spark') {
              ctx.strokeStyle = p.color;
              ctx.lineWidth = p.size;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
              ctx.stroke();
            } else if (p.kind === 'star') {
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rotation);
              ctx.fillStyle = p.color;
              const s = p.size;
              const inner = s * 0.28;
              ctx.beginPath();
              ctx.moveTo(0, -s);
              ctx.lineTo(inner, -inner);
              ctx.lineTo(s, 0);
              ctx.lineTo(inner, inner);
              ctx.lineTo(0, s);
              ctx.lineTo(-inner, inner);
              ctx.lineTo(-s, 0);
              ctx.lineTo(-inner, -inner);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            } else {
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        if (!reduced && evoTimeline.flashAlpha > 0.01) {
          const flashGrad = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, W * 0.65);
          flashGrad.addColorStop(0, evoPalette.core);
          flashGrad.addColorStop(0.55, evoPalette.primary);
          flashGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = evoTimeline.flashAlpha;
          ctx.fillStyle = flashGrad;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.restore();
      }

      } finally {
        ctx.restore();
      }

      canvas.dataset.evolutionPhase = evoTimeline.phase;
      canvas.dataset.evolutionParticles = String(activeParticleCount);
      const liveBehavior =
        pose.roarIntensity > 0.35
          ? 'roaring'
          : pose.yawnIntensity > 0.35
          ? 'yawning'
          : pose.walkActivity > 0.3
          ? 'walking'
          : 'looking';
      if (canvas.dataset.liveBehavior !== liveBehavior) {
        canvas.dataset.liveBehavior = liveBehavior;
      }
      frameTick += 1;
      if (frameTick % 10 === 0) {
        canvas.dataset.frameTick = String(frameTick);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [imageReady]);

  if (imageFailed) {
    return null;
  }

  return (
    <div className="relative w-full h-full select-none">
      {!imageReady && (
        <img
          src={imageSrc}
          alt={`${companionName} — ${stageTitle}`}
          referrerPolicy="no-referrer"
          style={{ filter: imageFilter }}
          className="w-full h-full object-cover"
        />
      )}

      <canvas
        ref={canvasRef}
        width={CANVAS_SIZE}
        height={CANVAS_SIZE}
        role="button"
        tabIndex={0}
        aria-label={`Interact with living ${companionName} (${stageTitle}) — click or press Enter to pet`}
        data-testid="living-gotchi-canvas"
        data-companion-id={companionId}
        data-live-action={action}
        data-ready={imageReady ? 'true' : 'false'}
        onClick={onPet}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPet();
          }
        }}
        className={`w-full h-full object-cover cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-secondary)] transition-opacity duration-200 ${
          imageReady ? 'opacity-100' : 'opacity-0 absolute inset-0'
        }`}
      />
    </div>
  );
};
