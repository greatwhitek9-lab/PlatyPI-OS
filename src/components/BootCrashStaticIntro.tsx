import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FastForward, Terminal, Wifi } from 'lucide-react';
import {
  BOOT_CRASH_DURATION_MS,
  advanceBootCrashElapsedMs,
  getBootCrashFrameState,
} from '../utils/bootCrashSequenceEngine';
import { playSoundCue } from '../utils/soundEffectsEngine';

export interface BootCrashStaticIntroProps {
  versionName: string;
  soundEnabled?: boolean;
  onComplete: () => void;
}

const STATIC_CANVAS_W = 480;
const STATIC_CANVAS_H = 270;

/**
 * Full-viewport cold-boot sequence:
 *   1. Mock PlatyPi desktop snapshot stalls with RGB split & panic banner
 *   2. Scanline tears erupt as real analog CRT TV static snow overtakes the screen
 *   3. Brief full-screen snow surge ("NO SIGNAL" -> "RECOVERING...")
 *   4. Classic CRT vertical+horizontal phosphor pinch into darkness
 *   5. Seamless fade directly into the PlatyPi OS boot splash
 */
export const BootCrashStaticIntro: React.FC<BootCrashStaticIntroProps> = ({
  versionName,
  soundEnabled = true,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const rafIdRef = useRef<number>(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const paintStaticFrame = (
    staticOpacity: number,
    phase: string,
    humBarTopPct: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas || staticOpacity <= 0.01) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let img = imageDataRef.current;
    if (!img || img.width !== STATIC_CANVAS_W || img.height !== STATIC_CANVAS_H) {
      img = ctx.createImageData(STATIC_CANVAS_W, STATIC_CANVAS_H);
      imageDataRef.current = img;
    }

    const data = img.data;
    const tintStrong = phase === 'window-tear';
    const highContrastSnow = phase === 'tv-static-surge';
    for (let i = 0; i < data.length; i += 4) {
      const r = Math.random();
      const lum = highContrastSnow
        ? r > 0.55
          ? 200 + ((Math.random() * 55) | 0)
          : (Math.random() * 95) | 0
        : r > 0.14
          ? (Math.random() * 255) | 0
          : 255;

      if (tintStrong && Math.random() > 0.93) {
        // Subtle cyan/rose analog interference flecks during tear
        data[i] = Math.random() > 0.5 ? 255 : 42;
        data[i + 1] = Math.random() > 0.5 ? 245 : 74;
        data[i + 2] = 255;
      } else {
        data[i] = lum;
        data[i + 1] = Math.min(255, lum + 5);
        data[i + 2] = Math.min(255, lum + 12);
      }
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    // Occasional white horizontal sync-burst lines during tear / snow surge
    if (tintStrong || highContrastSnow) {
      const burstCount = tintStrong ? 4 : 3;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.42)';
      for (let b = 0; b < burstCount; b += 1) {
        const y = (Math.random() * STATIC_CANVAS_H) | 0;
        const h = 1 + ((Math.random() * 2) | 0);
        const w = ((0.25 + Math.random() * 0.75) * STATIC_CANVAS_W) | 0;
        const x = (Math.random() * (STATIC_CANVAS_W - w)) | 0;
        ctx.fillRect(x, y, w, h);
      }
    }

    // Rolling analog hum / tracking band
    const bandY = Math.round(((humBarTopPct + 10) / 120) * STATIC_CANVAS_H);
    const grad = ctx.createLinearGradient(0, bandY - 18, 0, bandY + 18);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.52)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandY - 18, STATIC_CANVAS_W, 36);
  };

  const cleanupTimerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (soundEnabled) {
      playSoundCue('os-crash-static', { enabled: true }, { skipIfSuspended: true });
    }

    let elapsedMs = 0;
    let lastNow = performance.now();
    let intervalId = 0;
    let ceilingTimerId = 0;

    const clearAllTimers = () => {
      window.cancelAnimationFrame(rafIdRef.current);
      if (intervalId) window.clearInterval(intervalId);
      if (ceilingTimerId) window.clearTimeout(ceilingTimerId);
    };
    cleanupTimerRef.current = clearAllTimers;

    const finishOnce = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      clearAllTimers();
      onCompleteRef.current();
    };

    const stepClock = (now: number, useUnclampedWallClock: boolean) => {
      if (completedRef.current) return;
      const deltaMs = now - lastNow;
      lastNow = now;
      if (useUnclampedWallClock) {
        elapsedMs = Math.min(BOOT_CRASH_DURATION_MS, elapsedMs + Math.max(0, deltaMs));
      } else {
        elapsedMs = advanceBootCrashElapsedMs(elapsedMs, deltaMs, BOOT_CRASH_DURATION_MS);
      }
      const next = Math.min(1, elapsedMs / BOOT_CRASH_DURATION_MS);
      const nextFrame = getBootCrashFrameState(next);
      setProgress(next);
      paintStaticFrame(nextFrame.staticOpacity, nextFrame.phase, nextFrame.humBarTopPct);
      if (next >= 1) {
        finishOnce();
      }
    };

    const tick = (now: number) => {
      stepClock(now, false);
      if (!completedRef.current) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
    intervalId = window.setInterval(() => {
      const now = performance.now();
      if (now - lastNow >= 45) {
        stepClock(now, true);
      }
    }, 50);
    ceilingTimerId = window.setTimeout(finishOnce, BOOT_CRASH_DURATION_MS + 400);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      clearAllTimers();
      window.removeEventListener('keydown', handleKey);
    };
  }, [soundEnabled]);

  const frame = getBootCrashFrameState(progress);

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    cleanupTimerRef.current?.();
    onCompleteRef.current();
  };

  return (
    <div
      data-testid="boot-crash-static-intro"
      data-crash-phase={frame.phase}
      role="presentation"
      onClick={handleSkip}
      className="fixed inset-0 z-[70] bg-[#06090D] overflow-hidden select-none cursor-pointer"
    >
      {/* Background fades out smoothly during reboot handoff to expose the boot splash */}
      <div
        className="absolute inset-0 bg-[#06090D]"
        style={{
          opacity: frame.phase === 'reboot-handoff' ? frame.blackoutOpacity : 1,
        }}
      >
        {/* Inner CRT surface: collapses vertically then horizontally into a dot */}
        <div
          className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#06090D]"
          style={{
            transform: `scale(${frame.crtScaleX}, ${frame.crtScaleY})`,
            transformOrigin: 'center center',
            filter:
              frame.phase === 'crt-collapse'
                ? `brightness(${1.2 + (1 - frame.crtScaleY) * 1.4})`
                : undefined,
          }}
        >
          {/* 1. Mock PlatyPi OS Desktop Snapshot (freezes, RGB-splits, jitters, then tears apart) */}
          {frame.desktopVisible && (
            <div
              className="absolute inset-0 bg-[#090C10] flex flex-col"
              style={{
                opacity: frame.desktopOpacity,
                transform: `translate(${frame.desktopJitterX}px, ${frame.desktopJitterY}px) skewX(${frame.desktopSkewXDeg}deg)`,
                boxShadow:
                  frame.rgbSplitPx > 0
                    ? `${frame.rgbSplitPx}px 0 0 rgba(255,40,90,0.22) inset, -${frame.rgbSplitPx}px 0 0 rgba(34,211,238,0.22) inset`
                    : undefined,
              }}
            >
              {/* Mock top desktop bar */}
              <div className="h-11 px-4 bg-[#0D131C] border-b border-[#222D3A] flex items-center justify-between font-mono text-xs text-slate-300">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#14B8A6]" />
                  <span className="font-bold text-white">PlatyPi OS {versionName}</span>
                  <span className="hidden sm:inline text-slate-500">Wayland Desktop Session</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>CPU 98%</span>
                  <span className="text-rose-400 font-semibold">ERR: 0x00C4</span>
                </div>
              </div>

              {/* Mock crashed desktop windows */}
              <div className="flex-1 p-4 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-4 opacity-90">
                <div className="md:col-span-7 rounded-xl border border-[#24303D] bg-[#0E141C] overflow-hidden flex flex-col">
                  <div className="h-8 px-3 bg-[#141C27] border-b border-[#24303D] flex items-center gap-2 font-mono text-[11px] text-slate-300">
                    <Terminal className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    <span>gotchi-shell — tty1</span>
                  </div>
                  <div className="p-4 font-mono text-[11px] sm:text-xs space-y-1.5 text-slate-300 leading-relaxed">
                    <div>[  0.412] platypi-compositor: attaching drm/kms plane...</div>
                    <div>[  0.804] gotchi-bus: 8 companions registered</div>
                    <div>[  1.120] wlan0: monitor pipe initialized (2.4/5/6 GHz)</div>
                    <div className="text-amber-300">[  1.388] WARN: framebuffer vblank stalled (retry 1/3)</div>
                    <div className="text-rose-400">[  1.402] CRIT: display-server trap at 0xFFFF8800C4A1</div>
                    <div className="text-rose-300">[  1.409] Dumping compositor surface state...</div>
                    <div className="text-slate-500">0x0000: DE AD BE EF  00 C4 1F 7A  88 92 FE 01  FF FF FF FF</div>
                    <div className="text-slate-500">0x0010: 7F 45 4C 46  02 01 01 00  00 00 00 00  50 4C 54 59</div>
                  </div>
                </div>

                <div className="hidden md:flex md:col-span-5 flex-col gap-4">
                  <div className="flex-1 rounded-xl border border-[#24303D] bg-[#0E141C] p-4 space-y-3">
                    <div className="text-xs font-mono text-[#5EEAD4]">RF TELEMETRY</div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                      <div className="rounded bg-[#090D12] border border-[#1E293B] p-2.5">
                        <div className="text-[10px] text-slate-500">MEM BUS</div>
                        <div className="text-rose-400 font-bold">FAULT</div>
                      </div>
                      <div className="rounded bg-[#090D12] border border-[#1E293B] p-2.5">
                        <div className="text-[10px] text-slate-500">DISPLAY</div>
                        <div className="text-amber-300 font-bold">DESYNC</div>
                      </div>
                    </div>
                    <div className="h-24 rounded bg-[#070B10] border border-[#1E293B] flex items-center justify-center font-mono text-[11px] text-rose-400/80">
                      RENDER THREAD UNRESPONSIVE
                    </div>
                  </div>
                </div>
              </div>

              {/* Chromatic RGB split ghost overlay during crash stall */}
              {frame.rgbSplitPx > 1 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none mix-blend-screen opacity-35"
                  style={{
                    transform: `translateX(${frame.rgbSplitPx}px)`,
                    background:
                      'repeating-linear-gradient(0deg, rgba(255,40,90,0.16) 0px, rgba(255,40,90,0.16) 2px, transparent 2px, transparent 6px)',
                  }}
                />
              )}

              {/* Sudden Desktop Crash / Kernel Panic Dialog */}
              {frame.showCrashDialog && (
                <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
                  <div
                    className="w-full max-w-md rounded-xl border-2 border-rose-500 bg-[#120609] p-5 shadow-2xl space-y-2.5"
                    style={{
                      transform: `translate(${-frame.desktopJitterX * 0.4}px, ${frame.desktopJitterY * 0.6}px)`,
                      textShadow:
                        frame.rgbSplitPx > 0
                          ? `${Math.min(3, frame.rgbSplitPx * 0.25)}px 0 rgba(255,40,90,0.85), -${Math.min(3, frame.rgbSplitPx * 0.25)}px 0 rgba(34,211,238,0.85)`
                          : undefined,
                    }}
                  >
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-rose-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>PLATYPI_DESKTOP_FAULT // 0x00C4</span>
                    </div>
                    <div className="font-display text-xl font-bold text-white">
                      Display Server Crashed
                    </div>
                    <p className="font-mono text-[11px] text-rose-100/95 leading-relaxed">
                      Compositor lost sync — emergency rebooting into Gotchi recovery splash...
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Real Analog TV Static Snow Canvas */}
          <canvas
            ref={canvasRef}
            width={STATIC_CANVAS_W}
            height={STATIC_CANVAS_H}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{
              opacity: frame.staticOpacity,
              transform: `scale(${frame.staticGrainScale})`,
              imageRendering: 'pixelated',
            }}
          />

          {/* Horizontal Scanline Tearing Bands */}
          {frame.tearSlices.map((slice) => (
            <div
              key={slice.id}
              aria-hidden="true"
              className="absolute inset-x-0 pointer-events-none"
              style={{
                top: `${slice.topPct}%`,
                height: `${slice.heightPct}%`,
                opacity: slice.opacity,
                transform: `translateX(${slice.offsetPx}px)`,
                background:
                  slice.hueTint === 'cyan'
                    ? 'linear-gradient(90deg, transparent, rgba(34,211,238,0.45), rgba(255,255,255,0.6), transparent)'
                    : slice.hueTint === 'rose'
                      ? 'linear-gradient(90deg, transparent, rgba(244,63,94,0.48), rgba(255,255,255,0.5), transparent)'
                      : slice.hueTint === 'white'
                        ? 'rgba(241,245,249,0.5)'
                        : 'rgba(6,9,13,0.7)',
              }}
            />
          ))}

          {/* Fine CRT Scanline Grating + Vignette */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, transparent 1px, transparent 3px), radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,0.72) 100%)',
            }}
          />

          {/* Signal Lost / Recovering OSD */}
          {frame.osdText && (
            <div
              aria-hidden="true"
              className="relative z-10 px-5 py-2 rounded border border-white/30 bg-black/75 font-mono text-sm sm:text-base font-bold tracking-[0.22em] text-white"
              style={{
                textShadow: '2px 0 rgba(255,40,90,0.7), -2px 0 rgba(34,211,238,0.7)',
              }}
            >
              {frame.osdText}
            </div>
          )}

          {/* White-cyan flash burst on tear */}
          {frame.flashOpacity > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cyan-100 pointer-events-none"
              style={{ opacity: frame.flashOpacity }}
            />
          )}
        </div>

        {/* Classic CRT horizontal phosphor collapse line */}
        {frame.crtLineOpacity > 0.01 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <div
              className="w-full h-[3px] rounded-full bg-white"
              style={{
                opacity: frame.crtLineOpacity,
                transform: `scaleX(${frame.crtScaleX})`,
                boxShadow:
                  '0 0 18px rgba(255,255,255,0.95), 0 0 42px rgba(94,234,212,0.85)',
              }}
            />
          </div>
        )}
      </div>

      {/* Subtle Skip Control (always accessible without breaking immersion) */}
      {frame.phase !== 'reboot-handoff' && (
        <button
          type="button"
          data-testid="btn-skip-crash-intro"
          onClick={(e) => {
            e.stopPropagation();
            handleSkip();
          }}
          className="fixed bottom-4 right-4 z-20 inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-black/70 hover:bg-black/90 border border-white/25 font-mono text-[11px] font-semibold text-slate-200 hover:text-white transition-colors"
        >
          <span>Skip Intro</span>
          <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
