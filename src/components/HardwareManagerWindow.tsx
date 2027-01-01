/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bluetooth,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Radio,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Usb,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  buildHardwareManagerItems,
  buildWebUsbFallbackSetupResult,
  classifyWebUsbDevice,
  getHardwareManagerSnapshot,
  mergeDetectedAdaptersIntoInventory,
  setHardwareManagerMinimized,
  setHardwareManagerOpen,
  subscribeHardwareManagerWindow,
  type HardwareManagerItemEntry,
} from '../utils/hardwareManagerLogic.ts';
import {
  loadHardwareInventory,
  PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT,
  saveHardwareInventory,
  type HardwareCategoryId,
  type HardwareItemDefinition,
  type SavedHardwareInventoryState,
} from '../utils/hardwareInventoryEngine.ts';
import {
  loadHardwareSetupStatuses,
  PLATYPI_HARDWARE_SETUP_CHANGED_EVENT,
  saveHardwareSetupStatus,
  type HardwareAutoSetupResult,
  type HardwareTaskModeId,
} from '../utils/hardwareAutoSetupEngine.ts';
import { downloadTextFile } from '../utils/browserDownload.ts';
import { openPacketViewerWindow } from '../utils/packetViewerEngine.ts';
import { openDeauthMonitorWindow } from '../utils/deauthRealtimeEngine.ts';

function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const HardwareManagerButton: React.FC<{
  variant?: 'header' | 'footer';
  onNavigateToChecklist?: () => void;
}> = ({ variant = 'footer' }) => {
  const [windowState, setWindowState] = useState(() => getHardwareManagerSnapshot());
  const [inventory, setInventory] = useState<SavedHardwareInventoryState>(() => loadHardwareInventory());
  const [setupStatuses, setSetupStatuses] = useState<Record<string, HardwareAutoSetupResult>>(() =>
    loadHardwareSetupStatuses()
  );

  useEffect(() => {
    const unsub = subscribeHardwareManagerWindow(setWindowState);
    const onInvChange = () => setInventory(loadHardwareInventory());
    const onSetupChange = () => setSetupStatuses(loadHardwareSetupStatuses());
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, onInvChange);
    window.addEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
    return () => {
      unsub();
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, onInvChange);
      window.removeEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
    };
  }, []);

  const items = useMemo(
    () => buildHardwareManagerItems(inventory, setupStatuses),
    [inventory, setupStatuses]
  );
  const physicallyConnectedCount = useMemo(
    () => items.filter((i) => i.isPhysicallyConnected).length,
    [items]
  );

  const isActive = windowState.isOpen && !windowState.isMinimized;

  const handleClick = () => {
    if (isActive) {
      setHardwareManagerOpen(false);
    } else {
      setHardwareManagerOpen(true);
      setHardwareManagerMinimized(false);
    }
  };

  if (variant === 'header') {
    return (
      <button
        type="button"
        data-testid="hw-manager-launcher-header"
        onClick={handleClick}
        aria-pressed={isActive}
        aria-label={
          physicallyConnectedCount > 0
            ? `Hardware Manager · ${physicallyConnectedCount} adapter(s) plugged in`
            : 'Open Hardware Manager Window'
        }
        title={
          physicallyConnectedCount > 0
            ? `Hardware Manager · ${physicallyConnectedCount} adapter(s) plugged in`
            : 'Open Hardware Manager Window'
        }
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          physicallyConnectedCount > 0 || isActive
            ? 'bg-[#0A2624] border-emerald-500 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
            : 'bg-[#11161D] border-[var(--cp-border)] text-[#CBD5E1] hover:text-white hover:border-[#3A4B5E]'
        }`}
      >
        {physicallyConnectedCount > 0 ? (
          <Zap className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
        ) : (
          <Usb className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden xl:inline">
          {physicallyConnectedCount > 0
            ? `Hardware (${physicallyConnectedCount})`
            : 'Hardware'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="hw-manager-launcher-footer"
      onClick={handleClick}
      aria-pressed={isActive}
      className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
        physicallyConnectedCount > 0 || isActive
          ? 'text-emerald-300 hover:text-white'
          : 'text-cyan-400 hover:text-white'
      }`}
    >
      {physicallyConnectedCount > 0 ? (
        <Zap className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
      ) : (
        <Usb className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
      )}
      <span>
        {physicallyConnectedCount > 0
          ? `Hardware Manager (${physicallyConnectedCount} Connected)`
          : 'Hardware Manager'}
      </span>
    </button>
  );
};

