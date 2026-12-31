/**
 * Pure choreography & timing engine for PlatyPi OS's cold-boot
 * "desktop crash -> TV static -> CRT collapse -> boot splash" sequence.
 *
 * Strictly deterministic from elapsed progress (0..1) so animations are
 * easy to unit-test, frame-rate independent, and safe to interrupt/skip.
 */

export type BootCrashPhase =
  | 'desktop-freeze'
  | 'window-tear'
  | 'tv-static-surge'
  | 'crt-collapse'
  | 'reboot-handoff';

export interface CrashTearSlice {
  id: number;
  topPct: number;
  heightPct: number;
  offsetPx: number;
  opacity: number;
  hueTint: 'cyan' | 'rose' | 'white' | 'none';
}

export interface BootCrashFrameState {
  progress: number;
  phase: BootCrashPhase;
  desktopVisible: boolean;
  desktopOpacity: number;
  desktopJitterX: number;
  desktopJitterY: number;
  desktopSkewXDeg: number;
  rgbSplitPx: number;
  showCrashDialog: boolean;
  staticOpacity: number;
  staticGrainScale: number;
  humBarTopPct: number;
  osdText: string | null;
  crtScaleX: number;
  crtScaleY: number;
  crtLineOpacity: number;
  blackoutOpacity: number;
  flashOpacity: number;
  tearSlices: CrashTearSlice[];
}

export const BOOT_CRASH_DURATION_MS = 2800;
export const MAX_CRASH_FRAME_DELTA_MS = 64;

/**
 * Advances crash intro elapsed time with a per-frame delta cap so a cold-boot
 * stall or slow software frame never skips straight past the TV static phases.
 */
export function advanceBootCrashElapsedMs(
  currentElapsedMs: number,
  frameDeltaMs: number,
  durationMs: number = BOOT_CRASH_DURATION_MS
): number {
  const safeCurrent = Number.isFinite(currentElapsedMs) ? Math.max(0, currentElapsedMs) : 0;
  const safeDelta = Number.isFinite(frameDeltaMs)
    ? Math.max(0, Math.min(MAX_CRASH_FRAME_DELTA_MS, frameDeltaMs))
    : 0;
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : BOOT_CRASH_DURATION_MS;
  return Math.min(safeDuration, safeCurrent + safeDelta);
}

