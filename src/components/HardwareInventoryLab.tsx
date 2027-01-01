/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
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
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Usb,
  Wifi,
  Zap,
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
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
} from '../utils/hardwareInventoryEngine';
import {
  loadHardwareSetupStatuses,
  PLATYPI_HARDWARE_SETUP_CHANGED_EVENT,
  removeHardwareSetupStatus,
  resolveSetupProfileForItem,
  saveHardwareSetupStatus,
  type HardwareAutoSetupResult,
  type HardwareTaskModeId,
} from '../utils/hardwareAutoSetupEngine';
import {
  buildWebUsbFallbackSetupResult,
  setHardwareManagerOpen,
} from '../utils/hardwareManagerLogic';
import { HardwareAutoSetupCard } from './HardwareAutoSetupCard';
import { downloadTextFile } from '../utils/browserDownload';
import { openPacketViewerWindow } from '../utils/packetViewerEngine';
import { openDeauthMonitorWindow } from '../utils/deauthRealtimeEngine';

interface WebUsbDeviceLite {
  vendorId: number;
  productId: number;
  manufacturerName?: string;
  productName?: string;
}

function matchUsbDeviceToCatalogItem(
  device: WebUsbDeviceLite,
  allItems: HardwareItemDefinition[]
): HardwareItemDefinition | undefined {
  const hexVid = device.vendorId.toString(16).padStart(4, '0').toLowerCase();
  const hexPid = device.productId.toString(16).padStart(4, '0').toLowerCase();
  const vidPid = `${hexVid}:${hexPid}`;
  const prodName = (device.productName ?? '').toLowerCase();
  const mfgName = (device.manufacturerName ?? '').toLowerCase();
  const searchStr = `${vidPid} ${prodName} ${mfgName}`;

  for (const item of allItems) {
    const profile = resolveSetupProfileForItem(item);
    if (profile.usbIds.some((id) => id.toLowerCase() === vidPid)) {
      return item;
    }
    if (
      profile.usbMatchHints.some(
        (hint) => hint.length >= 3 && (searchStr.includes(hint) || prodName.includes(hint))
      )
    ) {
      return item;
    }
  }
  return undefined;
}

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
  const [setupStatuses, setSetupStatuses] = useState<Record<string, HardwareAutoSetupResult>>(() =>
    loadHardwareSetupStatuses()
  );
  const [loadingSetupIds, setLoadingSetupIds] = useState<Record<string, boolean>>({});
  const [selectedCategoryItem, setSelectedCategoryItem] = useState<Record<string, string>>({});
  const [recentlyPluggedId, setRecentlyPluggedId] = useState<string | null>(null);
  const [isScanningBus, setIsScanningBus] = useState<boolean>(false);

  const getInventoryFingerprint = (state: SavedHardwareInventoryState) =>
    JSON.stringify({
      enabledCategories: state.enabledCategories,
      ownedItemIds: state.ownedItemIds,
      customItems: state.customItems ?? [],
      notes: state.notes ?? '',
    });

  const lastInvFingerprintRef = useRef<string>(getInventoryFingerprint(inventoryState));

  useEffect(() => {
    const nextFp = getInventoryFingerprint(inventoryState);
    if (nextFp === lastInvFingerprintRef.current) return;
    lastInvFingerprintRef.current = nextFp;
    saveHardwareInventory(inventoryState);
  }, [inventoryState]);

  useEffect(() => {
    const handleInv = (e: Event) => {
      const custom = e as CustomEvent<SavedHardwareInventoryState>;
      if (!custom.detail) return;
      const incomingFp = getInventoryFingerprint(custom.detail);
      if (incomingFp === lastInvFingerprintRef.current) return;
      lastInvFingerprintRef.current = incomingFp;
      setInventoryState(custom.detail);
    };
    const handleSetup = (e: Event) => {
      const custom = e as CustomEvent<Record<string, HardwareAutoSetupResult>>;
      if (!custom.detail) return;
      const incoming = custom.detail;
      setSetupStatuses((prev) =>
        JSON.stringify(prev) === JSON.stringify(incoming) ? prev : incoming
      );
    };
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, handleInv);
    window.addEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, handleSetup);
    return () => {
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, handleInv);
      window.removeEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, handleSetup);
    };
  }, []);

  useEffect(() => {
    for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
      if (!inventoryState.enabledCategories[cat.categoryId]) continue;
      const items = getAllItemsForCategory(cat.categoryId, inventoryState);
      for (const item of items) {
        if (
          inventoryState.ownedItemIds[item.id] &&
          !setupStatuses[item.id] &&
          !loadingSetupIds[item.id]
        ) {
          void runAutoSetupForItem(item);
        }
      }
    }
    // Run once on initial mount for pre-checked items lacking a cached OS probe result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const findItemById = (itemId: string): HardwareItemDefinition | undefined => {
    for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
      const items = getAllItemsForCategory(cat.categoryId, inventoryState);
      const found = items.find((i) => i.id === itemId);
      if (found) return found;
    }
    return undefined;
  };

  const runAutoSetupForItem = async (
    item: HardwareItemDefinition,
    opts?: {
      requestedMode?: HardwareTaskModeId;
      confirmedDriverInstall?: boolean;
      executeModeSwitch?: boolean;
    }
  ) => {
    const profile = resolveSetupProfileForItem(item);
    const shouldSwitch = opts?.executeModeSwitch !== false;
    setLoadingSetupIds((prev) => ({ ...prev, [item.id]: true }));
    setStatusMessage(
      opts?.confirmedDriverInstall
        ? `Installing missing driver for ${item.chipset} and applying ${opts.requestedMode ?? profile.defaultMode}...`
        : shouldSwitch
        ? `Switching ${item.chipset} into ${opts?.requestedMode ?? profile.defaultMode} mode...`
        : `Scanning host OS for ${item.chipset} and checking current adapter mode...`
    );

    try {
      const resp = await fetch('/api/hardware/auto-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item.id,
          name: item.name,
          chipset: item.chipset,
          category: item.category,
          requestedMode: opts?.requestedMode ?? profile.defaultMode,
          executeModeSwitch: shouldSwitch,
          confirmedDriverInstall: Boolean(opts?.confirmedDriverInstall),
        }),
      });
      const data = (await resp.json()) as Partial<HardwareAutoSetupResult> & { error?: string };
      if (resp.ok && data && typeof data.itemId === 'string') {
        const result = data as HardwareAutoSetupResult;
        setSetupStatuses((prev) => ({ ...prev, [item.id]: result }));
        saveHardwareSetupStatus(result);
        setStatusMessage(result.message);
      } else {
        setStatusMessage(
          data?.error || `Device not found — unable to verify ${item.chipset} on the host OS.`
        );
      }
    } catch {
      const fallback: HardwareAutoSetupResult = {
        ok: false,
        itemId: item.id,
        displayName: item.name,
        chipset: item.chipset,
        category: item.category,
        state: 'not-detected',
        detected: false,
        detectedVia: 'none',
        matchedDeviceLine: null,
        interfaceName: null,
        currentMode: null,
        targetMode: opts?.requestedMode ?? profile.defaultMode,
        targetModeLabel: profile.availableModes[0]?.label ?? 'Ready',
        modeApplied: false,
        needsElevation: false,
        driverStatus: 'unknown',
        needsDriverConfirmation: false,
        driverInstallPlan: null,
        hostPlatform: 'offline',
        hostSupportsDirectUsb: false,
        isElevated: false,
        message: `Device not found — host OS probe endpoint is unreachable, so ${item.chipset} could not be physically verified.`,
        steps: [
          {
            id: 'detect',
            label: 'Hardware Detection',
            status: 'error',
            detail: `Device not found: unable to reach local OS probe for ${item.chipset}.`,
          },
        ],
        setupScriptFilename: `platypi-setup-${item.id}.sh`,
        setupScriptContent: '',
        modeCommandPreview: '',
        checkedAt: new Date().toISOString(),
      };
      setSetupStatuses((prev) => ({ ...prev, [item.id]: fallback }));
      saveHardwareSetupStatus(fallback);
      setStatusMessage(fallback.message);
    } finally {
      setLoadingSetupIds((prev) => ({ ...prev, [item.id]: false }));
      window.setTimeout(() => setStatusMessage(''), 5000);
    }
  };

  const handleAutoDetectedHardware = useCallback(
    (
      item: HardwareItemDefinition,
      label: string,
      setupResult?: HardwareAutoSetupResult
    ) => {
      // 1. Auto-add to inventory and enable category
      setInventoryState((prev) => ({
        ...prev,
        enabledCategories: { ...prev.enabledCategories, [item.category]: true },
        ownedItemIds: { ...prev.ownedItemIds, [item.id]: true },
      }));

      // 2. Open category dropdown and set as active selection
      setOpenDropdowns((prev) => ({ ...prev, [item.category]: true }));
      setSelectedCategoryItem((prev) => ({ ...prev, [item.category]: item.id }));

      // 3. Mark as recently plugged to pulse the card
      setRecentlyPluggedId(item.id);
      window.setTimeout(() => setRecentlyPluggedId((cur) => (cur === item.id ? null : cur)), 12000);

      // 4. Update setup status
      if (setupResult) {
        setSetupStatuses((prev) => ({ ...prev, [item.id]: setupResult }));
        saveHardwareSetupStatus(setupResult);
      } else {
        void runAutoSetupForItem(item);
      }

      // 5. User feedback banner
      setStatusMessage(
        `⚡ Hardware Connected: ${item.name} (${item.chipset}) was physically detected on your device and auto-added to inventory!`
      );
      window.setTimeout(() => setStatusMessage(''), 6000);

      if (onEarnGuardedXp) {
        onEarnGuardedXp(
          `hw-auto-detect-${item.id}`,
          25,
          'one-time',
          `Hotplug auto-detected ${item.name}`
        );
      }
    },
    [onEarnGuardedXp]
  );

  const handleWebUsbMatched = (item: HardwareItemDefinition, deviceLabel: string, matched: boolean) => {
    const profile = resolveSetupProfileForItem(item);
    const existing = setupStatuses[item.id];
    if (!matched) {
      const updated: HardwareAutoSetupResult = {
        ...(existing ?? {
          ok: true,
          itemId: item.id,
          displayName: item.name,
          chipset: item.chipset,
          category: item.category,
          targetMode: profile.defaultMode,
          targetModeLabel: profile.availableModes[0]?.label ?? 'Ready',
          modeApplied: false,
          needsElevation: true,
          driverStatus: 'unknown' as const,
          needsDriverConfirmation: false,
          driverInstallPlan: null,
          hostPlatform: 'browser',
          hostSupportsDirectUsb: true,
          isElevated: false,
          setupScriptFilename: `platypi-setup-${item.id}.sh`,
          setupScriptContent: '',
          modeCommandPreview: profile.availableModes[0]?.cliPreview ?? '',
        }),
        state: 'not-detected',
        detected: false,
        detectedVia: 'none',
        matchedDeviceLine: null,
        message: `Device not found — ${deviceLabel} does not match ${item.chipset}.`,
        steps: [
          {
            id: 'detect',
            label: 'Hardware Detection (WebUSB)',
            status: 'error',
            detail: `Device not found: selected USB device did not match ${item.chipset}.`,
          },
          ...(existing?.steps.filter((s) => s.id !== 'detect') ?? []),
        ],
        checkedAt: new Date().toISOString(),
      };
      setSetupStatuses((prev) => ({ ...prev, [item.id]: updated }));
      saveHardwareSetupStatus(updated);
      setStatusMessage(updated.message);
      return;
    }

    const vidPidMatch = /([0-9a-f]{4}:[0-9a-f]{4})/i.exec(deviceLabel);
    const vidPid = vidPidMatch ? vidPidMatch[1].toLowerCase() : null;

    setLoadingSetupIds((prev) => ({ ...prev, [item.id]: true }));
    void (async () => {
      let hostResult: HardwareAutoSetupResult | null = null;
      let hostProbeOutcome: 'unreachable' | 'not-on-host-bus' = 'unreachable';
      let hostPlatform: string | null = null;

      try {
        const resp = await fetch('/api/hardware/auto-setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemId: item.id,
            name: item.name,
            chipset: item.chipset,
            category: item.category,
            requestedMode:
              item.category === 'wifi' ? existing?.targetMode ?? 'managed' : profile.defaultMode,
            executeModeSwitch: false,
            confirmedDriverInstall: false,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as Partial<HardwareAutoSetupResult>;
          hostPlatform = typeof data.hostPlatform === 'string' ? data.hostPlatform : null;
          if (data && typeof data.itemId === 'string' && data.detected) {
            hostResult = data as HardwareAutoSetupResult;
          } else {
            hostProbeOutcome = 'not-on-host-bus';
          }
        }
      } catch {
        hostProbeOutcome = 'unreachable';
      } finally {
        setLoadingSetupIds((prev) => ({ ...prev, [item.id]: false }));
      }

      const finalResult =
        hostResult ??
        buildWebUsbFallbackSetupResult({
          item,
          deviceLabel,
          vidPid,
          hostProbeOutcome,
          hostPlatform,
          existing: existing ?? null,
        });
      handleAutoDetectedHardware(item, deviceLabel, finalResult);
    })();
  };

  const runHardwareBusScan = useCallback(
    async (isManual = false) => {
      setIsScanningBus(true);
      try {
        const res = await fetch('/api/hardware/scan');
        const data = await res.json();
        if (res.ok && data?.ok && Array.isArray(data.attached)) {
          const attached = data.attached as HardwareAutoSetupResult[];
          for (const resItem of attached) {
            const item = findItemById(resItem.itemId);
            if (item) {
              saveHardwareSetupStatus(resItem);
              if (!inventoryState.ownedItemIds[item.id]) {
                handleAutoDetectedHardware(item, resItem.matchedDeviceLine ?? 'OS Bus', resItem);
              }
            }
          }
          if (isManual) {
            setStatusMessage(
              attached.length > 0
                ? `OS Hardware Scan: Found ${attached.length} physically attached adapter(s).`
                : 'OS Hardware Scan: No physical external adapters currently detected on host bus.'
            );
            window.setTimeout(() => setStatusMessage(''), 4000);
          }
        }
      } catch {
        // Ignore background polling errors
      } finally {
        setIsScanningBus(false);
      }
    },
    [handleAutoDetectedHardware, inventoryState.ownedItemIds]
  );

  // Live WebUSB Hotplug Listener (browser / phone USB OTG)
  useEffect(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & {
      usb?: {
        addEventListener: (type: 'connect' | 'disconnect', listener: (e: { device: WebUsbDeviceLite }) => void) => void;
        removeEventListener: (type: 'connect' | 'disconnect', listener: (e: { device: WebUsbDeviceLite }) => void) => void;
        getDevices?: () => Promise<WebUsbDeviceLite[]>;
      };
    }) : undefined;

    if (!nav?.usb || typeof nav.usb.addEventListener !== 'function') return;

    const allItems = HARDWARE_INVENTORY_CATEGORIES.flatMap((c) =>
      getAllItemsForCategory(c.categoryId, inventoryState)
    );

    const onUsbConnect = (event: { device: WebUsbDeviceLite }) => {
      const dev = event.device;
      const matched = matchUsbDeviceToCatalogItem(dev, allItems);
      if (matched) {
        const label = `WebUSB: ${dev.productName ?? matched.chipset} (${dev.vendorId.toString(16).padStart(4, '0')}:${dev.productId.toString(16).padStart(4, '0')})`;
        handleAutoDetectedHardware(matched, label);
      }
    };

    nav.usb.addEventListener('connect', onUsbConnect);

    // Initial check of already-paired USB devices
    if (typeof nav.usb.getDevices === 'function') {
      void nav.usb
        .getDevices()
        .then((devices) => {
          for (const dev of devices) {
            const matched = matchUsbDeviceToCatalogItem(dev, allItems);
            if (matched && !inventoryState.ownedItemIds[matched.id]) {
              handleAutoDetectedHardware(matched, `WebUSB: ${dev.productName ?? matched.chipset}`);
            }
          }
        })
        .catch(() => {
          // Ignore permissions errors
        });
    }

    return () => {
      nav.usb?.removeEventListener('connect', onUsbConnect);
    };
  }, [handleAutoDetectedHardware, inventoryState]);

  // Periodic Host Hardware Bus Poller (Linux / Raspberry Pi / Android host)
  useEffect(() => {
    void runHardwareBusScan(false);

    const interval = window.setInterval(() => {
      void runHardwareBusScan(false);
    }, 4500);

    const onFocus = () => {
      void runHardwareBusScan(false);
    };
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [runHardwareBusScan]);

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
    if (isOwned) {
      const item = findItemById(itemId);
      if (item) {
        void runAutoSetupForItem(item);
      }
    } else {
      setSetupStatuses((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      removeHardwareSetupStatus(itemId);
    }
  };

  const handleDropdownSelect = (categoryId: HardwareCategoryId, itemId: string) => {
    setSelectedCategoryItem((prev) => ({ ...prev, [categoryId]: itemId }));
    if (!itemId) return;

    setInventoryState((prev) => ({
      ...prev,
      enabledCategories: { ...prev.enabledCategories, [categoryId]: true },
      ownedItemIds: { ...prev.ownedItemIds, [itemId]: true },
    }));

    const item = getAllItemsForCategory(categoryId, inventoryState).find((i) => i.id === itemId);
    if (item) {
      void runAutoSetupForItem(item);
      setStatusMessage(`Selected "${item.name}" (${item.chipset}) — checked into rig inventory.`);
      window.setTimeout(() => setStatusMessage(''), 3500);

      window.setTimeout(() => {
        const el = document.getElementById(`hw-card-${itemId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 50);
    }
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
    setStatusMessage(`Added "${name}" — checking host OS for physical detection...`);
    void runAutoSetupForItem(newItem);
  };

  const handleConfirmReset = () => {
    const fresh = createEmptyHardwareInventory();
    setInventoryState(fresh);
    setSetupStatuses({});
    for (const key of Object.keys(setupStatuses)) {
      removeHardwareSetupStatus(key);
    }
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
            <span className="block text-[11px] text-slate-400 font-medium">OS Physically Found</span>
            <span
              data-testid="hw-detected-count"
              className="font-mono text-lg font-bold text-cyan-300 tabular-nums"
            >
              {
                Object.entries(inventoryState.ownedItemIds)
                  .filter(([, owned]) => Boolean(owned))
                  .filter(([id]) => Boolean(setupStatuses[id]?.detected)).length
              }{' '}
              / {physicalSummary.activeAdapterNames.length}
            </span>
          </div>
        </div>
      </section>

      {/* Live Hardware Hotplug & Auto-Detection Status Bar */}
      <section
        data-testid="hw-hotplug-monitor-banner"
        className="rounded-xl border border-emerald-500/40 bg-[#071317] p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 shrink-0">
              <Zap className="w-4 h-4 animate-pulse" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold text-white">
                  Live OS &amp; USB Hotplug Auto-Detection
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  Active
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Plug any external Wi-Fi adapter, BLE dongle, or SDR into your phone or PC. It will be recognized, highlighted, and auto-added to your inventory.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="hw-open-packet-viewer-btn"
              onClick={() => {
                const activeWifi = Object.values(setupStatuses).find(
                  (s) => s.detected && s.category === 'wifi'
                );
                openPacketViewerWindow({
                  interfaceName: activeWifi?.interfaceName ?? null,
                  adapterLabel: activeWifi?.displayName ?? null,
                  currentMode: activeWifi?.currentMode ?? null,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-500/40 bg-amber-950/35 text-amber-200 hover:bg-amber-900/45 transition-colors whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              <span>Wi-Fi Monitor (.pcap)</span>
            </button>
            <button
              type="button"
              data-testid="hw-open-deauth-monitor-btn"
              onClick={() => {
                const activeWifi = Object.values(setupStatuses).find(
                  (s) => s.detected && s.category === 'wifi'
                );
                openDeauthMonitorWindow({
                  interfaceName: activeWifi?.interfaceName ?? null,
                  adapterLabel: activeWifi?.displayName ?? null,
                  currentMode: activeWifi?.currentMode ?? null,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-500/40 bg-rose-950/35 text-rose-200 hover:bg-rose-900/45 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
              <span>Deauth View</span>
            </button>
            <button
              type="button"
              data-testid="hw-open-manager-btn"
              onClick={() => setHardwareManagerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-cyan-500/40 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/50 transition-colors whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Hardware Manager Window</span>
            </button>
            <button
              type="button"
              data-testid="hw-scan-bus-btn"
              onClick={() => void runHardwareBusScan(true)}
              disabled={isScanningBus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanningBus ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isScanningBus ? 'Scanning Buses...' : 'Scan Hardware Bus Now'}
            </button>
          </div>
        </div>

        {/* Missing Driver Referral Banner if any detected adapter is missing its driver */}
        {(() => {
          const missingDriverAdapters = Object.entries(setupStatuses).filter(
            ([id, res]) => res.detected && res.driverStatus === 'missing' && inventoryState.ownedItemIds[id]
          );
          if (missingDriverAdapters.length === 0) return null;
          return (
            <div
              data-testid="hw-missing-driver-alert"
              className="rounded-lg border border-amber-500/50 bg-amber-950/30 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-start sm:items-center gap-2 text-amber-200 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <span>
                  <strong>Driver Needed:</strong> Connected hardware (
                  {missingDriverAdapters.map(([, a]) => a.displayName).join(', ')}) requires a kernel driver.
                </span>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  data-testid="hw-goto-driver-manager-btn"
                  onClick={() => onNavigateTab('drivers')}
                  className="px-3 py-1 text-xs font-bold rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors shrink-0"
                >
                  Resolve in Driver Manager →
                </button>
              )}
            </div>
          );
        })()}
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
                          value={selectedCategoryItem[category.categoryId] ?? ''}
                          onChange={(e) => handleDropdownSelect(category.categoryId, e.target.value)}
                          className="rounded-lg border border-[#2B3748] bg-[#0F1620] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none max-w-md"
                        >
                          <option value="">
                            -- Select a supported {category.categoryId.toUpperCase()} version --
                          </option>
                          {categoryItems.map((item) => {
                            const isChecked = Boolean(inventoryState.ownedItemIds[item.id]);
                            const isAttached = Boolean(setupStatuses[item.id]?.detected);
                            return (
                              <option key={item.id} value={item.id}>
                                {isChecked ? '✓ [Checked] ' : ''}
                                {isAttached ? '⚡ [Connected] ' : ''}
                                {item.name} ({item.chipset})
                              </option>
                            );
                          })}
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

                    {/* Active Selected Hardware Bar */}
                    {selectedCategoryItem[category.categoryId] && (() => {
                      const selItem = categoryItems.find(
                        (i) => i.id === selectedCategoryItem[category.categoryId]
                      );
                      if (!selItem) return null;
                      const isChecked = Boolean(inventoryState.ownedItemIds[selItem.id]);
                      const status = setupStatuses[selItem.id];
                      return (
                        <div
                          data-testid={`hw-active-selection-${category.categoryId}`}
                          className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-cyan-950/40 border border-cyan-500/40 text-xs"
                        >
                          <span className="text-cyan-300 font-semibold">Active Selection:</span>
                          <span className="text-white font-medium">{selItem.name}</span>
                          <span className="text-cyan-400 font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0A1017] border border-[#203040]">
                            {selItem.chipset}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              isChecked
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {isChecked ? 'Checked in Rig' : 'Unchecked'}
                          </span>
                          {status?.detected && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                              ⚡ Physically Attached
                            </span>
                          )}
                          {status?.driverStatus === 'missing' && onNavigateTab && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('drivers')}
                              className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40"
                            >
                              ⚠ Missing Driver → Driver Manager
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const el = document.getElementById(`hw-card-${selItem.id}`);
                              el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            }}
                            className="text-[11px] text-cyan-300 hover:text-white underline underline-offset-2 ml-auto"
                          >
                            Jump to Setup Card
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCategoryItem((prev) => ({
                                ...prev,
                                [category.categoryId]: '',
                              }))
                            }
                            className="text-[11px] text-slate-400 hover:text-slate-200"
                          >
                            Clear
                          </button>
                        </div>
                      );
                    })()}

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
                        const isRecentlyPlugged = recentlyPluggedId === item.id;
                        const isPhysicallyDetected = Boolean(setupStatuses[item.id]?.detected);
                        const isSelectedInDropdown = selectedCategoryItem[category.categoryId] === item.id;
                        return (
                          <div
                            key={item.id}
                            id={`hw-card-${item.id}`}
                            className={`self-start rounded-lg border p-3 transition-all min-w-0 ${
                              isRecentlyPlugged
                                ? 'border-emerald-400 bg-emerald-950/30 text-white ring-2 ring-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                                : isSelectedInDropdown
                                ? 'border-cyan-400 bg-cyan-950/30 text-white ring-1 ring-cyan-400/80'
                                : isChecked
                                ? 'border-cyan-500/50 bg-cyan-950/20 text-white'
                                : 'border-[#1E2631] bg-[#0B1017] text-slate-300 hover:border-[#2A3748]'
                            }`}
                          >
                            {isRecentlyPlugged && (
                              <div className="mb-2 px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-between gap-1.5 text-[11px] text-emerald-200 animate-pulse">
                                <div className="flex items-center gap-1.5">
                                  <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                                  <span className="font-bold">⚡ Just Connected &amp; Auto-Added!</span>
                                </div>
                                <span className="text-[10px] text-emerald-300 font-semibold">Hotplug Detected</span>
                              </div>
                            )}

                            <label
                              data-testid={`hw-item-label-${item.id}`}
                              className="flex items-start gap-3 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                data-testid={`hw-checkbox-${item.id}`}
                                checked={isChecked}
                                onChange={(e) => handleToggleItemPossession(item.id, e.target.checked)}
                                className="mt-0.5 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500 w-4 h-4 shrink-0"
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
                                <div className="pt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                  <span className="text-slate-500">Recommended Target:</span>
                                  <span className="text-cyan-300 font-medium">
                                    {item.recommendedLabLabel}
                                  </span>
                                </div>
                                {isPhysicallyDetected && (
                                  <div className="pt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                    <span className="text-slate-500">Physical OS Connection:</span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                      Attached ({setupStatuses[item.id]?.detectedVia?.toUpperCase() ?? 'BUS'})
                                    </span>
                                  </div>
                                )}
                              </div>
                            </label>

                            {isChecked && (
                              <HardwareAutoSetupCard
                                item={item}
                                result={setupStatuses[item.id] ?? null}
                                isLoading={Boolean(loadingSetupIds[item.id])}
                                onRunSetup={(opts) => void runAutoSetupForItem(item, opts)}
                                onWebUsbMatched={(label, matched) =>
                                  handleWebUsbMatched(item, label, matched)
                                }
                                onReferToDrivers={() => onNavigateTab?.('drivers')}
                              />
                            )}
                          </div>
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
