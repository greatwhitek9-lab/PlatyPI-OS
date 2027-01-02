import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Database,
  Delete,
  Eye,
  EyeOff,
  HelpCircle,
  Keyboard,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  type DesktopSecurityConfig,
  verifyDesktopPassphrase,
} from '../utils/desktopBootSecurity';
import { playSoundCue, unlockSoundEffectsAudio } from '../utils/soundEffectsEngine';
import { shouldPlayBootCrashIntro } from '../utils/bootCrashSequenceEngine';
import { BootCrashStaticIntro } from './BootCrashStaticIntro';
import gotchiBootsplashImg from '../assets/images/gotchi_cyberpunk_bootsplash_1798324808144.jpg';
import gotchiLockEmblemImg from '../assets/images/gotchi_lockscreen_emblem_1798324808513.jpg';

export type BootGateStage = 'splash' | 'locked' | 'ready';

export interface CyberBootSplashLockProps {
  stage: Exclude<BootGateStage, 'ready'>;
  config: DesktopSecurityConfig;
  versionName: string;
  reducedMotion?: boolean;
  enableCrashIntro?: boolean;
  persistentMemoryActive: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onFinishSplash: () => void;
  onUnlockSuccess: () => void;
  onReplayBootSplash: () => void;
  onTogglePersistentMemory: (nextPersistent: boolean) => void;
  onResetAndWipeMemory: () => void;
}

const BOOT_SEQUENCE_STEPS = [
  'Initializing PlatyPi OS kernel & companion bus',
  'Mounting Wayland touch compositor & radio interfaces',
  'Loading Gotchi cyber intelligence core & vault integrity',
  'Applying desktop lock policy & memory workspace mode',
];

const CYBER_RAIN_COLUMNS = [
  { left: '6%', delay: '0s', duration: '2.7s', height: '140px' },
  { left: '16%', delay: '0.8s', duration: '3.4s', height: '180px' },
  { left: '28%', delay: '0.3s', duration: '2.9s', height: '120px' },
  { left: '41%', delay: '1.2s', duration: '3.6s', height: '190px' },
  { left: '54%', delay: '0.5s', duration: '2.5s', height: '130px' },
  { left: '67%', delay: '1.5s', duration: '3.2s', height: '175px' },
  { left: '79%', delay: '0.2s', duration: '2.8s', height: '150px' },
  { left: '91%', delay: '1.1s', duration: '3.5s', height: '165px' },
];

const ARCADE_EQ_BARS = [
  { delay: '0s', duration: '0.9s' },
  { delay: '0.18s', duration: '1.1s' },
  { delay: '0.32s', duration: '0.85s' },
  { delay: '0.12s', duration: '1.25s' },
  { delay: '0.42s', duration: '0.95s' },
  { delay: '0.25s', duration: '1.15s' },
  { delay: '0.08s', duration: '1.05s' },
  { delay: '0.36s', duration: '0.88s' },
];

const TOUCH_PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '_', '!', '@', '#', '.'];