export function shouldPlayBootCrashIntro(options: {
  stage: 'splash' | 'locked' | 'ready';
  reducedMotion: boolean;
  alreadyPlayed?: boolean;
}): boolean {
  if (options.stage !== 'splash') return false;
  if (options.reducedMotion) return false;
  if (options.alreadyPlayed) return false;
  return true;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function resolveBootCrashPhase(progress: number): BootCrashPhase {
  const p = clamp01(progress);
  if (p < 0.22) return 'desktop-freeze';
  if (p < 0.49) return 'window-tear';
  if (p < 0.78) return 'tv-static-surge';
  if (p < 0.92) return 'crt-collapse';
  return 'reboot-handoff';
}

/** Fast deterministic pseudo-random generator (0..1) keyed by integer seed. */
function seededRand(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function getBootCrashFrameState(rawProgress: number): BootCrashFrameState {
  const p = clamp01(rawProgress);
  const phase = resolveBootCrashPhase(p);
  const frameBucket = Math.floor(p * 60);

  let desktopOpacity = 0;
  let desktopJitterX = 0;
  let desktopJitterY = 0;
  let desktopSkewXDeg = 0;
  let rgbSplitPx = 0;
  let showCrashDialog = false;
  let staticOpacity = 0;
  let staticGrainScale = 1;
  let osdText: string | null = null;
  let crtScaleX = 1;
  let crtScaleY = 1;
  let crtLineOpacity = 0;
  let blackoutOpacity = 0;
  let flashOpacity = 0;
  const tearSlices: CrashTearSlice[] = [];

  if (phase === 'desktop-freeze') {
    const local = p / 0.22; // 0..1
    desktopOpacity = 1;
    // Brief calm desktop snapshot for the first ~28% of the freeze, then hard stall + glitch
    if (local > 0.28) {
      const intensity = (local - 0.28) / 0.72;
      showCrashDialog = local > 0.36;
      rgbSplitPx = Number((2 + intensity * 10 * (0.6 + seededRand(frameBucket * 3))).toFixed(1));
      desktopJitterX = (seededRand(frameBucket * 7 + 1) - 0.5) * 18 * intensity;
      desktopJitterY = (seededRand(frameBucket * 11 + 2) - 0.5) * 6 * intensity;
      desktopSkewXDeg = (seededRand(frameBucket * 13 + 3) - 0.5) * 2.5 * intensity;
      staticOpacity = Number((intensity * 0.14).toFixed(3));
      if (local > 0.76 && seededRand(frameBucket * 17) > 0.55) {
        flashOpacity = 0.22;
      }
    }
  } else if (phase === 'window-tear') {
    const local = (p - 0.22) / 0.27; // 0..1
    desktopOpacity = Math.max(0.08, 1 - local * 0.85);
    showCrashDialog = local < 0.68;
    rgbSplitPx = Number((9 + local * 16).toFixed(1));
    desktopJitterX = (seededRand(frameBucket * 19 + 5) - 0.5) * 44;
    desktopJitterY = (seededRand(frameBucket * 23 + 7) - 0.5) * 16;
    desktopSkewXDeg = (seededRand(frameBucket * 29 + 11) - 0.5) * 7.5;
    staticOpacity = Number((0.36 + local * 0.62).toFixed(3));
    staticGrainScale = 1 + local * 0.08;
    flashOpacity = seededRand(frameBucket * 31) > 0.72 ? 0.32 : 0;

    // Generate 8 horizontal tearing bands jumping sharply left/right
    for (let i = 0; i < 8; i += 1) {
      const topPct = Math.round(seededRand(frameBucket * 37 + i * 13) * 92);
      const heightPct = 3 + Math.round(seededRand(frameBucket * 41 + i * 17) * 9);
      const offsetPx = Math.round((seededRand(frameBucket * 43 + i * 19) - 0.5) * 140 * (0.5 + local));
      const tintPick = seededRand(frameBucket * 47 + i * 23);
      tearSlices.push({
        id: i,
        topPct,
        heightPct,
        offsetPx,
        opacity: Number((0.42 + seededRand(frameBucket * 53 + i) * 0.45).toFixed(2)),
        hueTint: tintPick < 0.3 ? 'cyan' : tintPick < 0.55 ? 'rose' : tintPick < 0.75 ? 'white' : 'none',
      });
    }
    if (local > 0.6) {
      osdText = 'SIGNAL LOST';
    }
  } else if (phase === 'tv-static-surge') {
    const local = (p - 0.49) / 0.29; // 0..1
    desktopOpacity = 0;
    staticOpacity = Number((0.96 - Math.sin(local * Math.PI * 5) * 0.06).toFixed(3));
    staticGrainScale = 1.04 + (seededRand(frameBucket * 59) - 0.5) * 0.06;
    osdText = local < 0.52 ? 'NO SIGNAL' : 'RECOVERING...';
    if (seededRand(frameBucket * 61) > 0.82) {
      flashOpacity = 0.16;
    }
    // Occasional horizontal sync tearing strips across static
    for (let i = 0; i < 4; i += 1) {
      tearSlices.push({
        id: i,
        topPct: Math.round(seededRand(frameBucket * 67 + i * 11) * 94),
        heightPct: 2 + Math.round(seededRand(frameBucket * 71 + i * 7) * 5),
        offsetPx: Math.round((seededRand(frameBucket * 73 + i * 3) - 0.5) * 90),
        opacity: 0.38,
        hueTint: i % 2 === 0 ? 'white' : 'cyan',
      });
    }
  } else if (phase === 'crt-collapse') {
    const local = (p - 0.78) / 0.14; // 0..1
    desktopOpacity = 0;
    staticOpacity = Number(Math.max(0.15, 0.96 * (1 - local * 0.65)).toFixed(3));
    if (local < 0.55) {
      // Phase A: squash vertically into a bright horizontal phosphor line
      const t = local / 0.55;
      const eased = t * t;
      crtScaleY = Number(Math.max(0.014, 1 - eased * 0.986).toFixed(4));
      crtScaleX = Number((1 + eased * 0.06).toFixed(4));
      crtLineOpacity = Number((0.25 + eased * 0.75).toFixed(3));
      blackoutOpacity = Number((eased * 0.82).toFixed(3));
    } else {
      // Phase B: collapse horizontally into a tiny fading dot
      const t = (local - 0.55) / 0.45;
      const eased = t * t;
      crtScaleY = 0.014;
      crtScaleX = Number(Math.max(0.015, 1.06 * (1 - eased * 0.985)).toFixed(4));
      crtLineOpacity = Number(Math.max(0, 1 - eased * 0.92).toFixed(3));
      blackoutOpacity = Number((0.82 + eased * 0.18).toFixed(3));
    }
  } else {
    // reboot-handoff: brief clean black fading straight into the boot splash
    const local = (p - 0.92) / 0.08; // 0..1
    desktopOpacity = 0;
    staticOpacity = 0;
    crtLineOpacity = 0;
    crtScaleY = 0.014;
    crtScaleX = 0.015;
    blackoutOpacity = Number(Math.max(0, 1 - local).toFixed(3));
  }

  return {
    progress: p,
    phase,
    desktopVisible: desktopOpacity > 0.01,
    desktopOpacity: Number(desktopOpacity.toFixed(3)),
    desktopJitterX: Number(desktopJitterX.toFixed(1)),
    desktopJitterY: Number(desktopJitterY.toFixed(1)),
    desktopSkewXDeg: Number(desktopSkewXDeg.toFixed(2)),
    rgbSplitPx,
    showCrashDialog,
    staticOpacity,
    staticGrainScale: Number(staticGrainScale.toFixed(3)),
    humBarTopPct: Number(((p * 340) % 120 - 10).toFixed(1)),
    osdText,
    crtScaleX,
    crtScaleY,
    crtLineOpacity,
    blackoutOpacity,
    flashOpacity,
    tearSlices,
  };
}
