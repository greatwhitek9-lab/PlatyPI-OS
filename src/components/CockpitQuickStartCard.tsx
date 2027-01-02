import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Coins,
  Cpu,
  HardDrive,
  MonitorSmartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type CockpitQuickStartState,
  type QuickStartStepId,
  getQuickStartProgress,
  loadQuickStartState,
  markQuickStartStepDone,
  saveQuickStartState,
  toggleQuickStartStep,
} from '../utils/cockpitQuickStartLogic';
import {
  DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE,
  HEAVY_CLOUD_AI_COIN_COST,
  STANDARD_CLOUD_AI_COIN_COST,
  type PublicAiWalletSnapshot,
} from '../utils/aiCoinWalletLogic';
import type { TouchDisplaySize } from '../utils/touchControlLogic';

export interface CockpitQuickStartCardProps {
  canPersist: boolean;
  touchSizePref: TouchDisplaySize;
  onSelectTouchSize?: (size: TouchDisplaySize) => void;
  aiWallet: PublicAiWalletSnapshot | null;
  onOpenPi5Studio: () => void;
  onOpenDrivers: () => void;
  onOpenTokenStore: () => void;
  onOpenUserGuide: () => void;
}

export const CockpitQuickStartCard: React.FC<CockpitQuickStartCardProps> = ({
  canPersist,
  touchSizePref,
  onSelectTouchSize,
  aiWallet,
  onOpenPi5Studio,
  onOpenDrivers,
  onOpenTokenStore,
  onOpenUserGuide,
}) => {
  const [state, setState] = useState<CockpitQuickStartState>(() =>
    canPersist ? loadQuickStartState() : { dismissed: false, completedStepIds: [] }
  );

  const commitState = (next: CockpitQuickStartState) => {
    setState(next);
    if (canPersist) {
      saveQuickStartState(next);
    }
  };

  const handleCompleteAndRun = (stepId: QuickStartStepId, action: () => void) => {
    commitState(markQuickStartStepDone(state, stepId));
    action();
  };

  const progress = getQuickStartProgress(state);
  const freeLimit =
    aiWallet?.monthlyFreeBigBrainAllowed ??
    aiWallet?.monthlyFreeLimit ??
    DEFAULT_MONTHLY_FREE_BIG_BRAIN_USAGE;
  const freeRemaining = aiWallet?.freeCoinsRemaining ?? freeLimit;

  if (state.dismissed) {
    return (
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          data-testid="quick-start-reopen-btn"
          onClick={() => commitState({ ...state, dismissed: false })}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D131C]/90 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#5EEAD4]/40 hover:text-white"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
          <span>Show Quick Start ({progress.completed}/{progress.total})</span>
        </button>
      </div>
    );
  }

  const steps: Array<{
    id: QuickStartStepId;
    title: string;
    detail: string;
    actionLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    accentText: string;
    accentBorder: string;
    onRun: () => void;
  }> = [
    {
      id: 'pi5-touch',
      title: '1. Pi 5 & Touch Display 2',
      detail: 'Flash standalone Pi 5 OS (.img.gz) and auto-scale 5" HiDPI or 7" DSI screens.',
      actionLabel: 'Open Pi 5 OS Studio',
      icon: HardDrive,
      accentText: 'text-[#FDBA74]',
      accentBorder: 'hover:border-[#E65C2E]/60',
      onRun: onOpenPi5Studio,
    },
    {
      id: 'drivers-check',
      title: '2. Radios & Host Drivers',
      detail: 'Verify MT7921AU Wi-Fi 6E, Heltec T114 v2, Ubertooth, Biscuit, or SDR setup.',
      actionLabel: 'Check Drivers',
      icon: Cpu,
      accentText: 'text-[#5EEAD4]',
      accentBorder: 'hover:border-[#14B8A6]/60',
      onRun: onOpenDrivers,
    },
    {
      id: 'token-store',
      title: '3. Tokens & Free AI Quota',
      detail: `${freeRemaining.toLocaleString()} / ${freeLimit.toLocaleString()} free monthly Big Brain tokens ($0 cash value). Local AI is 0 UPC; cloud is ${STANDARD_CLOUD_AI_COIN_COST}–${HEAVY_CLOUD_AI_COIN_COST} UPC.`,
      actionLabel: 'Open Token Store',
      icon: Coins,
      accentText: 'text-amber-300',
      accentBorder: 'hover:border-amber-400/60',
      onRun: onOpenTokenStore,
    },
    {
      id: 'guide-wiki',
      title: '4. User Manual & Wiki',
      detail: 'Read the PDF User Manual, authorized-use rules, and GitHub Wiki field guides.',
      actionLabel: 'Open User Guide',
      icon: BookOpen,
      accentText: 'text-sky-300',
      accentBorder: 'hover:border-sky-400/60',
      onRun: onOpenUserGuide,
    },
  ];

  return (
    <section
      data-testid="cockpit-quick-start-card"
      aria-label="First-run quick start checklist"
      className="mb-4 rounded-xl border border-white/10 bg-[#0D131C]/95 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#5EEAD4]">
            <span>Quick Start</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-300" data-testid="quick-start-progress-label">
              {progress.completed} of {progress.total} complete
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
            Get Ready on Raspberry Pi 5 &amp; Touch Display 2
          </h2>
          <p className="max-w-2xl text-xs sm:text-[13px] leading-relaxed text-slate-400">
            Start with authorized, receive-only defaults. Pick your DSI display preset, check USB
            drivers, review your monthly free AI allowance, and grab the manual before heading into
            the field.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onSelectTouchSize && (
            <div
              role="group"
              aria-label="Pi Touch Display 2 preset"
              className="inline-flex items-center rounded-lg border border-white/10 bg-[#070B10] p-0.5"
            >
              <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-medium text-slate-400">
                <MonitorSmartphone className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
                DSI:
              </span>
              {([
                { id: 'auto', label: 'Auto' },
                { id: '5in', label: '5"' },
                { id: '7in', label: '7"' },
              ] as const).map((preset) => {
                const active = touchSizePref === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`quick-start-dsi-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => onSelectTouchSize(preset.id)}
                    className={`min-h-[34px] min-w-[40px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#14B8A6]/20 text-[#5EEAD4]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            data-testid="quick-start-dismiss-btn"
            onClick={() => commitState({ ...state, dismissed: true })}
            aria-label="Dismiss Quick Start checklist"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-[#070B10] px-2.5 text-xs font-medium text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4 sm:mr-1" aria-hidden="true" />
            <span className="hidden sm:inline">Hide</span>
          </button>
        </div>
      </div>

      {/* Slim progress rail */}
      <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#E65C2E] to-[#14B8A6] transition-all duration-300"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {/* 4 touch-friendly step tiles */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step) => {
          const done = state.completedStepIds.includes(step.id);
          const Icon = step.icon;
          return (
            <div
              key={step.id}
              data-testid={`quick-start-step-${step.id}`}
              className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                done
                  ? 'border-emerald-500/35 bg-emerald-950/15'
                  : `border-white/10 bg-[#090D13] ${step.accentBorder}`
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${done ? 'text-emerald-400' : step.accentText}`}
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-bold leading-snug text-white">{step.title}</h3>
                  </div>
                  <button
                    type="button"
                    data-testid={`quick-start-check-${step.id}`}
                    aria-label={done ? `Mark ${step.title} incomplete` : `Mark ${step.title} complete`}
                    aria-pressed={done}
                    onClick={() => commitState(toggleQuickStartStep(state, step.id))}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border transition-colors ${
                      done
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                        : 'border-white/20 bg-transparent text-transparent hover:border-white/40'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{step.detail}</p>
              </div>

              <button
                type="button"
                data-testid={`quick-start-action-${step.id}`}
                onClick={() => handleCompleteAndRun(step.id, step.onRun)}
                className="mt-3 inline-flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/[0.08]"
              >
                <span>{step.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