export const CyberBootSplashLock: React.FC<CyberBootSplashLockProps> = ({
  stage,
  config,
  versionName,
  reducedMotion = false,
  enableCrashIntro = true,
  persistentMemoryActive,
  soundEnabled = true,
  onToggleSound,
  onFinishSplash,
  onUnlockSuccess,
  onReplayBootSplash,
  onTogglePersistentMemory,
  onResetAndWipeMemory,
}) => {
  const [progress, setProgress] = useState(0);
  const [splashComplete, setSplashComplete] = useState(false);
  const [autoEnterPaused, setAutoEnterPaused] = useState(false);
  const [crashIntroActive, setCrashIntroActive] = useState(() =>
    enableCrashIntro && shouldPlayBootCrashIntro({ stage, reducedMotion })
  );
  const [splashImgError, setSplashImgError] = useState(false);
  const [startupEmblemImgError, setStartupEmblemImgError] = useState(false);
  const [emblemImgError, setEmblemImgError] = useState(false);

  const [passphraseInput, setPassphraseInput] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [confirmWipeArmed, setConfirmWipeArmed] = useState(false);
  const chimePlayedRef = useRef(false);
  const onFinishSplashRef = useRef(onFinishSplash);
  onFinishSplashRef.current = onFinishSplash;

  const themeAccent = useMemo(() => {
    if (config.bootSplashTheme === 'holo-bill') {
      return {
        primary: '#E65C2E',
        secondary: '#F59E0B',
        glow: 'rgba(230, 92, 46, 0.28)',
        label: 'HOLO BILL // OUTBACK CHROME',
      };
    }
    if (config.bootSplashTheme === 'arcade-grid') {
      return {
        primary: '#E11D48',
        secondary: '#22D3EE',
        glow: 'rgba(225, 29, 72, 0.28)',
        label: 'ARCADE GRID // NIGHT CITY',
      };
    }
    return {
      primary: '#14B8A6',
      secondary: '#E65C2E',
      glow: 'rgba(20, 184, 166, 0.26)',
      label: 'CYBER RAIN // PLATYPI OS',
    };
  }, [config.bootSplashTheme]);

  useEffect(() => {
    if (stage !== 'splash') {
      chimePlayedRef.current = false;
      setCrashIntroActive(false);
      return;
    }
    setProgress(0);
    setSplashComplete(false);
    setAutoEnterPaused(false);
    setCrashIntroActive(enableCrashIntro && shouldPlayBootCrashIntro({ stage: 'splash', reducedMotion }));
  }, [stage, reducedMotion, enableCrashIntro]);

  useEffect(() => {
    if (stage !== 'splash' || crashIntroActive) {
      return;
    }
    setProgress(0);
    setSplashComplete(false);

    if (soundEnabled && !reducedMotion && !chimePlayedRef.current) {
      chimePlayedRef.current = true;
      playSoundCue('os-boot-chime', { enabled: true }, { skipIfSuspended: true });
    }

    // Two-stage startup sequence: Stage 1 PlatyPi emblem -> Stage 2 animated cyber companion bootsplash
    const totalMs = reducedMotion ? 650 : Math.min(2200, Math.max(1850, config.bootSplashDurationMs));
    const startMs = performance.now();
    let rafId = 0;
    let finished = false;
    let intervalId = 0;
    let ceilingTimerId = 0;

    const complete = () => {
      if (finished) return;
      finished = true;
      window.cancelAnimationFrame(rafId);
      if (intervalId) window.clearInterval(intervalId);
      if (ceilingTimerId) window.clearTimeout(ceilingTimerId);
      setProgress(1);
      setSplashComplete(true);
    };

    const tick = (now: number) => {
      if (finished) return;
      const elapsed = now - startMs;
      const pct = Math.min(1, elapsed / totalMs);
      setProgress(pct);
      if (pct < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        complete();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    intervalId = window.setInterval(() => {
      if (finished) return;
      const pct = Math.min(1, (performance.now() - startMs) / totalMs);
      setProgress(pct);
      if (pct >= 1) {
        complete();
      }
    }, 60);
    ceilingTimerId = window.setTimeout(complete, totalMs + 250);

    return () => {
      finished = true;
      window.cancelAnimationFrame(rafId);
      if (intervalId) window.clearInterval(intervalId);
      if (ceilingTimerId) window.clearTimeout(ceilingTimerId);
    };
  }, [stage, crashIntroActive, config.bootSplashDurationMs, reducedMotion, soundEnabled]);

  useEffect(() => {
    if (stage !== 'splash' || !splashComplete || autoEnterPaused) return;
    const timer = window.setTimeout(() => {
      onFinishSplashRef.current();
    }, 320);
    return () => window.clearTimeout(timer);
  }, [stage, splashComplete, autoEnterPaused]);

  const isStartupEmblemStage = stage === 'splash' && !crashIntroActive && progress < 0.34;
  const stage2Progress = Math.max(0, Math.min(1, (progress - 0.34) / 0.66));
  const activeStepIdx = Math.min(
    BOOT_SEQUENCE_STEPS.length - 1,
    Math.floor(stage2Progress * BOOT_SEQUENCE_STEPS.length)
  );

  const handleReplayChime = () => {
    unlockSoundEffectsAudio();
    playSoundCue('os-boot-chime', { enabled: true });
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    setUnlockError(null);
    setIsVerifying(true);
    try {
      const ok = await verifyDesktopPassphrase(passphraseInput, config);
      if (ok) {
        setPassphraseInput('');
        setConfirmWipeArmed(false);
        if (soundEnabled && !reducedMotion) {
          unlockSoundEffectsAudio();
          playSoundCue('os-unlock-chime', { enabled: true });
        }
        onUnlockSuccess();
      } else {
        setUnlockError('Passphrase did not match. Try again or inspect hint.');
        setShakeTrigger(true);
        window.setTimeout(() => setShakeTrigger(false), 450);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      data-testid={stage === 'splash' ? 'platypi-bootsplash-screen' : 'platypi-lock-screen'}
      data-boot-stage={
        stage === 'splash'
          ? crashIntroActive
            ? 'crash-static'
            : isStartupEmblemStage
              ? 'emblem'
              : 'gotchi'
          : 'locked'
      }
      className="fixed inset-0 z-50 bg-[#06090D] text-[#EDF2F7] flex flex-col justify-between overflow-y-auto"
    >
      {stage === 'splash' && crashIntroActive && (
        <BootCrashStaticIntro
          versionName={versionName}
          soundEnabled={soundEnabled}
          onComplete={() => setCrashIntroActive(false)}
        />
      )}

      {/* Stage 1: Full-Screen PlatyPi Hexagonal Emblem Startup Splash (cross-fades cleanly into Stage 2) */}
      {stage === 'splash' && !crashIntroActive && (
        <div
          data-testid="platypi-startup-emblem-stage"
          aria-hidden={!isStartupEmblemStage}
          className={`fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#06090D] px-6 transition-opacity duration-500 ${
            isStartupEmblemStage ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex flex-col items-center gap-6 max-w-md text-center">
            <div className="relative w-56 h-56 sm:w-72 sm:h-72 flex items-center justify-center">
              {!startupEmblemImgError ? (
                <img
                  src="/pwa-512x512.png"
                  alt="PlatyPi OS hexagonal startup emblem"
                  onError={() => setStartupEmblemImgError(true)}
                  className="w-full h-full object-contain drop-shadow-[0_18px_40px_rgba(20,184,166,0.22)]"
                />
              ) : (
                <div className="w-48 h-48 rounded-2xl border border-[#14B8A6]/40 bg-[#0B1016] flex flex-col items-center justify-center gap-2">
                  <Cpu className="w-12 h-12 text-[#5EEAD4]" aria-hidden="true" />
                  <span className="font-display text-lg font-bold text-white">PLATYPI OS</span>
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="font-mono text-xs tracking-[0.2em] uppercase text-[#5EEAD4]">
                PlatyPi OS {versionName}
              </div>
              <div className="text-sm font-medium text-slate-300">
                Initializing standalone operating system…
              </div>
            </div>
            <button
              type="button"
              onClick={onFinishSplash}
              className="mt-2 inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#24303D] bg-[#0B1016] hover:bg-[#151E28] text-slate-200 transition-colors"
            >
              <span>Skip Boot Splash</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Full-bleed Anime Cyberpunk Platygotchi Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {!splashImgError ? (
          <img
            src={gotchiBootsplashImg}
            alt="Anime cyberpunk Platygotchi holographic skyline backdrop"
            referrerPolicy="no-referrer"
            onError={() => setSplashImgError(true)}
            className={`w-full h-full object-cover transition-opacity duration-700 ${
              stage === 'splash' ? 'opacity-45' : 'opacity-25'
            }`}
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 30% 20%, ${themeAccent.glow}, transparent 55%), linear-gradient(135deg, #06090D 0%, #0B121B 60%, #120B09 100%)`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#06090D] via-[#06090D]/75 to-[#06090D]/80" />
        {!reducedMotion && (
          <div
            aria-hidden="true"
            className="animate-cyber-scan absolute inset-x-0 top-0 h-28"
            style={{
              background: `linear-gradient(to bottom, transparent, ${themeAccent.glow}, transparent)`,
            }}
          />
        )}
        {/* Theme-specific compositor-only ambient scene layers */}
        {!reducedMotion && config.bootSplashTheme === 'cyber-rain' && (
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden opacity-75">
            {CYBER_RAIN_COLUMNS.map((col, i) => (
              <div
                key={col.left}
                className="animate-cyber-rain absolute top-0 w-px rounded-full"
                style={{
                  left: col.left,
                  height: col.height,
                  animationDelay: col.delay,
                  animationDuration: col.duration,
                  background:
                    i % 3 === 0
                      ? 'linear-gradient(to bottom, transparent, rgba(230,92,46,0.72), transparent)'
                      : 'linear-gradient(to bottom, transparent, rgba(20,184,166,0.78), transparent)',
                }}
              />
            ))}
          </div>
        )}
        {!reducedMotion && config.bootSplashTheme === 'holo-bill' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <div
              className="animate-holo-pulse w-[420px] h-[420px] rounded-full border border-[#E65C2E]/40"
            />
            <div
              className="animate-holo-pulse absolute w-[600px] h-[600px] rounded-full border border-[#F59E0B]/30"
              style={{ animationDelay: '1.1s' }}
            />
          </div>
        )}
        {!reducedMotion && config.bootSplashTheme === 'arcade-grid' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(34,211,238,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(225,29,72,0.22) 1px, transparent 1px)',
              backgroundSize: '44px 44px',
            }}
          />
        )}
      </div>

      {/* Top Desktop Boot Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: themeAccent.primary }}
            aria-hidden="true"
          />
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white">
            PlatyPi OS {versionName}
          </span>
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline font-mono text-xs text-[#9FB0C3]">
            {themeAccent.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Boot Chime Controls */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0B1016]/90 border border-[#24303D]">
            {onToggleSound && (
              <button
                type="button"
                data-testid="boot-sound-toggle-btn"
                onClick={() => {
                  unlockSoundEffectsAudio();
                  onToggleSound();
                }}
                aria-label={soundEnabled ? 'Mute boot chime sound' : 'Enable boot chime sound'}
                aria-pressed={soundEnabled}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2.5 rounded-lg text-slate-200 hover:text-white hover:bg-[#151E28] transition-colors shrink-0"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              data-testid="boot-chime-play-btn"
              onClick={handleReplayChime}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg text-xs font-semibold text-slate-200 hover:text-white hover:bg-[#151E28] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Play Chime</span>
            </button>
          </div>

          {/* Boot-Time Memory Mode Toggle (48px touchscreen-ready targets) */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0B1016]/90 border border-[#24303D]"
            role="group"
            aria-label="Session memory persistence mode"
          >
            <button
              type="button"
              data-testid="boot-memory-persistent-btn"
              onClick={() => onTogglePersistentMemory(true)}
              className={`inline-flex items-center gap-1.5 min-h-[48px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                persistentMemoryActive
                  ? 'bg-[#14B8A6] text-[#042F2E]'
                  : 'text-slate-300 hover:text-white hover:bg-[#151E28]'
              }`}
            >
              <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Persistent Save</span>
            </button>
            <button
              type="button"
              data-testid="boot-memory-ephemeral-btn"
              onClick={() => onTogglePersistentMemory(false)}
              className={`inline-flex items-center gap-1.5 min-h-[48px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                !persistentMemoryActive
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-[#151E28]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ephemeral RAM</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-center">
        {stage === 'splash' ? (
          <section className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left: Anime/Cyberpunk Hero Companion Stage */}
            <div className="lg:col-span-6 flex flex-col items-center justify-center">
              <div className="relative w-full max-w-md aspect-[4/3] rounded-2xl border border-[#24303D] bg-[#0B1016]/90 overflow-hidden shadow-2xl">
                {!splashImgError ? (
                  <img
                    src={gotchiBootsplashImg}
                    alt="Platygotchi cyber companion overlooking neon city"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${
                      reducedMotion ? '' : 'animate-gotchi-idle-platygotchi'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 bg-gradient-to-br from-[#0F172A] via-[#0B1016] to-[#1A1310]">
                    <Cpu className="w-14 h-14 text-[#5EEAD4]" />
                    <span className="font-display text-lg font-bold text-white">
                      PLATYGOTCHI OS CORE
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#06090D]/92 via-transparent to-transparent flex flex-col justify-end p-5 gap-2">
                  {config.bootSplashTheme === 'arcade-grid' && !reducedMotion && (
                    <div
                      aria-hidden="true"
                      className="flex items-end gap-1.5 h-9 mb-1"
                    >
                      {ARCADE_EQ_BARS.map((bar, idx) => (
                        <div
                          key={idx}
                          className="animate-arcade-eq flex-1 h-full rounded-t"
                          style={{
                            animationDelay: bar.delay,
                            animationDuration: bar.duration,
                            background:
                              idx % 2 === 0
                                ? 'linear-gradient(to top, #E11D48, #22D3EE)'
                                : 'linear-gradient(to top, #14B8A6, #5EEAD4)',
                          }}
                        />
                      ))}
                    </div>
                  )}
                  <div className="font-mono text-xs text-[#5EEAD4]">
                    CYBER COMPANION KERNEL // ONLINE
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {config.passwordProtectEnabled
                      ? 'Passphrase Lock Armed After Boot'
                      : 'Direct Desktop Session Ready'}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Boot Sequence & GPU Loader */}
            <div className="lg:col-span-6 space-y-6 bg-[#0B1016]/92 border border-[#24303D] rounded-2xl p-6 sm:p-8 backdrop-blur-md">
              <div className="space-y-2">
                <div className="font-mono text-xs tracking-wider uppercase text-[#5EEAD4]">
                  Booting Into PlatyPi OS
                </div>
                <h1
                  className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Platygotchi Cyber Companion Desktop
                </h1>
                <p className="text-sm text-[#9FB0C3] leading-relaxed">
                  {persistentMemoryActive
                    ? 'Persistent Save is active: companion vitals, captures, CTF progress, and desktop settings save locally.'
                    : 'Ephemeral RAM mode is active: nothing writes to persistent browser storage during this session.'}
                </p>
              </div>

              {/* Progress Bar (GPU transform scaleX) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-200">{BOOT_SEQUENCE_STEPS[activeStepIdx]}</span>
                  <span className="text-[#5EEAD4] tabular-nums">
                    {Math.round(progress * 100)}%
                  </span>
                </div>
                <div
                  className="h-2.5 w-full rounded-full bg-[#151E28] border border-[#24303D] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.round(progress * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full w-full origin-left rounded-full"
                    style={{
                      transform: `scaleX(${Math.max(0.03, progress)})`,
                      background: `linear-gradient(90deg, ${themeAccent.primary}, ${themeAccent.secondary})`,
                    }}
                  />
                </div>
              </div>

              {/* Simplified Subsystem Status */}
              <div className="rounded-xl border border-[#1E293B] bg-[#070B10]/85 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono">
                <span className={splashComplete ? 'text-emerald-300' : 'text-slate-200'}>
                  {splashComplete ? 'Cyber companion kernel ready' : BOOT_SEQUENCE_STEPS[activeStepIdx]}
                </span>
                <span className="text-slate-400 shrink-0 tabular-nums">
                  {splashComplete ? (autoEnterPaused ? 'Paused' : 'Launching...') : 'Auto-enter'}
                </span>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setAutoEnterPaused((v) => !v)}
                  className="text-xs font-mono text-[#9FB0C3] hover:text-white transition-colors"
                >
                  {autoEnterPaused ? 'Resume Auto-Enter' : 'Pause on Splash'}
                </button>
                <button
                  type="button"
                  data-testid="btn-enter-platypi-desktop"
                  onClick={onFinishSplash}
                  className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <span>
                    {config.passwordProtectEnabled
                      ? 'Unlock Session'
                      : 'Enter Now'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section
            className={`w-full max-w-md bg-[#0B1016]/95 border border-[#24303D] rounded-2xl p-6 sm:p-8 shadow-2xl backdrop-blur-md space-y-6 ${
              shakeTrigger ? 'animate-cyber-shake' : ''
            }`}
          >
            {/* Holographic Crest Header */}
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="relative w-24 h-24 flex items-center justify-center">
                {!reducedMotion && (
                  <svg
                    viewBox="0 0 100 100"
                    aria-hidden="true"
                    className="animate-cyber-reticle absolute inset-0 w-full h-full text-[#14B8A6]/60"
                  >
                    <polygon
                      points="50,3 91,26 91,74 50,97 9,74 9,26"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                    />
                  </svg>
                )}
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-[#14B8A6]/50 bg-[#06090D] flex items-center justify-center">
                  {!emblemImgError ? (
                    <img
                      src={gotchiLockEmblemImg}
                      alt="Platygotchi security lock crest"
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ShieldCheck className="w-10 h-10 text-[#5EEAD4]" />
                  )}
                </div>
              </div>

              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#5EEAD4]">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>DESKTOP LOCKED</span>
                </div>
                <h1 className="font-display text-2xl font-bold text-white mt-1">
                  Unlock PlatyPi OS
                </h1>
                <p className="text-xs text-[#9FB0C3] mt-1">
                  Enter your desktop passphrase ({persistentMemoryActive ? 'Persistent Save' : 'Ephemeral RAM'} session).
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="platypi-lock-passphrase" className="block text-xs font-medium text-slate-200">
                  Desktop Passphrase
                </label>
                <div className="relative flex items-center">
                  <input
                    id="platypi-lock-passphrase"
                    data-testid="desktop-lock-passphrase-input"
                    type={showPassphrase ? 'text' : 'password'}
                    autoFocus
                    autoComplete="current-password"
                    value={passphraseInput}
                    onChange={(e) => {
                      setPassphraseInput(e.target.value);
                      if (unlockError) setUnlockError(null);
                    }}
                    placeholder="Enter desktop passphrase..."
                    className="w-full min-h-[48px] bg-[#06090D] border border-[#24303D] focus:border-[#14B8A6] rounded-xl px-4 py-2.5 pr-24 text-sm text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  <div className="absolute right-1.5 flex items-center gap-0.5">
                    {passphraseInput.length > 0 && (
                      <button
                        type="button"
                        data-touch-exempt="true"
                        onClick={() => {
                          setPassphraseInput('');
                          if (unlockError) setUnlockError(null);
                        }}
                        aria-label="Clear passphrase input"
                        className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-[#151E28]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      data-touch-exempt="true"
                      onClick={() => setShowPassphrase((v) => !v)}
                      aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-[#151E28]"
                    >
                      {showPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Collapsible Touchscreen Helper Keypad for Pi Touch Display 2 / mobile */}
                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    data-testid="toggle-touch-keypad-btn"
                    onClick={() => setShowTouchPad((v) => !v)}
                    aria-expanded={showTouchPad}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-[#9FB0C3] hover:text-white hover:bg-[#151E28] transition-colors"
                  >
                    <Keyboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{showTouchPad ? 'Hide Touch Pad' : 'Touch Digits & Symbols'}</span>
                  </button>
                </div>

                {showTouchPad && (
                  <div
                    data-testid="lock-touch-keypad"
                    className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-[#06090D] border border-[#24303D]"
                  >
                    {TOUCH_PAD_KEYS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setPassphraseInput((prev) => prev + ch);
                          if (unlockError) setUnlockError(null);
                        }}
                        className="min-h-[48px] rounded-lg bg-[#11161D] hover:bg-[#1A2430] active:bg-[#14B8A6] active:text-[#042F2E] border border-[#24303D] font-mono text-base font-semibold text-white transition-colors"
                      >
                        {ch}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPassphraseInput((prev) => prev.slice(0, -1))}
                      aria-label="Backspace last character"
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[48px] rounded-lg bg-[#151E28] hover:bg-[#1E2A38] border border-[#24303D] text-xs font-semibold text-slate-200"
                    >
                      <Delete className="w-4 h-4" aria-hidden="true" />
                      <span>Backspace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPassphraseInput('');
                        if (unlockError) setUnlockError(null);
                      }}
                      className="col-span-2 inline-flex items-center justify-center min-h-[48px] rounded-lg bg-[#271018] hover:bg-[#3A1622] border border-rose-500/40 text-xs font-semibold text-rose-200"
                    >
                      Clear All
                    </button>
                  </div>
                )}
              </div>

              {unlockError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                >
                  {unlockError}
                </div>
              )}

              {config.passwordHint && showHint && (
                <div className="rounded-lg border border-[#24303D] bg-[#06090D] px-3 py-2 text-xs text-[#5EEAD4]">
                  Passphrase Hint: <span className="text-slate-200">{config.passwordHint}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying || passphraseInput.length === 0}
                data-testid="btn-unlock-desktop"
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Unlock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isVerifying ? 'Verifying...' : 'Unlock PlatyPi Desktop'}</span>
              </button>
            </form>

            {/* Secondary Lock Screen Actions */}
            <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                {config.bootSplashEnabled && (
                  <button
                    type="button"
                    onClick={onReplayBootSplash}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replay Boot Splash</span>
                  </button>
                )}
                {config.passwordHint && (
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 text-[#5EEAD4] hover:text-white whitespace-nowrap"
                  >
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showHint ? 'Hide Hint' : 'Hint'}</span>
                  </button>
                )}
              </div>

              {!confirmWipeArmed ? (
                <button
                  type="button"
                  data-testid="btn-arm-wipe-reset"
                  onClick={() => setConfirmWipeArmed(true)}
                  className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset &amp; Wipe</span>
                </button>
              ) : (
                <div className="w-full mt-2 p-3 rounded-lg border border-rose-500/40 bg-rose-950/35 space-y-2">
                  <p className="text-[11px] text-rose-200">
                    Forgot passphrase? Wiping clears saved local workspace memory and removes the desktop lock.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmWipeArmed(false)}
                      className="px-2.5 py-1 rounded border border-slate-600 text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      data-testid="btn-confirm-wipe-reset"
                      onClick={() => {
                        setConfirmWipeArmed(false);
                        setPassphraseInput('');
                        onResetAndWipeMemory();
                      }}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold whitespace-nowrap"
                    >
                      Confirm Wipe &amp; Unlock
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pb-5 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
        <span>PLATYPI OS // PROTECTED LOCAL COMPANION</span>
        <span>
          {persistentMemoryActive ? 'STORAGE: PERSISTENT' : 'STORAGE: EPHEMERAL RAM ONLY'}
        </span>
      </footer>
    </div>
  );
};
