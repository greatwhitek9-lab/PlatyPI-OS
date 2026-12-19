import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import {
  loadHardwareSetupStatuses,
  PLATYPI_HARDWARE_SETUP_CHANGED_EVENT,
  PLATYPI_HARDWARE_SETUP_STORAGE_KEY,
  type HardwareAutoSetupResult,
} from '../utils/hardwareAutoSetupEngine';
import {
  computeSuggestedActions,
  getOwnedItemsList,
  loadHardwareInventory,
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
  PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY,
  type SavedHardwareInventoryState,
} from '../utils/hardwareInventoryEngine';

interface CockpitNextStepsDeckProps {
  onNavigateTab?: (tabId: string, cliCommand?: string) => void;
}

const PRIORITY_TEXT_CLASS: Record<'high' | 'medium' | 'info', string> = {
  high: 'text-[#FDBA74]',
  medium: 'text-[#5EEAD4]',
  info: 'text-[#93C5FD]',
};

const PRIORITY_LABEL: Record<'high' | 'medium' | 'info', string> = {
  high: 'Priority',
  medium: 'Next Step',
  info: 'Optional',
};

export const CockpitNextStepsDeck: React.FC<CockpitNextStepsDeckProps> = ({
  onNavigateTab,
}) => {
  const [inventory, setInventory] = useState<SavedHardwareInventoryState>(() =>
    loadHardwareInventory()
  );
  const [setupStatuses, setSetupStatuses] = useState<Record<string, HardwareAutoSetupResult>>(() =>
    loadHardwareSetupStatuses()
  );

  useEffect(() => {
    const sync = () => {
      setInventory(loadHardwareInventory());
      setSetupStatuses(loadHardwareSetupStatuses());
    };
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === PLATYPI_HARDWARE_INVENTORY_STORAGE_KEY ||
        e.key === PLATYPI_HARDWARE_SETUP_STORAGE_KEY
      ) {
        sync();
      }
    };
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, sync);
    window.addEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, sync);
      window.removeEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const ownedItems = getOwnedItemsList(inventory);
  const detectedCount = ownedItems.filter((item) => Boolean(setupStatuses[item.id]?.detected)).length;
  const actions = computeSuggestedActions(inventory);
  const visibleActions = actions.slice(0, 4);

  return (
    <section
      aria-label="Live Hardware Next Steps"
      data-testid="cockpit-next-steps-deck"
      className="rounded-xl bg-[var(--cp-surface)] border border-[var(--cp-border)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Cpu className="w-4 h-4 text-[var(--cp-secondary)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#F8FAFC] leading-tight">
              Hardware Next Steps
            </h2>
            <p className="text-xs text-[var(--cp-muted)] tabular-nums">
              {ownedItems.length > 0
                ? `${ownedItems.length} gear item${ownedItems.length === 1 ? '' : 's'} checked · ${
                    detectedCount > 0
                      ? `${detectedCount} found by OS`
                      : '0 detected by OS (device not found)'
                  } · ${actions.length} live recommendation${actions.length === 1 ? '' : 's'}`
                : 'Check your Wi-Fi, BLE, SDR, or MCU gear to unlock tailored labs & CLI commands'}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="cockpit-configure-gear-btn"
          onClick={() => onNavigateTab?.('hardware')}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-[#11161D] border border-[var(--cp-border)] hover:border-[var(--cp-accent)] text-xs font-semibold text-[#E2E8F0] transition-colors whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cp-secondary)]" aria-hidden="true" />
          <span>Configure Gear</span>
        </button>
      </div>

      {visibleActions.length > 0 ? (
        <div
          className={`grid grid-cols-1 gap-3 ${
            visibleActions.length === 1
              ? 'md:grid-cols-1'
              : visibleActions.length === 2
              ? 'md:grid-cols-2'
              : visibleActions.length === 3
              ? 'md:grid-cols-3'
              : 'md:grid-cols-2 xl:grid-cols-4'
          }`}
        >
          {visibleActions.map((action) => (
            <article
              key={action.id}
              data-testid={`next-step-card-${action.id}`}
              className="rounded-lg bg-[#0D1218] border border-[var(--cp-border)] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <p className="text-[11px] font-mono text-[var(--cp-muted)] truncate">
                  <span className={PRIORITY_TEXT_CLASS[action.priority]}>
                    {PRIORITY_LABEL[action.priority]}
                  </span>
                  <span className="mx-1.5 opacity-50">·</span>
                  <span>{action.triggeredByHardwareName}</span>
                </p>
                <h3 className="text-sm font-semibold text-[#F8FAFC] leading-snug">
                  {action.title}
                </h3>
                <p className="text-xs text-[var(--cp-muted)] leading-relaxed line-clamp-3">
                  {action.description}
                </p>
                {action.recommendedCliCommand && (
                  <div className="flex items-center gap-1.5 pt-1 text-[11px] font-mono text-[#5EEAD4] truncate">
                    <Terminal className="w-3 h-3 shrink-0 opacity-80" aria-hidden="true" />
                    <code className="truncate">{action.recommendedCliCommand}</code>
                  </div>
                )}
              </div>

              <button
                type="button"
                data-testid={`next-step-cta-${action.id}`}
                onClick={() => onNavigateTab?.(action.targetTab, action.recommendedCliCommand)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#161E28] hover:bg-[#1F2B39] border border-[#2A3646] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-between gap-2 transition-colors"
              >
                <span className="truncate">{action.targetLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--cp-secondary)] shrink-0" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-lg bg-[#0D1218] border border-dashed border-[var(--cp-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-medium text-[#E2E8F0]">
              No hardware adapters selected yet.
            </p>
            <p className="text-xs text-[var(--cp-muted)]">
              Open Hardware Gear to check off your adapters, or jump straight into offline AI training in the Versus Arena.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab?.('hardware')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[var(--cp-accent)] text-[var(--cp-accent-fg)] text-xs font-semibold whitespace-nowrap hover:opacity-90 transition-opacity"
            >
              Pick Gear
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab?.('arena')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#161E28] border border-[var(--cp-border)] text-[#E2E8F0] text-xs font-semibold whitespace-nowrap hover:bg-[#1F2B39] transition-colors"
            >
              Versus Arena vs AI
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
