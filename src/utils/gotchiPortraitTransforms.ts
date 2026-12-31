import type { CompanionId } from '../data/seedData';
import {
  GOTCHI_SKIN_TONES,
  type GotchiAppearance,
} from './cyberpunkThemes';
import {
  getGotchiHeadAnchor,
  type GotchiHeadAnchor,
  type GotchiModelTier,
  type OcclusionFeatureBox,
} from './gotchiHeadAnchors';

export interface EquippedGearTiers {
  head: 1 | 2 | 3;
  rig: 1 | 2 | 3;
  module: 1 | 2 | 3;
}

export interface GotchiPortraitComposeParams {
  companionId: CompanionId;
  stage: number;
  modelTier: GotchiModelTier;
  appearance: GotchiAppearance;
  equippedTiers: EquippedGearTiers;
  imageFilter: string;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const u = Math.max(0, Math.min(1, t));
  const r = Math.round(a.r + (b.r - a.r) * u);
  const g = Math.round(a.g + (b.g - a.g) * u);
  const bl = Math.round(a.b + (b.b - a.b) * u);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Sample average dark/mid tone from a region of the original portrait for natural root blending */
function sampleLocalTone(
  srcCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): { css: string; darkCss: string; luma: number } {
  try {
    const sx = Math.max(0, Math.min(size - 9, Math.round(x - 4)));
    const sy = Math.max(0, Math.min(size - 9, Math.round(y - 4)));
    const data = srcCtx.getImageData(sx, sy, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    const count = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    r = Math.round(r / count);
    g = Math.round(g / count);
    b = Math.round(b / count);
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const dr = Math.round(r * 0.42);
    const dg = Math.round(g * 0.42);
    const db = Math.round(b * 0.42);
    return {
      css: `rgb(${r}, ${g}, ${b})`,
      darkCss: `rgb(${dr}, ${dg}, ${db})`,
      luma,
    };
  } catch {
    return {
      css: 'rgb(52, 58, 68)',
      darkCss: 'rgb(20, 24, 30)',
      luma: 0.25,
    };
  }
}

/**
 * Re-stamp a feathered region from the unmodified portrait onto `dstCtx` so the Gotchi's
 * real 3D ears, headphone cups, or snout/bill sit physically in front of rear hair & headgear layers.
 */
function restampForegroundPatches(
  dstCtx: CanvasRenderingContext2D,
  cleanCanvas: HTMLCanvasElement,
  patches: OcclusionFeatureBox[] | undefined,
  unitToPx: number,
  size: number
): void {
  if (!patches || patches.length === 0) return;

  const temp = document.createElement('canvas');
  temp.width = size;
  temp.height = size;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  for (const patch of patches) {
    const cx = patch.x * unitToPx;
    const cy = patch.y * unitToPx;
    const rx = patch.rx * unitToPx;
    const ry = patch.ry * unitToPx;

    tctx.clearRect(0, 0, size, size);
    tctx.save();
    tctx.globalCompositeOperation = 'source-over';
    tctx.drawImage(cleanCanvas, 0, 0, size, size);

    // Feathered elliptical alpha cutout using destination-in
    tctx.globalCompositeOperation = 'destination-in';
    tctx.translate(cx, cy);
    tctx.scale(rx, ry);
    const maskGrad = tctx.createRadialGradient(0, 0, 0.35, 0, 0, 1);
    maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.72, 'rgba(255,255,255,0.92)');
    maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = maskGrad;
    tctx.beginPath();
    tctx.arc(0, 0, 1, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    dstCtx.drawImage(temp, 0, 0);
  }
}

function drawMultiplyShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
  rotRad = 0
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.translate(x, y);
  if (rotRad !== 0) ctx.rotate(rotRad);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  g.addColorStop(0, `rgba(4, 6, 10, ${alpha.toFixed(3)})`);
  g.addColorStop(0.6, `rgba(8, 12, 18, ${(alpha * 0.55).toFixed(3)})`);
  g.addColorStop(1, 'rgba(12, 16, 22, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function withCrownSpace(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  opts: { kind: 'hair' | 'hat'; flipByFacing?: boolean; extraOffsetY?: number; extraScale?: number },
  draw: () => void
): void {
  const offsetX = opts.kind === 'hat' ? anchor.hatOffsetX : 0;
  const offsetY =
    (opts.kind === 'hat' ? anchor.hatOffsetY : anchor.hairOffsetY) + (opts.extraOffsetY ?? 0);
  const baseScale = opts.kind === 'hat' ? anchor.hatScale : anchor.headScale;
  const scale = baseScale * (opts.extraScale ?? 1) * unitToPx;
  const sx = opts.flipByFacing && anchor.facingDir === -1 ? -scale : scale;
  ctx.save();
  ctx.translate((anchor.crownX + offsetX) * unitToPx, (anchor.crownY + offsetY) * unitToPx);
  ctx.rotate((anchor.headTiltDeg * Math.PI) / 180);
  ctx.scale(sx, scale);
  draw();
  ctx.restore();
}

function renderCircuitEtch(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  warmAccent: string
): void {
  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hair', extraOffsetY: 16 * anchor.headScale, extraScale: 0.94 },
    () => {
      const drawTraces = (offsetY: number) => {
        ctx.beginPath();
        ctx.moveTo(-30, 8 + offsetY);
        ctx.quadraticCurveTo(-18, -3 + offsetY, -9, -4 + offsetY);
        ctx.lineTo(0, -10 + offsetY);
        ctx.lineTo(9, -4 + offsetY);
        ctx.quadraticCurveTo(18, -3 + offsetY, 30, 8 + offsetY);

        ctx.moveTo(-24, 15 + offsetY);
        ctx.quadraticCurveTo(-15, 9 + offsetY, -5, 9 + offsetY);
        ctx.lineTo(0, 4 + offsetY);
        ctx.lineTo(5, 9 + offsetY);
        ctx.quadraticCurveTo(15, 9 + offsetY, 24, 15 + offsetY);

        ctx.moveTo(-16, -2 + offsetY);
        ctx.lineTo(-16, -11 + offsetY);
        ctx.moveTo(16, -2 + offsetY);
        ctx.lineTo(16, -11 + offsetY);
      };

      // Recessed dark engraved channel carved into skull/scales/casque
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = 'rgba(4, 8, 14, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawTraces(0.9);
      ctx.stroke();
      ctx.restore();

      // Soft warm/cyan subdermal phosphor glow
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = rgba(accent, 0.42);
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawTraces(0);
      ctx.stroke();

      // Crisp inner micro-conductor line
      ctx.strokeStyle = rgba('#F8FAFC', 0.78);
      ctx.lineWidth = 1.05;
      drawTraces(0);
      ctx.stroke();

      // Embedded micro-vias
      const vias: Array<[number, number, string, number]> = [
        [0, -10, '#F8FAFC', 2.0],
        [0, 4, warmAccent, 1.8],
        [-30, 8, accent, 1.6],
        [30, 8, accent, 1.6],
        [-16, -11, accent, 1.5],
        [16, -11, accent, 1.5],
      ];
      for (const [vx, vy, col, r] of vias) {
        const g = ctx.createRadialGradient(vx, vy, 0.2, vx, vy, r * 2.1);
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.45, rgba(col, 0.9));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(vx, vy, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  );
}

function renderNeonMohawk(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  rootTone: { css: string; darkCss: string },
  hatCoversCrown: boolean
): void {
  const scaleMod = anchor.topScaleClamp * 0.96;
  const extraY = (anchor.casqueTopY ? -14 : 3) * anchor.headScale;

  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hair', flipByFacing: true, extraOffsetY: extraY, extraScale: scaleMod },
    () => {
      if (hatCoversCrown) ctx.globalAlpha = 0.45;

      // Grounded cast shadow along skull ridge
      drawMultiplyShadow(ctx, 0, 3, 28, 8, 0.68);

      // Feathered fur/scale root bed so crest emerges organically out of the skull
      for (let i = -24; i <= 24; i += 2.2) {
        const h = 11 + Math.cos((i / 24) * 1.4) * 8;
        const lean = i * 0.12 + 2.5;
        const fg = ctx.createLinearGradient(i, 4, i + lean, -h);
        fg.addColorStop(0, 'rgba(10,12,16,0)');
        fg.addColorStop(0.28, rootTone.darkCss);
        fg.addColorStop(0.85, rootTone.css);
        fg.addColorStop(1, rgba(accent, 0.18));
        ctx.strokeStyle = fg;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(i, 4);
        ctx.quadraticCurveTo(i + lean * 0.35, -h * 0.45, i + lean, -h);
        ctx.stroke();
      }

      // Sculpted translucent crystal/plasma dorsal fins matching 3D subsurface material
      const fins = [
        { x: -18, tipX: -14, h: 24, w: 6.5 },
        { x: -10, tipX: -6, h: 32, w: 7.5 },
        { x: -1, tipX: 3, h: 39, w: 8.5 },
        { x: 8, tipX: 12, h: 34, w: 7.5 },
        { x: 17, tipX: 20, h: 25, w: 6.2 },
      ];
      for (const f of fins) {
        // Dark shaded core volume
        const bodyGrad = ctx.createLinearGradient(f.x - f.w, 2, f.tipX + f.w * 0.4, -f.h);
        bodyGrad.addColorStop(0, rootTone.darkCss);
        bodyGrad.addColorStop(0.32, mixHex('#182430', accent, 0.52));
        bodyGrad.addColorStop(0.75, rgba(accent, 0.92));
        bodyGrad.addColorStop(1, 'rgba(241, 249, 255, 0.92)');

        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(f.x - f.w, 2);
        ctx.quadraticCurveTo(f.x - f.w * 0.45, -f.h * 0.62, f.tipX, -f.h);
        ctx.quadraticCurveTo(f.x + f.w * 0.65, -f.h * 0.5, f.x + f.w, 2);
        ctx.closePath();
        ctx.fill();

        // Studio specular ridge (top-left key light)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const rimGrad = ctx.createLinearGradient(f.x, 0, f.tipX, -f.h);
        rimGrad.addColorStop(0, rgba(accent, 0.1));
        rimGrad.addColorStop(0.55, rgba(accent, 0.55));
        rimGrad.addColorStop(1, 'rgba(255,255,255,0.82)');
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(f.x - f.w * 0.35, -3);
        ctx.quadraticCurveTo(f.x - f.w * 0.15, -f.h * 0.6, f.tipX, -f.h + 1);
        ctx.stroke();
        ctx.restore();
      }
    }
  );
}

function renderPlasmaSpikes(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  rootTone: { css: string; darkCss: string },
  hatCoversCrown: boolean
): void {
  const scaleMod = anchor.topScaleClamp * 0.96;
  const extraY = (anchor.casqueTopY ? -10 : 4) * anchor.headScale;

  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hair', extraOffsetY: extraY, extraScale: scaleMod },
    () => {
      if (hatCoversCrown) ctx.globalAlpha = 0.42;

      if (anchor.hasQuillHalo) {
        // Echidnagotchi: directly energize and frost-tip its real quill halo instead of pasting triangles!
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let deg = -145; deg <= -35; deg += 11) {
          const rad = (deg * Math.PI) / 180;
          const r0 = 32;
          const r1 = 56 + ((Math.abs(deg) % 22) * 0.45);
          const x0 = Math.cos(rad) * r0;
          const y0 = Math.sin(rad) * r0 + 18;
          const x1 = Math.cos(rad) * r1;
          const y1 = Math.sin(rad) * r1 + 18;

          const qg = ctx.createLinearGradient(x0, y0, x1, y1);
          qg.addColorStop(0, rgba(accent, 0));
          qg.addColorStop(0.5, rgba(accent, 0.72));
          qg.addColorStop(1, 'rgba(248, 250, 252, 0.95)');
          ctx.strokeStyle = qg;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }

      drawMultiplyShadow(ctx, 0, 5, 36, 9, 0.65);

      // Multi-layered natural fur-to-plasma radial tufts (zero flat black ink strokes)
      const spikes = [
        [-28, 7, -42, -11, 5.5],
        [-20, 4, -30, -24, 6.2],
        [-10, 2, -14, -33, 7.0],
        [0, 1, 2, -37, 7.4],
        [10, 2, 16, -32, 6.8],
        [20, 4, 30, -23, 6.0],
        [28, 7, 41, -10, 5.2],
      ];
      for (const [bx, by, tx, ty, w] of spikes) {
        const sg = ctx.createLinearGradient(bx, by, tx, ty);
        sg.addColorStop(0, 'rgba(10, 13, 18, 0.15)');
        sg.addColorStop(0.24, rootTone.darkCss);
        sg.addColorStop(0.62, rgba(accent, 0.9));
        sg.addColorStop(1, 'rgba(248, 250, 252, 0.95)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(bx - w, by);
        ctx.quadraticCurveTo((bx + tx) * 0.5 - w * 0.3, (by + ty) * 0.5, tx, ty);
        ctx.quadraticCurveTo((bx + tx) * 0.5 + w * 0.3, (by + ty) * 0.5, bx + w, by);
        ctx.closePath();
        ctx.fill();

        // Fine fur strand highlights within each spike
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(bx, by - 2);
        ctx.lineTo(tx, ty + 1);
        ctx.stroke();
        ctx.restore();
      }
    }
  );
}

function renderHoloUndercut(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  rootTone: { css: string; darkCss: string }
): void {
  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hair', flipByFacing: true, extraOffsetY: 5 * anchor.headScale, extraScale: 0.96 },
    () => {
      // Shaved cyber temple panel recessed softly into skin/fur
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const sh = ctx.createRadialGradient(24, 10, 2, 24, 10, 20);
      sh.addColorStop(0, 'rgba(8, 12, 18, 0.65)');
      sh.addColorStop(1, 'rgba(8, 12, 18, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(24, 10, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Shaved circuit notches on temple
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = rgba(accent, 0.78);
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, 6);
      ctx.lineTo(29, 6);
      ctx.moveTo(18, 11);
      ctx.lineTo(32, 11);
      ctx.moveTo(21, 16);
      ctx.lineTo(30, 16);
      ctx.stroke();
      ctx.restore();

      // Forehead cast shadow under bangs
      drawMultiplyShadow(ctx, -8, 10, 28, 7, 0.66, -0.2);

      // Swept sculpted silk/cyber-hair fringe rendered with 32 feathered curved strands
      for (let s = 0; s < 32; s++) {
        const u = s / 31;
        const startX = -10 + u * 34;
        const startY = -12 + u * 8;
        const endX = -38 + u * 28;
        const endY = 14 - u * 11;
        const ctrlX = (startX + endX) * 0.5 - 4;
        const ctrlY = Math.min(startY, endY) - 8;

        const g = ctx.createLinearGradient(startX, startY, endX, endY);
        g.addColorStop(0, 'rgba(12,16,22,0)');
        g.addColorStop(0.22, rootTone.darkCss);
        g.addColorStop(0.65, mixHex('#1B2432', accent, 0.65 + u * 0.3));
        g.addColorStop(0.92, s % 4 === 0 ? 'rgba(248, 250, 252, 0.85)' : rgba(accent, 0.85));
        g.addColorStop(1, rgba(accent, 0));

        ctx.strokeStyle = g;
        ctx.lineWidth = 1.7 + Math.sin(u * Math.PI) * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.stroke();
      }
    }
  );
}

function renderDataLocs(
  ctx: CanvasRenderingContext2D,
  cleanCanvas: HTMLCanvasElement,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  size: number,
  accent: string,
  warmAccent: string
): void {
  const earX = anchor.earSpreadX;
  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hair', extraOffsetY: 8 * anchor.headScale, extraScale: 0.98 },
    () => {
      // Soft cheek & shoulder shadow cast by draping cables
      drawMultiplyShadow(ctx, -earX - 4, 28, 12, 26, 0.56);
      drawMultiplyShadow(ctx, earX + 4, 28, 12, 26, 0.56);

      const drawStrand = (
        x0: number,
        y0: number,
        cx1: number,
        cy1: number,
        x1: number,
        y1: number,
        width: number,
        tipColor: string
      ) => {
        // Matte braided sheath
        const cg = ctx.createLinearGradient(x0 - 4, y0, x1 + 4, y1);
        cg.addColorStop(0, '#0D1117');
        cg.addColorStop(0.5, '#293445');
        cg.addColorStop(1, '#0B0F15');
        ctx.strokeStyle = cg;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx1, cy1, x1, y1);
        ctx.stroke();

        // Braided fiber-optic highlight weave
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.setLineDash([3.5, 4.5]);
        ctx.strokeStyle = rgba(accent, 0.72);
        ctx.lineWidth = width * 0.34;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx1, cy1, x1, y1);
        ctx.stroke();
        ctx.restore();

        // Brushed titanium ferrule + glowing optical tip
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.roundRect(x1 - 2.6, y1 - 3, 5.2, 4.2, 1.2);
        ctx.fill();

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const tg = ctx.createRadialGradient(x1, y1 + 2.5, 0.2, x1, y1 + 2.5, 4.8);
        tg.addColorStop(0, '#FFFFFF');
        tg.addColorStop(0.45, rgba(tipColor, 0.92));
        tg.addColorStop(1, rgba(tipColor, 0));
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(x1, y1 + 2.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // Left side braided optical locs
      drawStrand(-earX + 2, 0, -earX - 18, 34, -earX - 13, 68, 5.6, accent);
      drawStrand(-earX + 5, 2, -earX - 8, 32, -earX - 3, 60, 4.4, '#F8FAFC');
      drawStrand(-earX + 8, 4, -earX - 1, 28, -earX + 3, 49, 3.4, warmAccent);

      // Right side braided optical locs
      drawStrand(earX - 2, 0, earX + 18, 34, earX + 13, 68, 5.6, accent);
      drawStrand(earX - 5, 2, earX + 8, 32, earX + 3, 60, 4.4, '#F8FAFC');
      drawStrand(earX - 8, 4, earX + 1, 28, earX - 3, 49, 3.4, warmAccent);
    }
  );

