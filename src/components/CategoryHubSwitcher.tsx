/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Compact desktop & mobile Category Hub Switcher allowing 1-tap navigation
 * across all 6 workspace hubs and 20 specialized labs.
 */

import React from 'react';
import {
  BookOpen,
  Compass,
  Cpu,
  HardDrive,
  LayoutGrid,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  CORE_WORKSPACES,
  getWorkspaceForTab,
  type NavTabId,
  type WorkspaceId,
} from '../utils/workspaceNavigation';

interface CategoryHubSwitcherProps {
  open: boolean;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onClose: () => void;
  openAlertsCount?: number;
  capturesCount?: number;
}

const HUB_ICONS: Record<WorkspaceId, React.ComponentType<{ className?: string }>> = {
  cockpit: Cpu,
  recon: Compass,
  tools: Wrench,
  defense: ShieldCheck,
  akademia: BookOpen,
  device: HardDrive,
};

export const CategoryHubSwitcher: React.FC<CategoryHubSwitcherProps> = ({
  open,
  activeTab,
  onSelectTab,
  onClose,
  openAlertsCount = 0,
  capturesCount = 0,
}) => {
  if (!open) return null;
  const activeWs = getWorkspaceForTab(activeTab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Category Hub Navigation"
      data-testid="category-hub-switcher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[86vh] overflow-y-auto rounded-2xl border border-[var(--cp-border)] bg-[var(--cp-surface)] shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--cp-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="w-5 h-5 text-[var(--cp-accent)]" aria-hidden="true" />
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-[#F8FAFC]">
                Category Hubs
              </h2>
              <p className="text-xs text-[var(--cp-muted)]">
                Jump directly to any lab across desktop or mobile touch screens.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Category Hubs"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[var(--cp-border)] bg-[var(--cp-surface-alt)] text-[#CBD5E1] hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CORE_WORKSPACES.map((ws) => {
            const Icon = HUB_ICONS[ws.id];
            const isActiveHub = ws.id === activeWs.id;
            return (
              <div
                key={ws.id}
                data-testid={`hub-card-${ws.id}`}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                  isActiveHub
                    ? 'border-[var(--cp-accent)] bg-[var(--cp-surface-elevated)]'
                    : 'border-[var(--cp-border)] bg-[var(--cp-surface-alt)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActiveHub ? 'text-[var(--cp-accent)]' : 'text-[var(--cp-secondary)]'
                      }`}
                    />
                    <span className="font-display font-semibold text-sm text-[#F8FAFC] truncate">
                      {ws.label}
                    </span>
                  </div>
                  {ws.id === 'defense' && openAlertsCount > 0 && (
                    <span className="text-[10px] font-mono font-semibold text-[#F87171] whitespace-nowrap">
                      {openAlertsCount} alert{openAlertsCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {ws.id === 'recon' && capturesCount > 0 && (
                    <span className="text-[10px] font-mono text-[var(--cp-secondary)] whitespace-nowrap">
                      {capturesCount} cap
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-[var(--cp-muted)] leading-snug">
                  {ws.description}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {ws.subTabs.map((sub) => {
                    const isSubActive = sub.id === activeTab;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`hub-jump-${sub.id}`}
                        onClick={() => {
                          onSelectTab(sub.id);
                          onClose();
                        }}
                        className={`min-h-[36px] sm:min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          isSubActive
                            ? 'bg-[var(--cp-accent)] border-[var(--cp-accent)] text-[var(--cp-accent-fg)]'
                            : 'bg-[var(--cp-surface)] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[var(--cp-secondary)]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
