/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Usb,
  XCircle,
} from 'lucide-react';
import {
  isModeAvailableForProfile,
  resolveSetupProfileForItem,
  type HardwareAutoSetupResult,
  type HardwareTaskModeId,
} from '../utils/hardwareAutoSetupEngine';
import type { HardwareItemDefinition } from '../utils/hardwareInventoryEngine';
import { downloadTextFile } from '../utils/browserDownload';
import { openPacketViewerWindow } from '../utils/packetViewerEngine';

interface HardwareAutoSetupCardProps {
  item: HardwareItemDefinition;
  result: HardwareAutoSetupResult | null;
  isLoading: boolean;
  onRunSetup: (opts: {
    requestedMode?: HardwareTaskModeId;
    confirmedDriverInstall?: boolean;
    executeModeSwitch?: boolean;
  }) => void;
  onWebUsbMatched: (deviceLabel: string, matched: boolean) => void;
  onReferToDrivers?: (driverId?: string) => void;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const HardwareAutoSetupCard: React.FC<HardwareAutoSetupCardProps> = ({
  item,
  result,
  isLoading,
  onRunSetup,
  onWebUsbMatched,
  onReferToDrivers,
}) => {
  const profile = resolveSetupProfileForItem(item);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [dismissedDriverPrompt, setDismissedDriverPrompt] = useState(false);
  const [webUsbMessage, setWebUsbMessage] = useState<string>('');

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleWebUsbScan = async () => {
    const nav = navigator as Navigator & {
      usb?: {
        requestDevice: (opts: { filters: Array<{ vendorId?: number; productId?: number }> }) => Promise<{
          vendorId: number;
          productId: number;
          productName?: string;
        }>;
      };
    };
    if (!nav.usb || typeof nav.usb.requestDevice !== 'function') {
      setWebUsbMessage('Device not found — WebUSB is not supported in this browser.');
      return;
    }
    try {
      const filters = profile.usbIds
        .map((pair) => {
          const [vid, pid] = pair.split(':');
          const v = Number.parseInt(vid, 16);
          const p = Number.parseInt(pid, 16);
          return Number.isFinite(v) && Number.isFinite(p) ? { vendorId: v, productId: p } : null;
        })
        .filter((f): f is { vendorId: number; productId: number } => f !== null);

      const dev = await nav.usb.requestDevice({ filters });
      const vidHex = dev.vendorId.toString(16).padStart(4, '0');
      const pidHex = dev.productId.toString(16).padStart(4, '0');
      const idStr = `${vidHex}:${pidHex}`;
      const matched =
        profile.usbIds.length === 0 ||
        profile.usbIds.some((id) => id.toLowerCase() === idStr.toLowerCase());

      if (matched) {
        const label = `${dev.productName ?? profile.chipset} (${idStr})`;
        setWebUsbMessage(`Device found via WebUSB: ${label}`);
        onWebUsbMatched(label, true);
      } else {
        setWebUsbMessage(`Device not found — selected USB device (${idStr}) does not match ${profile.chipset}.`);
        onWebUsbMatched(idStr, false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/no device selected|cancelled/i.test(msg)) {
        setWebUsbMessage('Device not found — no matching USB device selected.');
      } else {
        setWebUsbMessage('Device not found — WebUSB scan unavailable on this screen.');
      }
    }
  };

  const statusBadge = (() => {
    if (isLoading) {
      return {
        label: 'Detecting on OS...',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
        icon: <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />,
      };
    }
    if (!result) {
      return {
        label: 'Checking...',
        className: 'bg-slate-800 text-slate-300 border-slate-700',
        icon: <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    }
    if (result.detected && result.modeApplied) {
      return {
        label: 'Device Connected',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    }
    if (result.detected && result.needsDriverConfirmation) {
      return {
        label: 'Device Found · Driver Missing',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    }
    if (result.detected) {
      return {
        label: 'Device Found',
        className: 'bg-amber-500/15 text-amber-200 border-amber-500/40',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    }
    return {
      label: 'Device Not Found',
      className: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    };
  })();

  const requestedModeId = result?.targetMode ?? profile.defaultMode;
  const normalizedCurrentMode = result?.currentMode?.trim().toLowerCase() ?? '';
  const showDriverConfirm =
    Boolean(result?.needsDriverConfirmation) &&
    Boolean(result?.driverInstallPlan) &&
    !dismissedDriverPrompt;

  return (
    <div
      data-testid={`hw-auto-setup-card-${item.id}`}
      className="mt-2 rounded-lg border border-[#243243] bg-[#080C12] p-3 space-y-2.5 text-xs min-w-0 overflow-hidden"
    >
      {/* Top Status & Re-Scan Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div
          data-testid={`hw-detection-badge-${item.id}`}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${statusBadge.className}`}
        >
          {statusBadge.icon}
          <span>{statusBadge.label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid={`hw-rescan-btn-${item.id}`}
            disabled={isLoading}
            onClick={() => {
              setDismissedDriverPrompt(false);
              setWebUsbMessage('');
              onRunSetup({ requestedMode: requestedModeId, executeModeSwitch: false });
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-md bg-[#121A24] border border-[#2A384A] text-[11px] font-semibold text-slate-200 hover:border-cyan-400/60 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-Scan</span>
          </button>

          {profile.usbIds.length > 0 && (
            <button
              type="button"
              data-testid={`hw-webusb-btn-${item.id}`}
              onClick={handleWebUsbScan}
              className="min-h-[36px] px-2.5 py-1 rounded-md bg-[#121A24] border border-[#2A384A] text-[11px] font-semibold text-cyan-200 hover:border-cyan-400/60 inline-flex items-center gap-1.5"
            >
              <Usb className="w-3 h-3" aria-hidden="true" />
              <span>WebUSB</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Honest Status Message */}
      <p
        data-testid={`hw-detection-message-${item.id}`}
        className={`text-[11px] leading-relaxed ${
          result?.detected ? 'text-slate-200' : 'text-rose-200/90'
        }`}
      >
        {isLoading
          ? `Scanning host OS buses for ${item.chipset} and checking drivers...`
          : result
          ? result.message
          : `Queued OS detection scan for ${item.chipset}...`}
      </p>

      {webUsbMessage && (
        <p className="text-[11px] font-mono text-cyan-300 break-words">{webUsbMessage}</p>
      )}

      {/* Target Task Mode Selector */}
      {profile.availableModes.length > 1 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wide">
              Task Mode
            </span>
            <span className="text-[10px] font-mono text-cyan-300/90">
              {normalizedCurrentMode
                ? `Active: ${result?.currentMode}`
                : result?.detected
                ? 'Active: unknown'
                : 'Not connected'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.availableModes.map((modeOpt) => {
              const isActive = Boolean(
                normalizedCurrentMode &&
                  (normalizedCurrentMode === modeOpt.id ||
                    (modeOpt.id === 'managed' && normalizedCurrentMode === 'regular'))
              );
              const isPendingTarget =
                !isActive &&
                Boolean(result?.detected) &&
                result?.modeApplied === false &&
                Boolean(result?.steps?.some((s) => s.id === 'mode' && (s.status === 'error' || s.status === 'warn'))) &&
                requestedModeId === modeOpt.id;
              const availability = isModeAvailableForProfile(
                profile,
                modeOpt.id,
                result?.hostPlatform
              );
              return (
                <button
                  key={modeOpt.id}
                  type="button"
                  data-testid={`hw-mode-btn-${item.id}-${modeOpt.id}`}
                  aria-pressed={isActive}
                  disabled={isLoading || !availability.available}
                  onClick={() => onRunSetup({ requestedMode: modeOpt.id, executeModeSwitch: true })}
                  title={
                    availability.available
                      ? modeOpt.description
                      : availability.reason || 'Mode unavailable on this hardware or host OS'
                  }
                  className={`min-h-[36px] px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                    !availability.available
                      ? 'bg-[#0A0E14] border-[#1D2530] text-slate-600 cursor-not-allowed line-through'
                      : isActive
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : isPendingTarget
                      ? 'bg-amber-500/15 border-amber-400/60 border-dashed text-amber-200'
                      : 'bg-[#0E141C] border-[#24303F] text-slate-400 hover:text-white'
                  }`}
                >
                  {modeOpt.shortLabel}
                  {!availability.available && (
                    <span className="text-[9px] uppercase font-mono ml-1 text-slate-500">
                      (N/A)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Missing Driver Confirmation Prompt (NEVER installs without user confirmation) */}
      {showDriverConfirm && result?.driverInstallPlan && (
        <div
          data-testid={`hw-driver-confirm-${item.id}`}
          className="rounded-lg border border-amber-500/50 bg-amber-950/25 p-3 space-y-2.5"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                Missing Driver Found — Confirm Auto-Install
              </p>
              <p className="text-[11px] text-amber-100/90 leading-relaxed">
                <strong>{result.driverInstallPlan.driverName}</strong> ({result.driverInstallPlan.chipset})
                {result.driverInstallPlan.missingPackages.length > 0 && (
                  <> · Missing packages: <code className="font-mono">{result.driverInstallPlan.missingPackages.join(', ')}</code></>
                )}
                {result.driverInstallPlan.missingModules.length > 0 && (
                  <> · Missing kernel modules: <code className="font-mono">{result.driverInstallPlan.missingModules.join(', ')}</code></>
                )}
              </p>
              <code className="block rounded bg-[#06090D] border border-amber-500/20 px-2 py-1.5 text-[10px] font-mono text-amber-200 overflow-x-auto whitespace-pre-wrap break-words">
                {result.driverInstallPlan.installCommandSummary}
              </code>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid={`hw-confirm-install-btn-${item.id}`}
              disabled={isLoading}
              onClick={() =>
                onRunSetup({
                  requestedMode: requestedModeId,
                  confirmedDriverInstall: true,
                  executeModeSwitch: true,
                })
              }
              className="min-h-[40px] px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold transition-colors disabled:opacity-50"
            >
              Confirm &amp; Install Driver
            </button>
            <button
              type="button"
              onClick={() => setDismissedDriverPrompt(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-md border border-[#334155] bg-[#0E141C] text-slate-300 hover:text-white text-[11px] font-semibold"
            >
              Keep Script Only
            </button>
            {onReferToDrivers && (
              <button
                type="button"
                data-testid={`hw-refer-drivers-btn-${item.id}`}
                onClick={() => onReferToDrivers(result.driverInstallPlan?.driverId ?? profile.driverId ?? undefined)}
                className="min-h-[40px] px-3 py-1.5 rounded-md border border-cyan-500/50 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-200 text-[11px] font-semibold flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Refer to Driver Manager
              </button>
            )}
            {isSafeHttpUrl(result.driverInstallPlan.officialUrl) && (
              <a
                href={result.driverInstallPlan.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 underline underline-offset-2 ml-auto"
              >
                <span>Source</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Step-by-Step Verification Trace */}
      {result && result.steps.length > 0 && (
        <ul className="space-y-1 border-t border-[#1A2431] pt-2">
          {result.steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2 text-[11px] min-w-0">
              <span
                className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                  step.status === 'ok'
                    ? 'bg-emerald-400'
                    : step.status === 'error'
                    ? 'bg-rose-400'
                    : step.status === 'warn'
                    ? 'bg-amber-400'
                    : 'bg-slate-600'
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words text-slate-300">
                <strong className="text-slate-200">{step.label}:</strong> {step.detail}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Actionable Script & Mode Command Bar */}
      {result && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1A2431]">
          <button
            type="button"
            data-testid={`hw-copy-mode-cmd-${item.id}`}
            onClick={() => handleCopyCommand(result.modeCommandPreview)}
            className="min-h-[36px] px-2.5 py-1 rounded-md bg-[#111822] border border-[#263344] text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5"
          >
            {copiedCmd ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3 h-3 text-cyan-300" aria-hidden="true" />
            )}
            <span>{copiedCmd ? 'Copied Cmd' : 'Copy Mode Cmd'}</span>
          </button>

          <button
            type="button"
            data-testid={`hw-download-setup-script-${item.id}`}
            onClick={() =>
              downloadTextFile(
                result.setupScriptContent,
                result.setupScriptFilename,
                'text/x-shellscript;charset=utf-8'
              )
            }
            className="min-h-[36px] px-2.5 py-1 rounded-md bg-[#111822] border border-[#263344] text-[11px] font-medium text-cyan-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>Setup Script (.sh)</span>
          </button>

          {item.category === 'wifi' && (
            <button
              type="button"
              data-testid={`hw-open-packets-btn-${item.id}`}
              onClick={() =>
                openPacketViewerWindow({
                  interfaceName: result.interfaceName,
                  adapterLabel: item.name,
                  currentMode: result.currentMode,
                })
              }
              className="min-h-[36px] px-2.5 py-1 rounded-md bg-emerald-950/40 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/50 hover:border-emerald-400/60 inline-flex items-center gap-1.5"
            >
              <Activity className="w-3 h-3 text-emerald-300" aria-hidden="true" />
              <span>Packets (.pcap)</span>
            </button>
          )}

          {result.interfaceName && (
            <span className="ml-auto font-mono text-[10px] text-teal-300 inline-flex items-center gap-1">
              <Terminal className="w-3 h-3" aria-hidden="true" />
              {result.interfaceName}
              {result.currentMode ? ` · ${result.currentMode}` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
