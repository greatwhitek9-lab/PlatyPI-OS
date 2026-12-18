/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bluetooth,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Download,
  Layers,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Wifi,
} from 'lucide-react';
import {
  HARDWARE_INVENTORY_CATEGORIES,
  computeSuggestedActions,
  createEmptyHardwareInventory,
  derivePhysicalAdaptersFromInventory,
  getAllItemsForCategory,
  loadHardwareInventory,
  saveHardwareInventory,
  type HardwareCategoryId,
  type HardwareItemDefinition,
  type SavedHardwareInventoryState,
} from '../utils/hardwareInventoryEngine';
import { downloadTextFile } from '../utils/browserDownload';

export interface HardwareInventoryLabProps {
  onNavigateTab?: (tabId: string, cliCommand?: string) => void;
  onEarnGuardedXp?: (
    rewardKey: string,
    amount: number,
    mode: 'one-time' | 'cooldown',
    reason: string,
    cooldownMs?: number
  ) => number;
}

export const HardwareInventoryLab: React.FC<HardwareInventoryLabProps> = ({
  onNavigateTab,
  onEarnGuardedXp,
}) => {
  const [inventoryState, setInventoryState] = useState<SavedHardwareInventoryState>(() =>
    loadHardwareInventory()
  );
  // Open dropdown automatically when category is marked Yes
  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>(() => {
    const initial = loadHardwareInventory();
    const map: Record<string, boolean> = {};
    for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
      map[cat.categoryId] = Boolean(initial.enabledCategories[cat.categoryId]);
    }
    return map;
  });
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [addingCustomCat, setAddingCustomCat] = useState<HardwareCategoryId | null>(null);
  const [customName, setCustomName] = useState('');
  const [customChipset, setCustomChipset] = useState('');

  useEffect(() => {
    saveHardwareInventory(inventoryState);
  }, [inventoryState]);

  const handleToggleCategoryYesNo = (categoryId: HardwareCategoryId, hasCategory: boolean) => {
    setInventoryState((prev) => ({
      ...prev,
      enabledCategories: { ...prev.enabledCategories, [categoryId]: hasCategory },
    }));
    // When user clicks Yes, automatically open the supported versions dropdown menu; when No, close it
    setOpenDropdowns((prev) => ({ ...prev, [categoryId]: hasCategory }));

    const catLabel =
      HARDWARE_INVENTORY_CATEGORIES.find((c) => c.categoryId === categoryId)?.categoryLabel ??
      categoryId;
    setStatusMessage(
      hasCategory
        ? `${catLabel}: Marked YES — select your supported hardware versions from the dropdown.`
        : `${catLabel}: Marked NO — excluded from active hardware capabilities.`
    );
    window.setTimeout(() => setStatusMessage(''), 3000);

    if (hasCategory && onEarnGuardedXp) {
      onEarnGuardedXp(
        `hardware-cat-${categoryId}`,
        15,
        'one-time',
        `Registered ${categoryId} hardware availability`
      );
    }
  };

  const handleToggleItemPossession = (itemId: string, isOwned: boolean) => {
    setInventoryState((prev) => ({
      ...prev,
      ownedItemIds: { ...prev.ownedItemIds, [itemId]: isOwned },
    }));
  };

  const handleDropdownQuickAdd = (categoryId: HardwareCategoryId, itemId: string) => {
    if (!itemId) return;
    setInventoryState((prev) => ({
      ...prev,
      enabledCategories: { ...prev.enabledCategories, [categoryId]: true },
      ownedItemIds: { ...prev.ownedItemIds, [itemId]: true },
    }));
  };

  const handleSelectAllInCategory = (categoryId: HardwareCategoryId, selectAll: boolean) => {
    const items = getAllItemsForCategory(categoryId, inventoryState);
    setInventoryState((prev) => {
      const updatedOwned = { ...prev.ownedItemIds };
      for (const item of items) {
        if (selectAll) {
          updatedOwned[item.id] = true;
        } else {
          delete updatedOwned[item.id];
        }
      }
      return {
        ...prev,
        enabledCategories: { ...prev.enabledCategories, [categoryId]: true },
        ownedItemIds: updatedOwned,
      };
    });
  };

  const handleAddCustomHardware = (categoryId: HardwareCategoryId) => {
    const name = customName.trim();
    if (!name) return;
    const chipset = customChipset.trim() || 'Custom / Generic';
    const newId = `custom-${categoryId}-${Date.now()}`;
    const newItem: HardwareItemDefinition = {
      id: newId,
      name,
      chipset,
      category: categoryId,
      description: 'Operator-registered custom hardware unit.',
      recommendedLabTab:
        categoryId === 'wifi' || categoryId === 'sdr' || categoryId === 'gps'
          ? 'radar'
          : categoryId === 'ble'
          ? 'ble-audio'
          : 'drivers',
      recommendedLabLabel: 'Hardware & Driver Lab',
      isCustom: true,
    };
    setInventoryState((prev) => ({
      ...prev,
      enabledCategories: { ...prev.enabledCategories, [categoryId]: true },
      ownedItemIds: { ...prev.ownedItemIds, [newId]: true },
      customItems: [...(prev.customItems ?? []), newItem],
    }));
    setCustomName('');
    setCustomChipset('');
    setAddingCustomCat(null);
    setStatusMessage(`Added "${name}" to your ${categoryId.toUpperCase()} gear.`);
    window.setTimeout(() => setStatusMessage(''), 2500);
  };

  const handleConfirmReset = () => {
    const fresh = createEmptyHardwareInventory();
    setInventoryState(fresh);
    setOpenDropdowns({});
    setConfirmReset(false);
    setStatusMessage('Hardware inventory reset.');
    window.setTimeout(() => setStatusMessage(''), 2000);
  };

  const handleExportInventory = () => {
    const jsonStr = JSON.stringify(inventoryState, null, 2);
    downloadTextFile(jsonStr, 'platypi-hardware-inventory.json', 'application/json;charset=utf-8');
    setStatusMessage('Exported hardware inventory JSON.');
    window.setTimeout(() => setStatusMessage(''), 2000);
  };

  const suggestedActions = useMemo(
    () => computeSuggestedActions(inventoryState),
    [inventoryState]
  );

  const physicalSummary = useMemo(
    () => derivePhysicalAdaptersFromInventory(inventoryState),
    [inventoryState]
  );

  const renderCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Wifi':
        return <Wifi className="w-4 h-4 text-cyan-400" aria-hidden="true" />;
      case 'Bluetooth':
        return <Bluetooth className="w-4 h-4 text-sky-400" aria-hidden="true" />;
      case 'Radio':
        return <Radio className="w-4 h-4 text-emerald-400" aria-hidden="true" />;
      case 'Cpu':
        return <Cpu className="w-4 h-4 text-amber-400" aria-hidden="true" />;
      case 'Compass':
        return <Compass className="w-4 h-4 text-purple-400" aria-hidden="true" />;
      default:
        return <Layers className="w-4 h-4 text-slate-400" aria-hidden="true" />;
    }
  };

  return (
    <div className="space-y-6" data-testid="hardware-inventory-lab">
      {/* Header Banner */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC]">
              Hardware Tools Inventory &amp; Next-Step Possibilities
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] max-w-3xl">
              Check off Yes or No for each hardware category. Marking Yes opens the supported
              versions dropdown so you can check off the exact adapters and boards in your possession—feeding
              live capabilities into Field Operations, Next-Step gates, and Gotchi GitHub Tool suggestions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="hw-export-btn"
              onClick={handleExportInventory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#2B3748] bg-[#131B26] text-slate-200 hover:bg-[#1B2635] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export JSON
            </button>
            {!confirmReset ? (
              <button
                type="button"
                data-testid="hw-reset-btn"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-500/30 bg-rose-950/30 text-rose-300 hover:bg-rose-950/50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/40 px-2.5 py-1">
                <span className="text-[11px] text-rose-200">Clear all?</span>
                <button
                  type="button"
                  data-testid="hw-reset-confirm-btn"
                  onClick={handleConfirmReset}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-500"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-0.5 rounded text-slate-300 text-[11px] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            data-testid="hw-status-banner"
            className="rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-3.5 py-2 text-xs font-medium text-cyan-200"
          >
            {statusMessage}
          </div>
        )}

        {/* Quick Inventory Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#18202B]">
          <div className="rounded-lg border border-[#1E2631] bg-[#070B10] p-3 text-center">
            <span className="block text-[11px] text-slate-400 font-medium">Checked-In Hardware</span>
            <span
              data-testid="hw-owned-count"
              className="font-mono text-lg font-bold text-cyan-300 tabular-nums"
            >
              {physicalSummary.activeAdapterNames.length} models
            </span>
          </div>
          <div className="rounded-lg border border-[#1E2631] bg-[#070B10] p-3 text-center">
            <span className="block text-[11px] text-slate-400 font-medium">Active Categories (Yes)</span>
            <span className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
              {physicalSummary.activeCategories.length} / {HARDWARE_INVENTORY_CATEGORIES.length}
            </span>
          </div>
          <div className="rounded-lg border border-[#1E2631] bg-[#070B10] p-3 text-center">
            <span className="block text-[11px] text-slate-400 font-medium">Next-Step Actions</span>
            <span className="font-mono text-lg font-bold text-amber-300 tabular-nums">
              {suggestedActions.length} ready
            </span>
          </div>
          <div className="rounded-lg border border-[#1E2631] bg-[#070B10] p-3 text-center">
            <span className="block text-[11px] text-slate-400 font-medium">Cockpit Sync</span>
            <span className="font-mono text-lg font-bold text-purple-300">Live Synced</span>
          </div>
        </div>
      </section>

      {/* Hardware Categories & Check-Off Supported Version Dropdowns */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Hardware Availability Checklist (Yes / No &amp; Supported Versions)
          </h2>
          <span className="text-xs text-slate-400">
            Select Yes to open supported versions dropdown and check off items in your possession
          </span>
        </div>

        <div className="space-y-3.5">
          {HARDWARE_INVENTORY_CATEGORIES.map((category) => {
            const isCategoryEnabled = Boolean(inventoryState.enabledCategories[category.categoryId]);
            const isDropdownOpen = isCategoryEnabled && Boolean(openDropdowns[category.categoryId]);
            const categoryItems = getAllItemsForCategory(category.categoryId, inventoryState);
            const ownedInCat = categoryItems.filter((i) => inventoryState.ownedItemIds[i.id]);

            return (
              <div
                key={category.categoryId}
                data-testid={`hw-category-card-${category.categoryId}`}
                className={`rounded-xl border transition-colors ${
                  isCategoryEnabled
                    ? 'border-cyan-500/40 bg-[#0B1017]'
                    : 'border-[#18202B] bg-[#070B10]/70'
                }`}
              >
                {/* Category Header Bar with Yes / No Check Mark */}
                <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="p-2 rounded-lg bg-[#121C27] border border-[#1E2631] shrink-0">
                      {renderCategoryIcon(category.iconName)}
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-white">
                          {category.categoryLabel}
                        </h3>
                        {isCategoryEnabled && (
                          <span className="font-mono text-xs text-cyan-300 tabular-nums">
                            {ownedInCat.length} of {categoryItems.length} checked
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{category.description}</p>
                    </div>
                  </div>

                  {/* Yes / No Check Mark Toggle + Supported Versions Dropdown Trigger */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div
                      className="inline-flex rounded-lg border border-[#232F3E] bg-[#070B10] p-1"
                      role="group"
                      aria-label={`Do you have ${category.categoryLabel}`}
                    >
                      <button
                        type="button"
                        data-testid={`hw-cat-yes-${category.categoryId}`}
                        onClick={() => handleToggleCategoryYesNo(category.categoryId, true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                          isCategoryEnabled
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {isCategoryEnabled && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        Yes
                      </button>
                      <button
                        type="button"
                        data-testid={`hw-cat-no-${category.categoryId}`}
                        onClick={() => handleToggleCategoryYesNo(category.categoryId, false)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                          !isCategoryEnabled
                            ? 'bg-[#1A222D] text-slate-200 border border-[#334155]'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        No
                      </button>
                    </div>

                    {isCategoryEnabled && (
                      <button
                        type="button"
                        data-testid={`hw-dropdown-toggle-${category.categoryId}`}
                        onClick={() =>
                          setOpenDropdowns((prev) => ({
                            ...prev,
                            [category.categoryId]: !prev[category.categoryId],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-[#101824] text-xs font-semibold text-cyan-200 hover:bg-[#162232] transition-colors whitespace-nowrap"
                      >
                        Supported Versions ({ownedInCat.length})
                        {isDropdownOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* IF YES: Supported Versions Dropdown Menu & Check-Off List */}
                {isDropdownOpen && (
                  <div
                    data-testid={`hw-dropdown-panel-${category.categoryId}`}
                    className="px-4 pb-4 pt-3 border-t border-[#1E2B3A] space-y-3.5 bg-[#070B10]"
                  >
                    {/* Native Dropdown Menu + Bulk Controls */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1">
                        <label
                          htmlFor={`hw-select-${category.categoryId}`}
                          className="text-xs font-semibold text-slate-300 shrink-0"
                        >
                          Supported Hardware Dropdown:
                        </label>
                        <select
                          id={`hw-select-${category.categoryId}`}
                          data-testid={`hw-select-${category.categoryId}`}
                          value=""
                          onChange={(e) => handleDropdownQuickAdd(category.categoryId, e.target.value)}
                          className="rounded-lg border border-[#2B3748] bg-[#0F1620] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none max-w-md"
                        >
                          <option value="">
                            -- Select a supported {category.categoryId.toUpperCase()} version to check off --
                          </option>
                          {categoryItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {inventoryState.ownedItemIds[item.id] ? '✓ ' : ''}
                              {item.name} ({item.chipset})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleSelectAllInCategory(category.categoryId, true)}
                          className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                        >
                          Check All
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectAllInCategory(category.categoryId, false)}
                          className="text-slate-400 hover:text-slate-200 underline underline-offset-2"
                        >
                          Uncheck All
                        </button>
                        <button
                          type="button"
                          data-testid={`hw-add-custom-btn-${category.categoryId}`}
                          onClick={() =>
                            setAddingCustomCat(
                              addingCustomCat === category.categoryId ? null : category.categoryId
                            )
                          }
                          className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add Other Version
                        </button>
                      </div>
                    </div>

                    {/* Optional Inline Add Custom Model */}
                    {addingCustomCat === category.categoryId && (
                      <div className="rounded-lg border border-emerald-500/30 bg-[#0D161A] p-3 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                        <div className="flex-1 space-y-1">
                          <label className="block text-[11px] text-slate-300">
                            Model / Adapter Name
                          </label>
                          <input
                            type="text"
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="e.g. Panda PAU09 N600 Dual-Band"
                            className="w-full rounded-md border border-[#2B3748] bg-[#070B10] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                          />
                        </div>
                        <div className="sm:w-44 space-y-1">
                          <label className="block text-[11px] text-slate-300">Chipset / Spec</label>
                          <input
                            type="text"
                            value={customChipset}
                            onChange={(e) => setCustomChipset(e.target.value)}
                            placeholder="e.g. RT5572"
                            className="w-full rounded-md border border-[#2B3748] bg-[#070B10] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddCustomHardware(category.categoryId)}
                          className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          Add &amp; Check Off
                        </button>
                      </div>
                    )}

                    {/* Multi-check list of supported models */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {categoryItems.map((item) => {
                        const isChecked = Boolean(inventoryState.ownedItemIds[item.id]);
                        return (
                          <label
                            key={item.id}
                            data-testid={`hw-item-label-${item.id}`}
                            className={`flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                              isChecked
                                ? 'border-cyan-500/50 bg-cyan-950/25 text-white'
                                : 'border-[#1E2631] bg-[#0B1017] text-slate-300 hover:border-[#2A3748]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              data-testid={`hw-checkbox-${item.id}`}
                              checked={isChecked}
                              onChange={(e) => handleToggleItemPossession(item.id, e.target.checked)}
                              className="mt-0.5 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500 w-4 h-4"
                            />
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-semibold text-xs sm:text-sm text-white">
                                  {item.name}
                                </span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#131B26] text-cyan-300 border border-[#232F3E]">
                                  {item.chipset}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {item.description}
                              </p>
                              <div className="pt-0.5 flex items-center justify-between text-[11px]">
                                <span className="text-slate-500">Recommended Target:</span>
                                <span className="text-cyan-300 font-medium">
                                  {item.recommendedLabLabel}
                                </span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Suggested Next Steps & Action Possibilities */}
      <section
        data-testid="hw-suggested-actions-section"
        className="rounded-xl border border-cyan-500/30 bg-[#0B1017] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
              Next-Step Possibilities &amp; Suggested Actions ({suggestedActions.length})
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Updates live from your checked-off hardware
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {suggestedActions.map((sug) => (
            <div
              key={sug.id}
              data-testid={`hw-suggestion-card-${sug.id}`}
              className={`rounded-lg border p-3.5 space-y-2.5 flex flex-col justify-between ${
                sug.priority === 'high'
                  ? 'border-cyan-500/40 bg-cyan-950/20'
                  : sug.priority === 'medium'
                  ? 'border-[#243140] bg-[#070B10]'
                  : 'border-[#1E2631] bg-[#0F151D]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{sug.title}</span>
                  <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                    {sug.triggeredByHardwareName}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{sug.description}</p>
              </div>

              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-400 truncate">
                  Target: {sug.targetLabel}
                </span>
                {onNavigateTab && (
                  <button
                    type="button"
                    data-testid={`suggested-action-${sug.id}`}
                    onClick={() => onNavigateTab(sug.targetTab, sug.recommendedCliCommand)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    Launch
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Field Notes & Custom Hardware Notes */}
      <section className="rounded-xl border border-[#1E2631] bg-[#0B1017] p-4 sm:p-5 space-y-3">
        <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
          Field Hardware Notes &amp; Rig Annotations
        </h2>
        <p className="text-xs text-slate-400">
          Record antenna gains, serial numbers, or USB hub power budgets for your tactical kit.
        </p>
        <textarea
          data-testid="hw-notes-textarea"
          rows={3}
          value={inventoryState.notes}
          onChange={(e) => {
            const val = e.target.value;
            setInventoryState((prev) => ({ ...prev, notes: val }));
          }}
          placeholder="Example: Alfa AWUS036NHA mounted on tripod with 9dBi omni antenna. Ubertooth One on powered USB 3 hub."
          className="w-full rounded-lg border border-[#243140] bg-[#070B10] p-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </section>
    </div>
  );
};
