/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { CheckSquare, FolderOpen, RefreshCw, Settings2, X } from 'lucide-react';
import type { ExportFormatSelection } from '../data/seedData';
import {
  createAllPentestFormatsSelection,
  PENTEST_EXPORT_FORMAT_CATALOG,
} from '../utils/capturesFolderEngine';
import type { CapturesFolderStats } from '../utils/capturesStoreServer';

export interface CaptureExportSettingsModalProps {
  open: boolean;
  onClose: () => void;
  autoExportOnCapture: boolean;
  onToggleAutoExport: (checked: boolean) => void;
  formats: ExportFormatSelection;
  onUpdateFormats: (updater: (prev: ExportFormatSelection) => ExportFormatSelection) => void;
  onApplyAndReexportAll?: () => Promise<void> | void;
  reexporting?: boolean;
  folderPath?: string;
  folderStats?: CapturesFolderStats | null;
  statusMessage?: string;
}

export const CaptureExportSettingsModal: React.FC<CaptureExportSettingsModalProps> = ({
  open,
  onClose,
  autoExportOnCapture,
  onToggleAutoExport,
  formats,
  onUpdateFormats,
  onApplyAndReexportAll,
  reexporting = false,
  folderPath = './captures',
  folderStats,
  statusMessage,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const checkedCount = PENTEST_EXPORT_FORMAT_CATALOG.filter((spec) =>
    Boolean(formats[spec.id])
  ).length;
  const allSelected = checkedCount === PENTEST_EXPORT_FORMAT_CATALOG.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="capture-export-settings-title"
        data-testid="capture-export-settings-modal"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[#2A3748] bg-[#0F151D] text-[#EDF2F7] overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#222D3A] bg-[#0B0F14] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[#14B8A6]">
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Platygotchi Captures &amp; Simultaneous Export Settings</span>
            </div>
            <h2
              id="capture-export-settings-title"
              className="text-base sm:text-lg font-display font-bold text-[#F8FAFC] mt-0.5"
            >
              Dedicated captures/ Storage &amp; Multi-Format Pentest Export Menu
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            data-testid="capture-settings-close-btn"
            onClick={onClose}
            aria-label="Close capture export settings"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[#24303D] bg-[#11161D] text-[#CBD5E1] hover:text-white hover:bg-[#1B2430]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Dedicated captures/ Folder Status Strip */}
          <div className="rounded-lg border border-[#24303D] bg-[#0B0F14] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-2 font-mono text-[#14B8A6] font-semibold">
                <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{folderPath}</span>
              </div>
              <p className="text-[#9FB0C3]">
                Packets, handshakes, and wireless surveys route into{' '}
                <code className="font-mono text-[#CBD5E1]">handshakes/</code>,{' '}
                <code className="font-mono text-[#CBD5E1]">wifi/</code>,{' '}
                <code className="font-mono text-[#CBD5E1]">ble/</code>, and{' '}
                <code className="font-mono text-[#CBD5E1]">wireless/</code>.
              </p>
            </div>
            {folderStats && (
              <div className="font-mono text-[11px] text-[#CBD5E1] tabular-nums shrink-0 sm:text-right">
                <div>{folderStats.totalCaptures} captures · {folderStats.totalExportFiles} files</div>
                <div className="text-[#8A9DB2]">
                  HS {folderStats.subfolders.handshakes} · Wi-Fi {folderStats.subfolders.wifi} · BLE {folderStats.subfolders.ble} · Wireless {folderStats.subfolders.wireless}
                </div>
              </div>
            )}
          </div>

          {/* Auto-export toggle */}
          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-[#14B8A6]/45 bg-[#14B8A6]/10 cursor-pointer text-xs">
            <input
              type="checkbox"
              data-testid="settings-modal-auto-export-checkbox"
              checked={autoExportOnCapture}
              onChange={(e) => onToggleAutoExport(e.target.checked)}
              className="mt-0.5 rounded border-[#334155] accent-[#14B8A6]"
            />
            <span className="text-[#E2E8F0] leading-relaxed">
              <strong className="text-[#2DD4BF]">Auto-export simultaneously on every capture or handshake:</strong>{' '}
              Whenever Platygotchi captures packets, EAPOL handshakes, or wireless data, automatically save and export every checked format below into{' '}
              <code className="font-mono text-[#CBD5E1]">captures/</code>.
            </span>
          </label>

          {/* Simultaneous Format Checkboxes */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#F8FAFC]">
                  Simultaneous Pentest Export Formats ({checkedCount} of {PENTEST_EXPORT_FORMAT_CATALOG.length} selected)
                </h3>
                <p className="text-xs text-[#8A9DB2]">
                  Check any combination below to write and download all selected formats together.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-modal-select-all-btn"
                  onClick={() =>
                    onUpdateFormats(() => createAllPentestFormatsSelection(!allSelected))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] whitespace-nowrap shrink-0"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  {allSelected ? 'Uncheck All' : 'Select All Popular Formats'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PENTEST_EXPORT_FORMAT_CATALOG.map((spec) => {
                const isChecked = Boolean(formats[spec.id]);
                return (
                  <label
                    key={spec.id}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      isChecked
                        ? 'border-[#14B8A6]/60 bg-[#0D1A1D]'
                        : 'border-[#24303D] bg-[#0B0F14] hover:border-[#36475A]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      data-testid={`settings-format-checkbox-${spec.id}`}
                      checked={isChecked}
                      onChange={(e) =>
                        onUpdateFormats((prev) => ({
                          ...prev,
                          [spec.id]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-[#334155] accent-[#E65C2E]"
                    />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-xs font-semibold text-[#F8FAFC]">
                        {spec.label}
                      </span>
                      <span className="block text-[11px] font-mono text-[#14B8A6]">
                        {spec.suite}
                      </span>
                      <span className="block text-[11px] text-[#8A9DB2] leading-snug">
                        {spec.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            <p className="text-[11px] text-[#8A9DB2]">
              Credential-cracking converters (Hashcat 22000 / hcxpcapngtool / John) remain disabled; all packet, handshake, Kismet, WiGLE, JSON, CSV, and Markdown report formats export cleanly in parallel.
            </p>
          </div>

          {statusMessage && (
            <p role="status" className="text-xs text-[#14B8A6] font-medium">
              {statusMessage}
            </p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-[#222D3A] bg-[#0B0F14] flex flex-wrap items-center justify-end gap-2.5">
          {onApplyAndReexportAll && (
            <button
              type="button"
              disabled={reexporting || checkedCount === 0}
              data-testid="settings-modal-apply-all-btn"
              onClick={() => void onApplyAndReexportAll()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-45 text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reexporting ? 'animate-spin' : ''}`} aria-hidden="true" />
              {reexporting ? 'Exporting All...' : 'Apply & Export All Existing Captures'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