  // Re-stamp foreground ears / headphone earcups / bill so locs naturally tuck behind them
  restampForegroundPatches(ctx, cleanCanvas, anchor.foregroundPatches, unitToPx, size);
}

function renderCyberAkubra(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  warmAccent: string
): void {
  const hatClamp = Math.min(1, anchor.topScaleClamp + 0.06);
  const extraY = (anchor.casqueTopY ? -4 : 6) * anchor.hatScale;

  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hat', extraOffsetY: extraY, extraScale: hatClamp * 1.06 },
    () => {
      // Deep studio cast shadow directly onto forehead/upper face
      drawMultiplyShadow(ctx, 0, 10, 56, 13, 0.78);

      // Dark concave underside of brim
      const underGrad = ctx.createLinearGradient(0, -10, 0, 16);
      underGrad.addColorStop(0, '#090706');
      underGrad.addColorStop(1, '#241A13');
      ctx.fillStyle = underGrad;
      ctx.beginPath();
      ctx.moveTo(-69, 2);
      ctx.bezierCurveTo(-66, -8, -34, -11, 0, -11);
      ctx.bezierCurveTo(34, -11, 66, -8, 69, 2);
      ctx.bezierCurveTo(56, 14, 24, 17, 0, 17);
      ctx.bezierCurveTo(-24, 17, -56, 14, -69, 2);
      ctx.closePath();
      ctx.fill();

      // Top of curved Aussie saddle brim
      const brimGrad = ctx.createLinearGradient(-68, -6, 68, 12);
      brimGrad.addColorStop(0, '#553F30');
      brimGrad.addColorStop(0.35, '#2E2119');
      brimGrad.addColorStop(0.75, '#1A120E');
      brimGrad.addColorStop(1, '#0F0A08');
      ctx.fillStyle = brimGrad;
      ctx.beginPath();
      ctx.moveTo(-70, 0);
      ctx.bezierCurveTo(-60, 11, -28, 15, 0, 15);
      ctx.bezierCurveTo(28, 15, 60, 11, 70, 0);
      ctx.bezierCurveTo(64, -6, 46, -9, 0, -9);
      ctx.bezierCurveTo(-46, -9, -64, -6, -70, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle reflective brim welt highlight
      ctx.strokeStyle = rgba(accent, 0.52);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-67, 1);
      ctx.bezierCurveTo(-54, 11.5, -26, 14.5, 0, 14.5);
      ctx.bezierCurveTo(26, 14.5, 54, 11.5, 67, 1);
      ctx.stroke();

      // Pinched cattleman crown with studio key light on top-left
      const crownGrad = ctx.createLinearGradient(-34, -34, 34, 8);
      crownGrad.addColorStop(0, '#634A39');
      crownGrad.addColorStop(0.36, '#36271F');
      crownGrad.addColorStop(0.78, '#1B130F');
      crownGrad.addColorStop(1, '#0E0A08');
      ctx.fillStyle = crownGrad;
      ctx.beginPath();
      ctx.moveTo(-38, 3);
      ctx.bezierCurveTo(-35, -20, -29, -32, -14, -34);
      ctx.bezierCurveTo(-5, -35, -3, -31, 0, -31);
      ctx.bezierCurveTo(3, -31, 5, -35, 14, -34);
      ctx.bezierCurveTo(29, -32, 35, -20, 38, 3);
      ctx.quadraticCurveTo(0, 10, -38, 3);
      ctx.closePath();
      ctx.fill();

      // Crown top pinch shadow
      ctx.fillStyle = 'rgba(10, 7, 5, 0.58)';
      ctx.beginPath();
      ctx.moveTo(-14, -33);
      ctx.bezierCurveTo(-6, -28, 6, -28, 14, -33);
      ctx.bezierCurveTo(6, -22, -6, -22, -14, -33);
      ctx.fill();

      // Subtle oiled-felt top-left sheen
      ctx.strokeStyle = 'rgba(214, 182, 156, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-31, -9);
      ctx.bezierCurveTo(-28, -21, -23, -28, -14, -30);
      ctx.stroke();

      // Leather hatband + optic fiber stitch + brass buckle
      ctx.fillStyle = '#18100C';
      ctx.beginPath();
      ctx.moveTo(-38, -2);
      ctx.quadraticCurveTo(0, 7, 38, -2);
      ctx.lineTo(38.5, 3.5);
      ctx.quadraticCurveTo(0, 12, -38.5, 3.5);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.setLineDash([5.5, 3]);
      ctx.strokeStyle = rgba(accent, 0.9);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-37.5, 0.8);
      ctx.quadraticCurveTo(0, 9.6, 37.5, 0.8);
      ctx.stroke();
      ctx.restore();

      // Buckle
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(-26, 0, 9.2, 6, 1.2);
      ctx.fill();
      ctx.fillStyle = '#18100C';
      ctx.fillRect(-23.2, 1.5, 3.4, 3);

      // Hanging bush-cork cords from outer brim
      const cords = [
        { x: -56, tx: -58, len: 16, c: accent },
        { x: -41, tx: -42, len: 20, c: warmAccent },
        { x: 41, tx: 42, len: 19, c: accent },
        { x: 56, tx: 58, len: 15, c: warmAccent },
      ];
      for (const cord of cords) {
        ctx.strokeStyle = 'rgba(214, 207, 199, 0.78)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(cord.x, 6);
        ctx.lineTo(cord.tx, 6 + cord.len);
        ctx.stroke();

        ctx.fillStyle = '#3B2A1E';
        ctx.beginPath();
        ctx.roundRect(cord.tx - 2.3, 6 + cord.len, 4.6, 6.8, 1.2);
        ctx.fill();

        ctx.fillStyle = cord.c;
        ctx.beginPath();
        ctx.arc(cord.tx, 11.2 + cord.len, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  );
}

function renderArVisor(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string
): void {
  ctx.save();
  ctx.translate(anchor.visorX * unitToPx, anchor.visorY * unitToPx);
  ctx.rotate((anchor.visorTiltDeg * Math.PI) / 180);
  ctx.scale((anchor.visorW / 100) * unitToPx, (anchor.visorH / 26) * unitToPx);

  // Soft cast shadow on snout/cheeks below lens
  drawMultiplyShadow(ctx, 0, 5, 50, 10, 0.56);

  // Temple arms wrapping back to sides of skull
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(-49, -4);
  ctx.lineTo(-61, -2);
  ctx.lineTo(-59, 4);
  ctx.lineTo(-49, 4);
  ctx.closePath();
  ctx.moveTo(49, -4);
  ctx.lineTo(61, -2);
  ctx.lineTo(59, 4);
  ctx.lineTo(49, 4);
  ctx.closePath();
  ctx.fill();

  const lensPath = () => {
    ctx.beginPath();
    ctx.moveTo(-49, -7.5);
    ctx.lineTo(49, -7.5);
    ctx.lineTo(52, -2);
    ctx.lineTo(49, 7.5);
    ctx.quadraticCurveTo(22, 13.5, 7, 7);
    ctx.quadraticCurveTo(0, 1, -7, 7);
    ctx.quadraticCurveTo(-22, 13.5, -49, 7.5);
    ctx.lineTo(-52, -2);
    ctx.closePath();
  };

  // Smoked translucent HUD lens body (blends smoothly with eyes/Built-in shades underneath)
  const lg = ctx.createLinearGradient(-50, -8, 50, 10);
  lg.addColorStop(0, 'rgba(8, 14, 22, 0.72)');
  lg.addColorStop(0.32, rgba(accent, anchor.hasBuiltInShades ? 0.38 : 0.32));
  lg.addColorStop(0.55, 'rgba(10, 20, 32, 0.56)');
  lg.addColorStop(0.85, rgba(accent, 0.36));
  lg.addColorStop(1, 'rgba(8, 14, 22, 0.74)');
  ctx.fillStyle = lg;
  lensPath();
  ctx.fill();

  // Sleek anodized upper brow frame
  const fg = ctx.createLinearGradient(0, -11, 0, -4);
  fg.addColorStop(0, '#64748B');
  fg.addColorStop(1, '#111827');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.roundRect(-52, -10.5, 104, 3.6, 1.8);
  ctx.fill();

  // Glowing lower rim accent
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(accent, 0.85);
  ctx.lineWidth = 1.15;
  lensPath();
  ctx.stroke();

  // Crisp studio glass specular sweep
  const specGrad = ctx.createLinearGradient(-34, -8, -10, 10);
  specGrad.addColorStop(0, 'rgba(255,255,255,0)');
  specGrad.addColorStop(0.5, 'rgba(255,255,255,0.34)');
  specGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = specGrad;
  ctx.beginPath();
  ctx.moveTo(-32, -7);
  ctx.lineTo(-10, -7);
  ctx.lineTo(-19, 10);
  ctx.lineTo(-39, 9);
  ctx.closePath();
  ctx.fill();

  // Micro HUD ticks
  ctx.strokeStyle = rgba(accent, 0.75);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(35, 0);
  ctx.stroke();

  // Active status LED at temple
  const led = ctx.createRadialGradient(44, -2.5, 0.2, 44, -2.5, 4);
  led.addColorStop(0, '#FFFFFF');
  led.addColorStop(0.4, 'rgba(255, 42, 109, 0.95)');
  led.addColorStop(1, 'rgba(255, 42, 109, 0)');
  ctx.fillStyle = led;
  ctx.beginPath();
  ctx.arc(44, -2.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function renderHoloCatEars(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string
): void {
  const hatClamp = Math.min(1, anchor.topScaleClamp + 0.06);
  const extraY = (anchor.casqueTopY ? -2 : 8) * anchor.hatScale;
  const earX = anchor.earSpreadX;

  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hat', extraOffsetY: extraY, extraScale: hatClamp },
    () => {
      // Only draw connecting headband when portrait doesn't already wear studio headphones
      if (!anchor.hasHeadphones) {
        drawMultiplyShadow(ctx, 0, -4, earX + 2, 14, 0.52);

        const bg = ctx.createLinearGradient(-earX, 0, earX, 0);
        bg.addColorStop(0, '#1B2432');
        bg.addColorStop(0.5, '#475569');
        bg.addColorStop(1, '#121821');
        ctx.strokeStyle = bg;
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-earX - 1, 13);
        ctx.bezierCurveTo(-earX + 3, -17, earX - 3, -17, earX + 1, 13);
        ctx.stroke();

        ctx.strokeStyle = rgba(accent, 0.72);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-earX + 1, 11);
        ctx.bezierCurveTo(-earX + 4, -14, earX - 4, -14, earX - 1, 11);
        ctx.stroke();
      }

      const drawEarPod = (sign: -1 | 1) => {
        const yOff = anchor.hasHeadphones ? -12 : 0;
        const mg = ctx.createLinearGradient(sign * (earX - 12), -36 + yOff, sign * (earX + 12), yOff);
        mg.addColorStop(0, '#64748B');
        mg.addColorStop(0.45, '#1E293B');
        mg.addColorStop(1, '#0B1017');

        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(sign * (earX - 3), -2 + yOff);
        ctx.lineTo(sign * (earX + 11), -38 + yOff);
        ctx.quadraticCurveTo(sign * (earX - 6), -30 + yOff, sign * (earX - 25), -12 + yOff);
        ctx.closePath();
        ctx.fill();

        // Recessed luminous acoustic grille
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const eg = ctx.createRadialGradient(
          sign * (earX - 3),
          -17 + yOff,
          1,
          sign * (earX - 3),
          -17 + yOff,
          16
        );
        eg.addColorStop(0, '#FFFFFF');
        eg.addColorStop(0.42, rgba(accent, 0.85));
        eg.addColorStop(1, rgba(accent, 0));
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.moveTo(sign * (earX - 5), -6 + yOff);
        ctx.lineTo(sign * (earX + 4), -29 + yOff);
        ctx.quadraticCurveTo(sign * (earX - 6), -23 + yOff, sign * (earX - 18), -12 + yOff);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      drawEarPod(-1);
      drawEarPod(1);

      // Whip antenna on right ear capsule
      const antBaseY = (anchor.hasHeadphones ? -12 : 0) - 36;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(earX + 10, antBaseY);
      ctx.lineTo(earX + 16, antBaseY - 17);
      ctx.stroke();

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const ag = ctx.createRadialGradient(earX + 16, antBaseY - 17, 0.2, earX + 16, antBaseY - 17, 4.5);
      ag.addColorStop(0, '#FFFFFF');
      ag.addColorStop(0.45, 'rgba(255, 42, 109, 0.95)');
      ag.addColorStop(1, 'rgba(255, 42, 109, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(earX + 16, antBaseY - 17, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  );
}

function renderOniHorns(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  accent: string,
  warmAccent: string
): void {
  const scaleMod = anchor.topScaleClamp * 0.96;
  const extraY = (anchor.casqueTopY ? 2 : 9) * anchor.hatScale;

  withCrownSpace(
    ctx,
    anchor,
    unitToPx,
    { kind: 'hat', extraOffsetY: extraY, extraScale: scaleMod },
    () => {
      for (const sign of [-1, 1] as const) {
        drawMultiplyShadow(ctx, sign * 18, 4, 14, 6, 0.72);

        // Curved obsidian horn body
        const hg = ctx.createLinearGradient(sign * 8, 2, sign * 38, -46);
        hg.addColorStop(0, '#090C11');
        hg.addColorStop(0.35, '#273242');
        hg.addColorStop(0.75, '#0D1118');
        hg.addColorStop(1, '#475569');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.moveTo(sign * 16, 4);
        ctx.bezierCurveTo(sign * 28, -12, sign * 39, -26, sign * 34, -47);
        ctx.bezierCurveTo(sign * 29, -31, sign * 17, -20, sign * 6, 2);
        ctx.closePath();
        ctx.fill();

        // Embedded machined brow socket collar
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(sign * 18, 4.5);
        ctx.quadraticCurveTo(sign * 12, -1, sign * 5, 2.5);
        ctx.lineTo(sign * 6, 5.5);
        ctx.quadraticCurveTo(sign * 12, 2, sign * 19, 7.5);
        ctx.closePath();
        ctx.fill();

        // Molten glowing vein inside horn curvature
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const vg = ctx.createLinearGradient(sign * 12, 1, sign * 31, -39);
        vg.addColorStop(0, rgba(warmAccent, 0.92));
        vg.addColorStop(0.6, rgba(accent, 0.92));
        vg.addColorStop(1, 'rgba(255,255,255,0.85)');
        ctx.strokeStyle = vg;
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sign * 12, 1);
        ctx.bezierCurveTo(sign * 21, -14, sign * 29, -24, sign * 31, -39);
        ctx.stroke();
        ctx.restore();
      }
    }
  );
}

function renderNeuralCrown(
  ctx: CanvasRenderingContext2D,
  cleanCanvas: HTMLCanvasElement,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  size: number,
  accent: string
): void {
  const haloScale = Math.min(1.55, Math.max(0.68, anchor.headScale)) * 0.96 * unitToPx;
  const cx = anchor.crownX * unitToPx;
  const cy = anchor.haloY * unitToPx;
  const tilt = (anchor.headTiltDeg * Math.PI) / 180;

  // Rear dimmer arc (occluded behind crown/ears)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(haloScale, haloScale);
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(accent, 0.35);
  ctx.lineWidth = 2.2;
  ctx.setLineDash([11, 5]);
  ctx.beginPath();
  ctx.ellipse(0, 2, 54, 11.5, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Gently re-stamp uppermost crown patch in front of rear arc for real 3D wrap
  restampForegroundPatches(
    ctx,
    cleanCanvas,
    [{ x: anchor.crownX, y: anchor.browY - 12 * anchor.headScale, rx: 32 * anchor.headScale, ry: 22 * anchor.headScale }],
    unitToPx,
    size
  );

  // Foreground radiant orbital arc + diamond keystone
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(haloScale, haloScale);
  ctx.globalCompositeOperation = 'screen';

  const ag = ctx.createLinearGradient(-56, 0, 56, 0);
  ag.addColorStop(0, rgba(accent, 0.35));
  ag.addColorStop(0.5, 'rgba(248, 250, 252, 0.95)');
  ag.addColorStop(1, rgba(accent, 0.35));
  ctx.strokeStyle = ag;
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 2, 54, 11.5, 0, 0, Math.PI);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 1.15;
  ctx.setLineDash([9, 4]);
  ctx.beginPath();
  ctx.ellipse(0, -1, 40, 7.5, 0, 0, Math.PI);
  ctx.stroke();
  ctx.setLineDash([]);

  // Faceted keystone diamond
  const dg = ctx.createLinearGradient(-6, 2, 6, 17);
  dg.addColorStop(0, '#FFFFFF');
  dg.addColorStop(0.45, rgba(accent, 0.95));
  dg.addColorStop(1, rgba(accent, 0.4));
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(6.5, 11);
  ctx.lineTo(0, 17);
  ctx.lineTo(-6.5, 11);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Renders visible Modular Gear hardware upgrades directly onto the Gotchi's optic mount,
 * chest core/pack array, and utility module holster when Tier 2 or Tier 3 gear is equipped.
 */
function renderModularGearUpgrades(
  ctx: CanvasRenderingContext2D,
  anchor: GotchiHeadAnchor,
  unitToPx: number,
  tiers: EquippedGearTiers,
  accent: string,
  warmAccent: string
): void {
  const gs = anchor.gearScale * unitToPx;

  // 1. Head Optics Slot Tier 2 / Tier 3
  if (tiers.head >= 2) {
    const dir = anchor.facingDir === 0 ? 1 : anchor.facingDir;
    const ox = (anchor.opticX ?? anchor.visorX + dir * anchor.visorW * 0.32) * unitToPx;
    const oy = (anchor.opticY ?? anchor.visorY) * unitToPx;
    const r = Math.max(4, anchor.visorH * 0.44) * unitToPx;

    drawMultiplyShadow(ctx, ox, oy + r * 0.15, r * 1.35, r * 1.15, 0.45);
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(ox, oy, r * 1.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = tiers.head === 3 ? rgba('#F59E0B', 0.92) : rgba(accent, 0.88);
    ctx.lineWidth = 1.6 * unitToPx;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    if (tiers.head === 3) {
      ctx.strokeStyle = rgba(accent, 0.72);
      ctx.lineWidth = 1.1 * unitToPx;
      ctx.setLineDash([4 * unitToPx, 3 * unitToPx]);
      ctx.beginPath();
      ctx.arc(ox, oy, r * 1.35, -0.4, Math.PI * 1.15);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const lg = ctx.createRadialGradient(ox, oy, r * 0.08, ox, oy, r * 0.72);
    lg.addColorStop(0, '#FFFFFF');
    lg.addColorStop(0.5, rgba(tiers.head === 3 ? warmAccent : accent, 0.88));
    lg.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Core Rig Tier 2 / Tier 3 — illuminated chest reactor & shoulder/pack phased emitter
  if (tiers.rig >= 2) {
    const cx = anchor.chestX * unitToPx;
    const cy = anchor.chestY * unitToPx;
    const cr = 13 * gs;

    drawMultiplyShadow(ctx, cx, cy, cr * 1.15, cr * 1.15, 0.42);
    ctx.save();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'screen';
    const coreColor = tiers.rig === 3 ? warmAccent : accent;
    const cg = ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr * 1.3);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.32, rgba(coreColor, 0.92));
    cg.addColorStop(0.7, rgba(accent, 0.42));
    cg.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(coreColor, 0.88);
    ctx.lineWidth = 1.4 * unitToPx;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Shoulder / antenna pack emitter beacon
    const px = anchor.packX * unitToPx;
    const py = anchor.packY * unitToPx;
    const pg = ctx.createRadialGradient(px, py, 1, px, py, 16 * gs);
    pg.addColorStop(0, '#FFFFFF');
    pg.addColorStop(0.4, rgba(accent, tiers.rig === 3 ? 0.9 : 0.65));
    pg.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, 16 * gs, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Utility Module Tier 2 / Tier 3 — illuminated data shard co-processor on holster/belt
  if (tiers.module >= 2) {
    const mx = anchor.moduleX * unitToPx;
    const my = anchor.moduleY * unitToPx;
    const mw = 13 * gs;
    const mh = 18 * gs;

    drawMultiplyShadow(ctx, mx, my + 2 * unitToPx, mw * 0.85, mh * 0.75, 0.48);
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(mx - mw * 0.5, my - mh * 0.5, mw, mh, 2.6 * gs);
    ctx.fill();

    ctx.globalCompositeOperation = 'screen';
    const shardCol = tiers.module === 3 ? '#38BDF8' : accent;
    ctx.strokeStyle = rgba(shardCol, 0.92);
    ctx.lineWidth = 1.2 * unitToPx;
    ctx.beginPath();
    ctx.roundRect(mx - mw * 0.42, my - mh * 0.42, mw * 0.84, mh * 0.84, 2 * gs);
    ctx.stroke();

    const sg = ctx.createLinearGradient(mx - mw * 0.3, my - mh * 0.3, mx + mw * 0.3, my + mh * 0.3);
    sg.addColorStop(0, rgba(shardCol, 0.9));
    sg.addColorStop(1, rgba(warmAccent, tiers.module === 3 ? 0.85 : 0.3));
    ctx.fillStyle = sg;
    ctx.fillRect(mx - mw * 0.25, my - mh * 0.26, mw * 0.5, mh * 0.52);
    ctx.restore();
  }
}

/**
 * Composites the Gotchi portrait, Skin Tone/Finish filter, Hair & Crest style, Headwear,
 * and Modular Gear upgrades onto an offscreen square canvas BEFORE slice deformation.
 * Because every modification lives on the portrait pixels themselves, breathing, head sway,
 * and studio light sweeps deform the Gotchi and its customizations as one unified 3D figure.
 */
export function composeGotchiPortraitCanvas(
  img: HTMLImageElement,
  size: number,
  params: GotchiPortraitComposeParams
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // Step 1: Draw the base studio portrait with the user's Skin Tone & Finish filter
  ctx.fillStyle = '#0B0F14';
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.filter = params.imageFilter && params.imageFilter !== 'none' ? params.imageFilter : 'none';
  ctx.drawImage(img, 0, 0, size, size);
  ctx.restore();

  // Keep an unmodified copy for feathered foreground ear/bill/headphone occlusion re-stamping
  const cleanCopy = document.createElement('canvas');
  cleanCopy.width = size;
  cleanCopy.height = size;
  const cleanCtx = cleanCopy.getContext('2d', { willReadFrequently: true });
  if (!cleanCtx) return out;
  cleanCtx.drawImage(out, 0, 0);

  const tone =
    GOTCHI_SKIN_TONES.find((t) => t.id === params.appearance.skinTone) ?? GOTCHI_SKIN_TONES[0];
  const accent = tone.id === 'natural' ? '#14B8A6' : tone.rimHex;
  const warmAccent = tone.id === 'crimson-oni' ? '#F59E0B' : '#E65C2E';

  const anchor = getGotchiHeadAnchor(params.companionId, params.modelTier);
  const unitToPx = size / 400;
  const rootTone = sampleLocalTone(cleanCtx, anchor.crownX * unitToPx, anchor.browY * unitToPx, size);
  const hatCoversCrown =
    params.appearance.headwear === 'cyber-akubra' ||
    params.appearance.headwear === 'holo-cat-ears';

  // Step 2: Modular Gear visual upgrades on head optics, chest core rig & utility belt
  renderModularGearUpgrades(ctx, anchor, unitToPx, params.equippedTiers, accent, warmAccent);

  // Step 3: Cyber Hair & Crest Styles (anatomically rooted, occluded & fur/crystal textured)
  switch (params.appearance.hairStyle) {
    case 'circuit-etch':
      renderCircuitEtch(ctx, anchor, unitToPx, accent, warmAccent);
      break;
    case 'neon-mohawk':
      renderNeonMohawk(ctx, anchor, unitToPx, accent, rootTone, hatCoversCrown);
      if (!anchor.hasQuillHalo) {
        restampForegroundPatches(ctx, cleanCopy, anchor.foregroundPatches, unitToPx, size);
      }
      break;
    case 'plasma-spikes':
      renderPlasmaSpikes(ctx, anchor, unitToPx, accent, rootTone, hatCoversCrown);
      if (!anchor.hasQuillHalo) {
        restampForegroundPatches(ctx, cleanCopy, anchor.foregroundPatches, unitToPx, size);
      }
      break;
    case 'holo-undercut':
      renderHoloUndercut(ctx, anchor, unitToPx, accent, rootTone);
      break;
    case 'data-locs':
      renderDataLocs(ctx, cleanCopy, anchor, unitToPx, size, accent, warmAccent);
      break;
    case 'natural':
    default:
      break;
  }

  // Step 4: Headwear & Street-Samurai Gear
  switch (params.appearance.headwear) {
    case 'cyber-akubra':
      renderCyberAkubra(ctx, anchor, unitToPx, accent, warmAccent);
      break;
    case 'ar-visor':
      renderArVisor(ctx, anchor, unitToPx, accent);
      break;
    case 'holo-cat-ears':
      renderHoloCatEars(ctx, anchor, unitToPx, accent);
      break;
    case 'oni-horns':
      renderOniHorns(ctx, anchor, unitToPx, accent, warmAccent);
      break;
    case 'neural-crown':
      renderNeuralCrown(ctx, cleanCopy, anchor, unitToPx, size, accent);
      break;
    case 'none':
    default:
      break;
  }

  return out;
}
