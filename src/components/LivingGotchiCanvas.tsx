import React, { useEffect, useRef, useState } from 'react';
import { CompanionId, CompanionMood } from '../data/seedData';
import {
  computeLivingPose,
  computeSliceDeformation,
  LivingActionState,
  SPECIES_LIVING_RIGS,
  transformLandmarkPoint,
} from '../utils/livingGotchiMotion';

import { DEFAULT_GOTCHI_APPEARANCES, type GotchiAppearance } from '../utils/cyberpunkThemes';
import { resolveModelTier } from '../utils/gotchiHeadAnchors';
import {
  composeGotchiPortraitCanvas,
  type EquippedGearTiers,
} from '../utils/gotchiPortraitTransforms';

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
}

const CANVAS_SIZE = 576;
const SLICE_COUNT = 40;
const DEFAULT_FRAME_FPS = 30; // Smooth ~30fps default so headless browsers, mobile WebViews, and Raspberry Pi 5 stay silky without starving CPU

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftPhase: number;
  alpha: number;
}

const AMBIENT_MOTES: AmbientMote[] = [
  { x: 0.11, y: 0.22, r: 1.8, speedY: 0.011, driftPhase: 0.4, alpha: 0.26 },
  { x: 0.89, y: 0.18, r: 1.6, speedY: 0.009, driftPhase: 1.9, alpha: 0.24 },
  { x: 0.08, y: 0.58, r: 1.4, speedY: 0.012, driftPhase: 3.1, alpha: 0.2 },
  { x: 0.92, y: 0.52, r: 1.9, speedY: 0.01, driftPhase: 4.5, alpha: 0.22 },
  { x: 0.15, y: 0.72, r: 1.5, speedY: 0.008, driftPhase: 2.3, alpha: 0.18 },
  { x: 0.86, y: 0.7, r: 1.5, speedY: 0.011, driftPhase: 5.2, alpha: 0.18 },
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
      return 1150;
    default:
      return 0;
  }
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
}) => {
  const resolvedAppearance = appearance ?? DEFAULT_GOTCHI_APPEARANCES[companionId];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const composedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  // Store latest mutable state in refs so RAF loop runs continuously without tearing down
  const propsRef = useRef({
    companionId,
    imageFilter,
    action,
    mood,
    pointerTarget,
    frameCapFps,
    onHeadPoseTransform,
  });
  propsRef.current = {
    companionId,
    imageFilter,
    action,
    mood,
    pointerTarget,
    frameCapFps,
    onHeadPoseTransform,
  };

  const smoothPointerRef = useRef({ x: 0, y: 0 });
  const actionStartRef = useRef<{ action: LivingActionState; startedAtMs: number }>({
    action: 'idle',
    startedAtMs: 0,
  });

  useEffect(() => {
    if (action !== 'idle') {
      actionStartRef.current = { action, startedAtMs: performance.now() };
    } else {
      actionStartRef.current = { action: 'idle', startedAtMs: 0 };
    }
  }, [action]);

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

  // Bake skin tint, hair/crest transformations, headwear, and modular gear onto offscreen canvas
  useEffect(() => {
    const img = imgRef.current;
    if (!imageReady || !img || !img.complete || img.naturalWidth === 0) return;
    composedCanvasRef.current = composeGotchiPortraitCanvas(img, CANVAS_SIZE, {
      companionId,
      stage,
      modelTier: resolveModelTier(stage, imageSrc),
      appearance: resolvedAppearance,
      equippedTiers,
      imageFilter,
    });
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
        imageFilter: filterCss,
        action: curAction,
        mood: curMood,
        pointerTarget: targetPtr,
      } = propsRef.current;

      const reduced = isReducedMotionActive();
      const rig = SPECIES_LIVING_RIGS[cid];
      const timeSec = (nowMs - startMs) / 1000;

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

      if (propsRef.current.onHeadPoseTransform) {
        const headPt = transformLandmarkPoint(0.5, rig.headY, rig, pose);
        propsRef.current.onHeadPoseTransform(
          headPt.x - 0.5,
          headPt.y - rig.headY,
          0
        );
      }

      const W = CANVAS_SIZE;
      const H = CANVAS_SIZE;
      const composed = composedCanvasRef.current;
      const sourceDrawable: CanvasImageSource = composed ?? img;
      const srcW = composed ? composed.width : img.naturalWidth;
      const srcH = composed ? composed.height : img.naturalHeight;

      ctx.save();
      ctx.fillStyle = '#0B0F14';
      ctx.fillRect(0, 0, W, H);

      // Filter already baked into composed canvas; only apply dynamically on fallback raw img
      ctx.filter = !composed && filterCss && filterCss !== 'none' ? filterCss : 'none';

      // Draw articulated horizontal slices with 1.5px vertical overlap to eliminate any seam lines.
      // Base slices below rig.pedestalY stay anchored at exact dx=0, dy=0, scaleX=1.
      const sliceSrcH = srcH / SLICE_COUNT;
      const sliceDstH = H / SLICE_COUNT;

      for (let i = 0; i < SLICE_COUNT; i++) {
        const yNorm = (i + 0.5) / SLICE_COUNT;
        const def = computeSliceDeformation(yNorm, rig, pose);

        const drawW = W * def.scaleX;
        const drawX = (W - drawW) * 0.5 + def.dx * W;
        const drawY = i * sliceDstH + def.dy * H;

        // Slight +1.5px overlap prevents subpixel seams during vertical breathing
        ctx.drawImage(
          sourceDrawable,
          0,
          i * sliceSrcH,
          srcW,
          Math.min(srcH - i * sliceSrcH, sliceSrcH + 1.5),
          drawX,
          drawY,
          drawW,
          sliceDstH + 1.5
        );
      }

      ctx.filter = 'none';

      // 1. Living studio key-light breathing sheen across upper fur/armor (very subtle, preserves image clarity)
      if (!reduced) {
        const keyLightX = W * (0.48 + pose.gazeX * 0.08 + Math.sin(timeSec * 0.7) * 0.04);
        const keyLightY = H * (0.28 + pose.breathCycle * 0.02);
        const lightGrad = ctx.createRadialGradient(keyLightX, keyLightY, W * 0.04, keyLightX, keyLightY, W * 0.44);
        const sheenAlpha = 0.035 + pose.actionGlow * 0.07;
        lightGrad.addColorStop(0, `rgba(255, 255, 255, ${sheenAlpha.toFixed(3)})`);
        lightGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }

      // 2. Organic eye catchlights & feathered natural blinking
      for (const eye of rig.eyes) {
        const pt = transformLandmarkPoint(eye.x, eye.y, rig, pose);
        const cx = pt.x * W;
        const cy = pt.y * H;
        const rx = eye.rx * W;
        const ry = eye.ry * H;

        // Subtle live catchlight glint shifting with cursor gaze when eye is open
        if (!reduced && pose.blinkFactor < 0.45) {
          const glintAlpha = (1 - pose.blinkFactor * 2) * 0.42;
          const gx = cx - rx * 0.22 + pose.gazeX * rx * 0.28;
          const gy = cy - ry * 0.26 + pose.gazeY * ry * 0.22;
          ctx.fillStyle = eye.catchlightColor;
          ctx.globalAlpha = glintAlpha;
          ctx.beginPath();
          ctx.arc(gx, gy, Math.max(1.6, rx * 0.2), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Smooth feathered upper-to-lower eyelid blink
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
          ctx.globalAlpha = Math.min(0.95, pose.blinkFactor * 1.05);
          ctx.fillStyle = lidGrad;
          ctx.beginPath();
          ctx.ellipse(cx, cy - ry * (1 - pose.blinkFactor) * 0.45, rx * 1.15, Math.max(1.5, lidH), 0, 0, Math.PI * 2);
          ctx.fill();

          // Soft dark lash crease when nearly closed
          if (pose.blinkFactor > 0.55) {
            ctx.strokeStyle = 'rgba(10, 12, 16, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(cx, cy + ry * 0.08, rx * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 3. Dingogotchi cyber-optic monocle living aperture pulse
      if (rig.optic && !reduced) {
        const pt = transformLandmarkPoint(rig.optic.x, rig.optic.y, rig, pose);
        const ox = pt.x * W;
        const oy = pt.y * H;
        const or = rig.optic.r * W;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const opticGrad = ctx.createRadialGradient(ox, oy, or * 0.1, ox, oy, or * 1.25);
        const pulseAlpha = 0.16 + pose.opticPulse * 0.18 + pose.actionGlow * 0.2;
        opticGrad.addColorStop(0, `rgba(254, 243, 199, ${(pulseAlpha * 0.9).toFixed(3)})`);
        opticGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(pulseAlpha * 0.65).toFixed(3)})`);
        opticGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = opticGrad;
        ctx.beginPath();
        ctx.arc(ox, oy, or * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Visor / Holo-shield / Tactical glasses gentle light sweep
      if (rig.visor && !reduced) {
        const pt = transformLandmarkPoint(rig.visor.x, rig.visor.y, rig, pose);
        const vx = pt.x * W;
        const vy = pt.y * H;
        const vw = rig.visor.w * W;
        const vh = rig.visor.h * H;
        const sweepU = (timeSec * 0.34) % 1;
        const sweepX = vx - vw * 0.5 + sweepU * vw;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.beginPath();
        ctx.ellipse(vx, vy, vw * 0.52, vh * 0.55, 0, 0, Math.PI * 2);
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

      // 5. Subtle outer-air studio dust motes (strictly kept in outer margins so character stays 100% clear)
      if (!reduced) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const mote of AMBIENT_MOTES) {
          const my = ((mote.y - timeSec * mote.speedY) % 0.8 + 0.8) % 0.8 + 0.06;
          const mx = mote.x + Math.sin(timeSec * 0.9 + mote.driftPhase) * 0.018;
          const twinkle = 0.55 + 0.45 * Math.sin(timeSec * 1.7 + mote.driftPhase);
          ctx.fillStyle = rig.auraColor;
          ctx.globalAlpha = mote.alpha * twinkle;
          ctx.beginPath();
          ctx.arc(mx * W, my * H, mote.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Warm subtle reaction halo ring when petted / fed / evolved (stays softly around edges)
      if (pose.actionGlow > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const auraGrad = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.28, W * 0.5, H * 0.46, W * 0.52);
        auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        auraGrad.addColorStop(0.85, `${rig.auraColor}${Math.round(pose.actionGlow * 48)
          .toString(16)
          .padStart(2, '0')}`);
        auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      ctx.restore();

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
      {/* Instant static portrait while high-res image loads into the living canvas */}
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