export interface HardwareManagerWindowProps {
  onNavigateToChecklist?: () => void;
  onNavigateToDrivers?: () => void;
}

type FilterCategory = 'all' | 'present' | 'wifi' | 'ble' | 'sdr-other';

export const HardwareManagerWindow: React.FC<HardwareManagerWindowProps> = ({
  onNavigateToChecklist,
  onNavigateToDrivers,
}) => {
  const [windowState, setWindowState] = useState(() => getHardwareManagerSnapshot());
  const [inventory, setInventory] = useState<SavedHardwareInventoryState>(() => loadHardwareInventory());
  const [setupStatuses, setSetupStatuses] = useState<Record<string, HardwareAutoSetupResult>>(() =>
    loadHardwareSetupStatuses()
  );
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<FilterCategory>('all');
  const [isScanning, setIsScanning] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string>('');
  const [switchingModeId, setSwitchingModeId] = useState<string | null>(null);
  const [copiedCmdId, setCopiedCmdId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeHardwareManagerWindow(setWindowState);
    const onInvChange = () => setInventory(loadHardwareInventory());
    const onSetupChange = () => setSetupStatuses(loadHardwareSetupStatuses());
    window.addEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, onInvChange);
    window.addEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
    return () => {
      unsub();
      window.removeEventListener(PLATYPI_HARDWARE_INVENTORY_CHANGED_EVENT, onInvChange);
      window.removeEventListener(PLATYPI_HARDWARE_SETUP_CHANGED_EVENT, onSetupChange);
    };
  }, []);

  const items: HardwareManagerItemEntry[] = useMemo(
    () => buildHardwareManagerItems(inventory, setupStatuses),
    [inventory, setupStatuses]
  );

  const filteredItems = useMemo(() => {
    switch (filter) {
      case 'present':
        return items.filter((i) => i.isPhysicallyConnected);
      case 'wifi':
        return items.filter((i) => i.item.category === 'wifi');
      case 'ble':
        return items.filter((i) => i.item.category === 'ble');
      case 'sdr-other':
        return items.filter((i) => i.item.category !== 'wifi' && i.item.category !== 'ble');
      case 'all':
      default:
        return items;
    }
  }, [items, filter]);

  const physicallyConnectedCount = useMemo(
    () => items.filter((i) => i.isPhysicallyConnected).length,
    [items]
  );

  const handleScanBus = useCallback(async () => {
    setIsScanning(true);
    setActionFeedback('Scanning USB, PCI, and network adapters across host buses...');
    try {
      const resp = await fetch('/api/hardware/scan');
      const data = await resp.json();
      if (resp.ok && data?.ok && Array.isArray(data.attached)) {
        const attached = data.attached as HardwareAutoSetupResult[];
        const { updatedInventory, newlyAddedItems } = mergeDetectedAdaptersIntoInventory(
          inventory,
          attached
        );
        saveHardwareInventory(updatedInventory);

        for (const res of attached) {
          saveHardwareSetupStatus(res);
        }

        const msg =
          newlyAddedItems.length > 0
            ? `Scan Complete: Auto-detected & added ${newlyAddedItems.map((i) => i.name).join(', ')} to checklist!`
            : attached.length > 0
            ? `Scan Complete: ${attached.length} connected adapter(s) verified on host.`
            : 'Scan Complete: No physical external adapters currently detected on bus.';
        setActionFeedback(msg);
      } else {
        setActionFeedback(
          data?.error || 'Hardware scan failed: unable to query host adapter bus.'
        );
      }
    } catch {
      setActionFeedback('Could not reach PlatyPi hardware bridge to scan connected adapters.');
    } finally {
      setIsScanning(false);
      window.setTimeout(() => setActionFeedback(''), 5000);
    }
  }, [inventory]);

  const handleWebUsbPair = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (opts: { filters: Array<{ vendorId?: number; productId?: number }> }) => Promise<{
          vendorId: number;
          productId: number;
          productName?: string;
          manufacturerName?: string;
        }>;
      };
    };
    if (!nav.usb || typeof nav.usb.requestDevice !== 'function') {
      setActionFeedback('WebUSB pairing is not supported in this browser (Chrome/Edge/Android supported).');
      window.setTimeout(() => setActionFeedback(''), 4500);
      return;
    }
    try {
      const dev = await nav.usb.requestDevice({ filters: [] });
      const allCatalog = items.map((i) => i.item);
      const classified = classifyWebUsbDevice(dev, allCatalog);
      const { updatedInventory, newlyAddedItems } = mergeDetectedAdaptersIntoInventory(inventory, [
        classified.item,
      ]);
      saveHardwareInventory(updatedInventory);

      const vidHex = dev.vendorId.toString(16).padStart(4, '0');
      const pidHex = dev.productId.toString(16).padStart(4, '0');
      const idStr = `${vidHex}:${pidHex}`;
      const deviceLabel = dev.productName ?? classified.item.name;

      setActionFeedback(
        `Paired ${classified.item.name} [${idStr}] — checking host OS interface and current mode...`
      );

      let finalResult: HardwareAutoSetupResult | null = null;
      let hostProbeOutcome: 'unreachable' | 'not-on-host-bus' = 'unreachable';
      let hostPlatform: string | null = null;

      try {
        const probeResp = await fetch('/api/hardware/auto-setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemId: classified.item.id,
            name: classified.item.name,
            chipset: classified.item.chipset,
            category: classified.item.category,
            requestedMode:
              classified.item.category === 'wifi'
                ? setupStatuses[classified.item.id]?.targetMode ?? 'managed'
                : undefined,
            executeModeSwitch: false,
            confirmedDriverInstall: false,
          }),
        });
        if (probeResp.ok) {
          const probeData = (await probeResp.json()) as Partial<HardwareAutoSetupResult>;
          hostPlatform = typeof probeData.hostPlatform === 'string' ? probeData.hostPlatform : null;
          if (probeData && typeof probeData.itemId === 'string' && probeData.detected) {
            finalResult = probeData as HardwareAutoSetupResult;
          } else {
            hostProbeOutcome = 'not-on-host-bus';
          }
        }
      } catch {
        hostProbeOutcome = 'unreachable';
      }

      const res =
        finalResult ??
        buildWebUsbFallbackSetupResult({
          item: classified.item,
          deviceLabel,
          vidPid: idStr,
          hostProbeOutcome,
          hostPlatform,
          existing: setupStatuses[classified.item.id] ?? null,
        });
      saveHardwareSetupStatus(res);

      setActionFeedback(
        finalResult
          ? finalResult.interfaceName
            ? `Paired & Verified: ${classified.item.name} bound to ${finalResult.interfaceName}${finalResult.currentMode ? ` (${finalResult.currentMode} mode)` : ''}.`
            : finalResult.message
          : newlyAddedItems.length > 0
          ? `${res.message} Added to checklist.`
          : res.message
      );
      window.setTimeout(() => setActionFeedback(''), finalResult ? 5000 : 7500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (!/no device selected|cancelled/i.test(msg)) {
        setActionFeedback('WebUSB pair cancelled or unavailable.');
        window.setTimeout(() => setActionFeedback(''), 3000);
      }
    }
  };

  const handleSwitchMode = async (
    entry: HardwareManagerItemEntry,
    targetMode: HardwareTaskModeId
  ) => {
    setSwitchingModeId(`${entry.item.id}-${targetMode}`);
    setActionFeedback(`Switching ${entry.item.name} into ${targetMode} mode...`);

    try {
      const resp = await fetch('/api/hardware/auto-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: entry.item.id,
          name: entry.item.name,
          chipset: entry.item.chipset,
          category: entry.item.category,
          requestedMode: targetMode,
          executeModeSwitch: true,
          confirmedDriverInstall: false,
        }),
      });
      const data = (await resp.json()) as Partial<HardwareAutoSetupResult> & { error?: string };
      if (resp.ok && data && typeof data.itemId === 'string') {
        const result = data as HardwareAutoSetupResult;
        saveHardwareSetupStatus(result);
        setActionFeedback(result.message);
        window.setTimeout(() => setActionFeedback(''), result.modeApplied ? 4000 : 7000);
      } else {
        const errMsg =
          data?.error ||
          `Could not switch ${entry.item.name} to ${targetMode} mode (HTTP ${resp.status}).`;
        setActionFeedback(errMsg);
        window.setTimeout(() => setActionFeedback(''), 7000);
      }
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : '';
      setActionFeedback(
        detail
          ? `Hardware mode switch failed: ${detail}. Adapter state was not changed.`
          : `Could not reach PlatyPi hardware bridge — ${entry.item.name} mode was not changed.`
      );
      window.setTimeout(() => setActionFeedback(''), 7000);
    } finally {
      setSwitchingModeId(null);
    }
  };

  const handleToggleChecklist = (item: HardwareItemDefinition, isChecked: boolean) => {
    const updatedOwned = { ...inventory.ownedItemIds, [item.id]: isChecked };
    const updatedCategories = { ...inventory.enabledCategories, [item.category]: true };
    const nextInv: SavedHardwareInventoryState = {
      ...inventory,
      enabledCategories: updatedCategories,
      ownedItemIds: updatedOwned,
    };
    saveHardwareInventory(nextInv);
    setActionFeedback(
      isChecked
        ? `Added "${item.name}" to Hardware Checklist.`
        : `Removed "${item.name}" from Hardware Checklist.`
    );
    window.setTimeout(() => setActionFeedback(''), 2500);
  };

  const handleCopyCmd = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmdId(id);
      window.setTimeout(() => setCopiedCmdId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const renderCategoryIcon = (category: HardwareCategoryId) => {
    switch (category) {
      case 'wifi':
        return <Wifi className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />;
      case 'ble':
        return <Bluetooth className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />;
      case 'sdr':
        return <Radio className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />;
      case 'gps':
        return <Compass className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />;
      case 'mcu':
        return <Cpu className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />;
      default:
        return <Layers className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />;
    }
  };

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="PlatyPi Hardware Manager Window"
      data-testid="hardware-manager-window"
      className={`fixed z-[86] flex flex-col bg-[#080D14] border border-[#2A374A] shadow-[0_24px_70px_rgba(0,0,0,0.85)] rounded-xl overflow-hidden transition-all ${
        expanded
          ? 'inset-3 sm:inset-6'
          : 'bottom-3 right-3 left-3 sm:left-auto sm:w-[720px] sm:max-w-[calc(100vw-2rem)] max-h-[600px] h-[82vh]'
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#0F1622] border-b border-[#212C3C] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-md bg-[#162232] border border-[#27384E] text-cyan-400 shrink-0">
            <Usb className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-display font-bold text-white truncate">
                Hardware Manager
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {physicallyConnectedCount} Connected
              </span>
            </div>
            <p className="text-[11px] font-mono text-[#8297AF] truncate">
              Auto-detects plugged adapters, syncs with checklist, and switches task modes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="hw-mgr-scan-bus-btn"
            onClick={handleScanBus}
            disabled={isScanning}
            title="Scan host OS hardware bus"
            className="p-1.5 rounded-md hover:bg-[#1A2536] text-cyan-300 hover:text-white transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Restore size' : 'Expand window'}
            className="p-1.5 rounded-md hover:bg-[#1A2536] text-[#94A3B8] hover:text-white transition-colors"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setHardwareManagerMinimized(true)}
            title="Minimize window"
            className="p-1.5 rounded-md hover:bg-[#1A2536] text-[#94A3B8] hover:text-white transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setHardwareManagerOpen(false)}
            title="Close window"
            className="p-1.5 rounded-md hover:bg-[#1A2536] text-[#94A3B8] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Action / Feedback Banner */}
      {actionFeedback && (
        <div
          data-testid="hw-mgr-feedback-banner"
          className="px-3.5 py-1.5 bg-cyan-950/70 border-b border-cyan-500/40 text-[11px] font-mono text-cyan-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span className="truncate">{actionFeedback}</span>
          <button
            type="button"
            onClick={() => setActionFeedback('')}
            className="text-cyan-400 hover:text-white text-[10px]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Controls & Quick Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B121B] border-b border-[#1E2837] shrink-0 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['present', `Connected (${physicallyConnectedCount})`],
              ['wifi', 'Wi-Fi'],
              ['ble', 'BLE'],
              ['sdr-other', 'SDR & Other'],
            ] as const
          ).map(([fKey, label]) => (
            <button
              key={fKey}
              type="button"
              data-testid={`hw-mgr-filter-${fKey}`}
              onClick={() => setFilter(fKey)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                filter === fKey
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="hw-mgr-pair-webusb-btn"
            onClick={handleWebUsbPair}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#131E2C] border border-[#2A3B4F] text-[11px] font-semibold text-cyan-300 hover:text-white hover:border-cyan-400/50 transition-colors"
          >
            <Usb className="w-3 h-3 text-cyan-400" aria-hidden="true" />
            <span>Pair USB (WebUSB)</span>
          </button>

          {onNavigateToChecklist && (
            <button
              type="button"
              data-testid="hw-mgr-goto-checklist-btn"
              onClick={() => {
                setHardwareManagerOpen(false);
                onNavigateToChecklist();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#131E2C] border border-[#2A3B4F] text-[11px] font-semibold text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
            >
              <span>Hardware Gear Tab →</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Adapter List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0 divide-y divide-[#182332]">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Usb className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
            <p className="text-xs font-semibold text-slate-300">No adapters match this filter</p>
            <p className="text-[11px] text-slate-500">
              Plug in an external Wi-Fi, BLE, or SDR adapter or click &quot;Scan Hardware Bus Now&quot; above.
            </p>
          </div>
        ) : (
          filteredItems.map((entry) => {
            const isSwitching = switchingModeId?.startsWith(`${entry.item.id}-`);
            const isCopied = copiedCmdId === entry.item.id;

            return (
              <div
                key={entry.item.id}
                data-testid={`hw-mgr-card-${entry.item.id}`}
                className={`pt-3 first:pt-0 space-y-2.5 ${
                  entry.isPhysicallyConnected ? 'border-l-2 border-l-emerald-400 pl-3' : 'pl-1'
                }`}
              >
                {/* Title & Connection Status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1 rounded bg-[#101925] border border-[#212E3F] shrink-0">
                      {renderCategoryIcon(entry.item.category)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {entry.item.name}
                        </span>
                        <span className="font-mono text-[10px] text-cyan-300 px-1.5 py-0.2 rounded bg-[#0A121A] border border-[#1E2B3A]">
                          {entry.item.chipset}
                        </span>
                        {entry.interfaceName && (
                          <span className="font-mono text-[10px] text-emerald-300 px-1.5 py-0.2 rounded bg-emerald-950/40 border border-emerald-500/40 inline-flex items-center gap-1">
                            <Terminal className="w-2.5 h-2.5" aria-hidden="true" />
                            {entry.interfaceName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Presence Badge */}
                    {entry.isPhysicallyConnected ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Connected
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                        Not Plugged In
                      </span>
                    )}

                    {/* In-Checklist Toggle */}
                    <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={entry.isInChecklist}
                        onChange={(e) => handleToggleChecklist(entry.item, e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500 w-3.5 h-3.5"
                      />
                      <span className="hidden sm:inline">In Checklist</span>
                    </label>
                  </div>
                </div>

                {/* Mode Switcher Buttons (Monitor / Regular / Promiscuous / etc.) */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 shrink-0">
                    Mode:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.modeOptions.map((opt) => {
                      const isModeActive = opt.isActive;
                      const isThisButtonSwitching =
                        switchingModeId === `${entry.item.id}-${opt.id}`;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`hw-mgr-mode-btn-${entry.item.id}-${opt.id}`}
                          aria-pressed={isModeActive}
                          disabled={!opt.available || isSwitching}
                          onClick={() => void handleSwitchMode(entry, opt.id)}
                          title={
                            opt.available
                              ? `${opt.label}: ${opt.description}`
                              : opt.unavailableReason || 'Mode not available on this chipset or host OS'
                          }
                          className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-all inline-flex items-center gap-1.5 ${
                            !opt.available
                              ? 'bg-[#0B0F15] border-[#1D2531] text-slate-600 cursor-not-allowed line-through'
                              : isModeActive
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.35)]'
                              : 'bg-[#111A26] border-[#253549] text-slate-300 hover:text-white hover:border-cyan-400/50'
                          }`}
                        >
                          {isThisButtonSwitching ? (
                            <Loader2 className="w-3 h-3 animate-spin text-cyan-400" aria-hidden="true" />
                          ) : isModeActive ? (
                            <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          ) : null}
                          <span>{opt.shortLabel}</span>
                          {!opt.available && (
                            <span className="text-[9px] uppercase font-mono text-slate-500">
                              (N/A)
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <span className="ml-auto text-[10px] font-mono text-cyan-400/90 truncate">
                    {entry.currentMode
                      ? `Active: ${entry.currentMode}`
                      : entry.isPhysicallyConnected
                      ? 'Active: unknown'
                      : 'Not connected'}
                  </span>
                </div>

                {entry.isPhysicallyConnected &&
                  entry.result &&
                  entry.result.modeApplied === false &&
                  entry.result.targetMode &&
                  entry.currentMode !== entry.result.targetMode &&
                  entry.result.message && (
                    <p className="text-[10px] text-amber-300/90 leading-snug">
                      {entry.result.message}
                    </p>
                  )}

                {/* Unavailable Mode Explanations / Tooltips */}
                {entry.modeOptions.some((m) => !m.available && m.unavailableReason) && (
                  <p className="text-[10px] text-slate-400 italic">
                    ℹ{' '}
                    {
                      entry.modeOptions.find((m) => !m.available && m.unavailableReason)
                        ?.unavailableReason
                    }
                  </p>
                )}

                {/* Missing Driver Alert Row */}
                {entry.driverStatus === 'missing' && (
                  <div className="rounded-lg border border-amber-500/50 bg-amber-950/30 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-amber-200">
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Kernel Driver Missing:</strong> Adapter detected on bus but needs driver package.
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isSafeHttpUrl(entry.officialDriverUrl) && (
                        <a
                          href={entry.officialDriverUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101722] border border-amber-500/40 text-amber-300 hover:text-amber-100 text-[11px] font-semibold"
                        >
                          <span>Official Driver Download</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                      {onNavigateToDrivers && (
                        <button
                          type="button"
                          onClick={() => {
                            setHardwareManagerOpen(false);
                            onNavigateToDrivers();
                          }}
                          className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold"
                        >
                          Resolve in Driver Manager →
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* CLI Preview & Download Script Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1">
                  <div className="flex items-center gap-1 min-w-0 max-w-full">
                    <span className="text-slate-500 select-none">$</span>
                    <span className="text-slate-300 truncate">
                      {entry.result?.modeCommandPreview || entry.profile.availableModes[0]?.cliPreview}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`hw-mgr-copy-cmd-${entry.item.id}`}
                      onClick={() =>
                        void handleCopyCmd(
                          entry.item.id,
                          entry.result?.modeCommandPreview ||
                            entry.profile.availableModes[0]?.cliPreview ||
                            ''
                        )
                      }
                      className="px-2 py-0.5 rounded bg-[#101722] border border-[#202C3C] text-[10px] text-slate-300 hover:text-white inline-flex items-center gap-1"
                    >
                      {isCopied ? (
                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-2.5 h-2.5 text-cyan-400" aria-hidden="true" />
                      )}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>

                    {entry.item.category === 'wifi' && (
                      <>
                        <button
                          type="button"
                          data-testid={`hw-mgr-packets-btn-${entry.item.id}`}
                          onClick={() =>
                            openPacketViewerWindow({
                              interfaceName: entry.interfaceName,
                              adapterLabel: entry.item.name,
                              currentMode: entry.currentMode,
                            })
                          }
                          className="px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/40 text-[10px] font-semibold text-emerald-200 hover:text-white hover:border-emerald-400/70 inline-flex items-center gap-1"
                        >
                          <Activity className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>Packets</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`hw-mgr-deauth-btn-${entry.item.id}`}
                          onClick={() =>
                            openDeauthMonitorWindow({
                              interfaceName: entry.interfaceName,
                              adapterLabel: entry.item.name,
                              currentMode: entry.currentMode,
                            })
                          }
                          className="px-2 py-0.5 rounded bg-rose-950/40 border border-rose-500/40 text-[10px] font-semibold text-rose-200 hover:text-white hover:border-rose-400/70 inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>Deauth</span>
                        </button>
                      </>
                    )}

                    {entry.result?.setupScriptContent && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            entry.result!.setupScriptContent,
                            entry.result!.setupScriptFilename,
                            'text/x-shellscript;charset=utf-8'
                          )
                        }
                        className="px-2 py-0.5 rounded bg-[#101722] border border-[#202C3C] text-[10px] text-cyan-300 hover:text-white inline-flex items-center gap-1"
                      >
                        <Download className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>.sh</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
