import React, { useState } from 'react';
import {
  Download,
  Package,
  Smartphone,
  Watch,
  Wifi,
} from 'lucide-react';
import type {
  CompanionId,
  EvolutionStageNumber,
} from '../data/seedData';
import type {
  CareActionType,
  CompanionVitals,
} from '../utils/tamagotchiEngine';
import {
  downloadFromEndpoint,
  formatDownloadSize,
} from '../utils/browserDownload';
import {
  DEFAULT_WATCH_APK_FILENAME,
  GALAXY_WATCH_COMPATIBILITY_MATRIX,
  getWatchArchitectureSummary,
} from '../utils/watchHostEngine';
import type { GotchiSyncDeviceSource } from '../utils/gotchiEvolutionSyncEngine';
import { GalaxyWatchModeView } from './GalaxyWatchModeView';

export interface AndroidAndWatchOsPanelProps {
  versionName: string;
  phoneLinkMode: 'standalone-wifi' | 'linked-pi5-ssh';
  onOpenPi5SshLinkPopup: (simulateOnline?: boolean) => void;
  onMarkBackupDone?: (message: string) => void;
  activeCompanion: CompanionId;
  companionXp: Record<CompanionId, number>;
  unlockedStages: Record<CompanionId, EvolutionStageNumber>;
  vitals: Record<CompanionId, CompanionVitals>;
  cooldowns: Record<string, number>;
  onSelectCompanion: (companionId: CompanionId) => void;
  onCareAction?: (
    companionId: CompanionId,
    action: CareActionType
  ) => { allowed: boolean; message: string };
  onAwardWatchXp?: (companionId: CompanionId, amount: number, reason: string) => void;
  onOpenWatchMode?: () => void;
  syncStatus?: {
    syncing: boolean;
    lastSyncedAt: string | null;
    lastSource: GotchiSyncDeviceSource;
    lastDeviceLabel: string;
    lastMessage: string;
  };
  onTriggerEvolutionSync?: () => void;
}

export const AndroidAndWatchOsPanel: React.FC<AndroidAndWatchOsPanelProps> = ({
  versionName,
  phoneLinkMode,
  onOpenPi5SshLinkPopup,
  onMarkBackupDone,
  activeCompanion,
  companionXp,
  unlockedStages,
  vitals,
  cooldowns,
  onSelectCompanion,
  onCareAction,
  onAwardWatchXp,
  onOpenWatchMode,
  syncStatus,
  onTriggerEvolutionSync,
}) => {
  const [phoneBusy, setPhoneBusy] = useState<string | null>(null);
  const [phoneStatus, setPhoneStatus] = useState<string>('');
  const [phoneReady, setPhoneReady] = useState<{
    filename: string;
    objectUrl: string;
    zipFallbackObjectUrl?: string | null;
    zipFallbackFilename?: string | null;
  } | null>(null);
  const [watchBusy, setWatchBusy] = useState<string | null>(null);
  const [watchStatus, setWatchStatus] = useState<string>('');
  const [watchReady, setWatchReady] = useState<{
    filename: string;
    objectUrl: string;
    zipFallbackObjectUrl?: string | null;
    zipFallbackFilename?: string | null;
  } | null>(null);

  const handlePhoneDownload = async (
    key: string,
    endpoint: string,
    filename: string
  ) => {
    setPhoneBusy(key);
    setPhoneReady(null);
    setPhoneStatus(`Packaging ${filename}...`);
    const res = await downloadFromEndpoint(endpoint, filename, {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setPhoneStatus(
          `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setPhoneBusy(null);
    if (res.ok) {
      const sz = formatDownloadSize(res.bytes);
      const msg = `Verified signed Android package ${res.filename}${sz ? ` (${sz})` : ''}.`;
      setPhoneStatus(msg);
      setPhoneReady({
        filename: res.filename,
        objectUrl: res.objectUrl,
        zipFallbackObjectUrl: res.zipFallbackObjectUrl,
        zipFallbackFilename: res.zipFallbackFilename,
      });
      onMarkBackupDone?.(msg);
    } else {
      setPhoneStatus(res.error);
    }
  };

  const handleWatchDownload = async (
    key: string,
    endpoint: string,
    filename: string
  ) => {
    setWatchBusy(key);
    setWatchReady(null);
    setWatchStatus(`Packaging ${filename}...`);
    const res = await downloadFromEndpoint(endpoint, filename, {
      onProgress: ({ loadedBytes, totalBytes, percent }) => {
        setWatchStatus(
          `Downloading ${filename}: ${formatDownloadSize(loadedBytes)} / ${formatDownloadSize(totalBytes)} (${percent}%)...`
        );
      },
    });
    setWatchBusy(null);
    if (res.ok) {
      const sz = formatDownloadSize(res.bytes);
      const msg = `Verified signed Galaxy Watch package ${res.filename}${sz ? ` (${sz})` : ''}.`;
      setWatchStatus(msg);
      setWatchReady({
        filename: res.filename,
        objectUrl: res.objectUrl,
        zipFallbackObjectUrl: res.zipFallbackObjectUrl,
        zipFallbackFilename: res.zipFallbackFilename,
      });
      onMarkBackupDone?.(msg);
    } else {
      setWatchStatus(res.error);
    }
  };

  return (
    <div data-testid="android-watch-os-panel" className="space-y-6">
      {/* Dual Side-by-Side APK Cards: Android Phone APK + Galaxy Watch Wear OS APK */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Android Phone APK Card */}
        <section
          data-testid="android-phone-apk-card"
          className="flex flex-col justify-between space-y-4 rounded-xl border border-white/10 bg-[#0B0F14]/90 p-5"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-emerald-300">
                <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Android 10+ · Phone &amp; Tablet</span>
              </span>
              <span className="font-mono text-xs text-zinc-400">v{versionName}</span>
            </div>
            <h3 className="text-lg font-semibold text-white">
              Android Phone App (PlatyPi.apk)
            </h3>
            <p className="text-xs leading-relaxed text-zinc-400">
              Self-contained signed APK with standalone offline web runtime, phone Wi-Fi/cellular API switching, USB-C OTG detection, NetHunter tooling, and automatic pairing to a Galaxy Watch port 3000 host, Pi 5, or desktop.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={phoneBusy !== null}
              data-testid="os-tab-download-android-apk"
              onClick={() =>
                void handlePhoneDownload(
                  'apk',
                  '/api/android-apk?mode=offline-static',
                  'PlatyPi.apk'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{phoneBusy === 'apk' ? 'Packaging...' : 'Download PlatyPi.apk'}</span>
            </button>

            <button
              type="button"
              disabled={phoneBusy !== null}
              data-testid="os-tab-download-android-online-apk"
              onClick={() =>
                void handlePhoneDownload(
                  'online-apk',
                  '/api/android-apk?mode=hosted',
                  'PlatyPi-Online.apk'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50"
            >
              <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{phoneBusy === 'online-apk' ? 'Packaging...' : 'PlatyPi-Online.apk'}</span>
            </button>

            <button
              type="button"
              disabled={phoneBusy !== null}
              data-testid="os-tab-download-android-apk-zip"
              onClick={() =>
                void handlePhoneDownload(
                  'apk-zip',
                  '/api/android-apk?mode=offline-static&wrap=zip',
                  'PlatyPi-APK.zip'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#11161D] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/30 disabled:opacity-50"
            >
              <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{phoneBusy === 'apk-zip' ? 'Zipping...' : 'Save PlatyPi-APK.zip'}</span>
            </button>

            <button
              type="button"
              disabled={phoneBusy !== null}
              data-testid="os-tab-download-android-kit"
              onClick={() =>
                void handlePhoneDownload(
                  'kit',
                  '/api/android-apk-kit?mode=offline-static',
                  'PlatyPi-Android-APK-Kit.zip'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#080B10] px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/30 disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{phoneBusy === 'kit' ? 'Packaging Kit...' : 'Android Studio Kit (.zip)'}</span>
            </button>

            <button
              type="button"
              data-testid="os-tab-open-phone-link"
              onClick={() => onOpenPi5SshLinkPopup(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3.5 py-2 text-xs font-semibold text-teal-200 transition-colors hover:bg-teal-500/20"
            >
              <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {phoneLinkMode === 'linked-pi5-ssh'
                  ? 'Manage Host Link'
                  : 'Phone Pairing & SSH Link'}
              </span>
            </button>
          </div>

          {phoneStatus && (
            <div
              role="status"
              data-testid="android-phone-download-status"
              className="rounded-lg border border-white/10 bg-[#080B10] px-3 py-2.5 space-y-2"
            >
              <p className="font-mono text-xs text-emerald-300">{phoneStatus}</p>
              {phoneReady && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={phoneReady.objectUrl}
                    download={phoneReady.filename}
                    data-testid="android-phone-inline-save-link"
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Save {phoneReady.filename}</span>
                  </a>
                  {phoneReady.zipFallbackObjectUrl && phoneReady.zipFallbackFilename && (
                    <a
                      href={phoneReady.zipFallbackObjectUrl}
                      download={phoneReady.zipFallbackFilename}
                      data-testid="android-phone-inline-save-zip"
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-950/70 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors whitespace-nowrap"
                    >
                      <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Save as .zip</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Samsung Galaxy Watch Wear OS APK Card */}
        <section
          data-testid="galaxy-watch-apk-card"
          className="flex flex-col justify-between space-y-4 rounded-xl border border-teal-500/35 bg-[#0B0F14]/90 p-5"
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#5EEAD4]">
                <Watch className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Wear OS 3 – 6+ · Watch 4 to Newest</span>
              </span>
              <span className="font-mono text-xs text-zinc-400">Host :3000</span>
            </div>
            <h3 className="text-lg font-semibold text-white">
              Wearable App ({DEFAULT_WATCH_APK_FILENAME})
            </h3>
            <p className="text-xs leading-relaxed text-zinc-400">
              Standalone Wear OS APK with an embedded port 3000 HTTP server so your mobile phone connects with full PlatyPi capabilities—plus Gotchi switcher, tactile Pet, Snack &amp; Train wrist controls, and AI Agent Q&amp;A.
            </p>
            {(() => {
              const arch = getWatchArchitectureSummary();
              return (
                <div
                  data-testid="galaxy-watch-compat-summary"
                  className="rounded-lg border border-white/10 bg-[#080B10] px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[11px]">
                    <span className="text-[#5EEAD4]">{arch.label}</span>
                    <span className="text-zinc-300">{arch.sdkRange}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Zero native <span className="font-mono text-zinc-300">.so</span> libs — runs natively on both 32-bit Galaxy Watch user-space and 64-bit targets. Source kit includes dual ABI filters and 16 KB page alignment.
                  </p>
                  <details className="mt-2 group">
                    <summary className="cursor-pointer select-none font-mono text-[11px] text-zinc-300 hover:text-white">
                      Compatibility matrix (Watch 4 → Watch 8 / Ultra+)
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full border-collapse text-left font-mono text-[10.5px]">
                        <thead>
                          <tr className="border-b border-white/10 text-zinc-500">
                            <th className="py-1 pr-2 font-medium">Model</th>
                            <th className="py-1 pr-2 font-medium">Wear OS</th>
                            <th className="py-1 pr-2 font-medium">API</th>
                            <th className="py-1 font-medium">ABI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-zinc-300">
                          {GALAXY_WATCH_COMPATIBILITY_MATRIX.map((row) => (
                            <tr key={row.generation}>
                              <td className="py-1 pr-2 whitespace-nowrap text-zinc-200">{row.generation}</td>
                              <td className="py-1 pr-2 whitespace-nowrap">{row.osRange}</td>
                              <td className="py-1 pr-2 whitespace-nowrap">{row.apiRange}</td>
                              <td className="py-1 whitespace-nowrap text-[#5EEAD4]">{row.userspaceAbi}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </div>
              );
            })()}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={watchBusy !== null}
              data-testid="os-tab-download-watch-apk"
              onClick={() =>
                void handleWatchDownload(
                  'watch-apk',
                  '/api/watch-apk',
                  DEFAULT_WATCH_APK_FILENAME
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#042F2E] transition-colors hover:bg-[#0D9488] disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {watchBusy === 'watch-apk'
                  ? 'Packaging...'
                  : `Download ${DEFAULT_WATCH_APK_FILENAME}`}
              </span>
            </button>

            <button
              type="button"
              disabled={watchBusy !== null}
              data-testid="os-tab-download-watch-apk-zip"
              onClick={() =>
                void handleWatchDownload(
                  'watch-zip',
                  '/api/watch-apk?wrap=zip',
                  'PlatyPi-GalaxyWatch-APK.zip'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#11161D] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/30 disabled:opacity-50"
            >
              <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {watchBusy === 'watch-zip' ? 'Zipping...' : 'Save Watch APK (.zip)'}
              </span>
            </button>

            <button
              type="button"
              disabled={watchBusy !== null}
              data-testid="os-tab-download-watch-kit"
              onClick={() =>
                void handleWatchDownload(
                  'watch-kit',
                  '/api/watch-apk-kit',
                  'PlatyPi-GalaxyWatch-Source-Kit.zip'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#080B10] px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/30 disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {watchBusy === 'watch-kit' ? 'Packaging Kit...' : 'Watch Source Kit (.zip)'}
              </span>
            </button>

            {onOpenWatchMode && (
              <button
                type="button"
                data-testid="os-tab-launch-watch-mode"
                onClick={onOpenWatchMode}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3.5 py-2 text-xs font-semibold text-[#5EEAD4] transition-colors hover:bg-teal-500/20"
              >
                <Watch className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Open Watch Screen (?watch=1)</span>
              </button>
            )}
          </div>

          {watchStatus && (
            <div
              role="status"
              data-testid="watch-apk-download-status"
              className="rounded-lg border border-white/10 bg-[#080B10] px-3 py-2.5 space-y-2"
            >
              <p className="font-mono text-xs text-[#5EEAD4]">{watchStatus}</p>
              {watchReady && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={watchReady.objectUrl}
                    download={watchReady.filename}
                    data-testid="watch-apk-inline-save-link"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#14B8A6] hover:bg-[#0D9488] px-3 py-1.5 text-xs font-bold text-[#042F2E] transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Save {watchReady.filename}</span>
                  </a>
                  {watchReady.zipFallbackObjectUrl && watchReady.zipFallbackFilename && (
                    <a
                      href={watchReady.zipFallbackObjectUrl}
                      download={watchReady.zipFallbackFilename}
                      data-testid="watch-apk-inline-save-zip"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#14B8A6]/40 bg-[#092324] hover:bg-[#0E3436] px-3 py-1.5 text-xs font-semibold text-[#5EEAD4] transition-colors whitespace-nowrap"
                    >
                      <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Save as .zip</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Live Interactive Galaxy Watch Face, Dedicated Port 3000 Phone Host & AI Q&A */}
      <GalaxyWatchModeView
        variant="panel"
        activeCompanion={activeCompanion}
        companionXp={companionXp}
        unlockedStages={unlockedStages}
        vitals={vitals}
        cooldowns={cooldowns}
        onSelectCompanion={onSelectCompanion}
        onCareAction={onCareAction}
        onAwardWatchXp={onAwardWatchXp}
        onOpenWatchMode={onOpenWatchMode}
        syncStatus={syncStatus}
        onTriggerEvolutionSync={onTriggerEvolutionSync}
      />
    </div>
  );
};
