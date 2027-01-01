import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Download, ExternalLink, HardDrive, Monitor, RefreshCw, Smartphone, Sparkles, Terminal } from 'lucide-react';
import type {
  CaptureRecord,
  CompanionId,
  EvolutionStageNumber,
} from '../data/seedData';
import {
  INITIAL_UNLOCKED_STAGES,
  INITIAL_VITALS,
  type CareActionType,
  type CompanionVitals,
} from '../utils/tamagotchiEngine';
import {
  formatGotchiSyncSourceLabel,
  type GotchiSyncDeviceSource,
  summarizeUnlockedEvolutionCount,
} from '../utils/gotchiEvolutionSyncEngine';
import type { SignedReleaseManifest } from '../utils/releaseIntegrityLogic';
import { WindowsUsbBuilderPanel } from './WindowsUsbBuilderPanel';
import { LinuxUsbBuilderPanel } from './LinuxUsbBuilderPanel';
import { Pi5StandaloneSsdPanel } from './Pi5StandaloneSsdPanel';
import { AndroidAndWatchOsPanel } from './AndroidAndWatchOsPanel';
import { WindowsDesktopAppCard } from './WindowsDesktopAppCard';
import { FlashDriveBuilderPanel } from './FlashDriveBuilderPanel';

export type DevicePlatformTab = 'windows' | 'linux' | 'pi5' | 'android' | 'downloads';

export interface DeviceImageStudioProps {
  releaseManifest: SignedReleaseManifest | null;
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  phoneLinkMode: 'standalone-wifi' | 'linked-pi5-ssh';
  defaultOnlineServerOrigin: string;
  isDeviceOnline: boolean;
  onOpenPi5SshLinkPopup: (simulateOnline?: boolean) => void;
  onMarkBackupDone: (message: string) => void;
  activeCompanion?: CompanionId;
  companionXp?: Record<CompanionId, number>;
  unlockedStages?: Record<CompanionId, EvolutionStageNumber>;
  vitals?: Record<CompanionId, CompanionVitals>;
  cooldowns?: Record<string, number>;
  onSelectCompanion?: (companionId: CompanionId) => void;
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

const DEFAULT_XP_RECORD: Record<CompanionId, number> = {
  platygotchi: 0,
  koalagotchi: 0,
  gatorgotchi: 0,
  dingogotchi: 0,
  echidnagotchi: 0,
  wombatgotchi: 0,
  tassiegotchi: 0,
  cassogotchi: 0,
  netgotchi: 0,
};

const PLATFORM_TABS: Array<{
  id: DevicePlatformTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'windows',
    label: 'Windows USB',
    subtitle: 'Writable USB overlay for Windows 10/11',
    icon: Monitor,
  },
  {
    id: 'linux',
    label: 'Kali & Parrot USB',
    subtitle: 'Writable USB overlay for Kali and Parrot hosts',
    icon: Terminal,
  },
  {
    id: 'pi5',
    label: 'Pi 5 SSD Image',
    subtitle: 'Single standalone write-to-SSD OS image',
    icon: HardDrive,
  },
  {
    id: 'android',
    label: 'Android & Watch APK',
    subtitle: 'Signed Android Phone & Galaxy Watch Wear OS APKs',
    icon: Smartphone,
  },
  {
    id: 'downloads',
    label: 'Latest Downloads',
    subtitle: 'Published OS images, kits, and Android APK',
    icon: Download,
  },
];

const RELEASES_URL = 'https://github.com/greatwhitek9-lab/PlatyPI-OS/releases';
const LATEST_RELEASE_API_URL = 'https://api.github.com/repos/greatwhitek9-lab/PlatyPI-OS/releases/latest';

interface ReleaseDownloadAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export function DeviceImageStudio({
  releaseManifest,
  captures,
  getWorkspaceSnapshotJson,
  phoneLinkMode,
  defaultOnlineServerOrigin,
  isDeviceOnline,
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
}: DeviceImageStudioProps) {
  const [activePlatform, setActivePlatform] = useState<DevicePlatformTab>('windows');
  const [showLegacyTools, setShowLegacyTools] = useState(false);
  const [fallbackCompanion, setFallbackCompanion] = useState<CompanionId>('platygotchi');
  const [releaseAssets, setReleaseAssets] = useState<ReleaseDownloadAsset[]>([]);
  const [releaseLoadState, setReleaseLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [releaseLoadError, setReleaseLoadError] = useState<string | null>(null);

  const versionName = releaseManifest?.versionName || '1.1.0';
  const resolvedCompanion = activeCompanion ?? fallbackCompanion;
  const resolvedStages = unlockedStages ?? INITIAL_UNLOCKED_STAGES;
  const evoSummary = summarizeUnlockedEvolutionCount(resolvedStages);

  useEffect(() => {
    if (activePlatform !== 'downloads') return;

    const controller = new AbortController();
    setReleaseLoadState('loading');
    setReleaseLoadError(null);

    void fetch(LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 404) {
          setReleaseAssets([]);
          setReleaseLoadState('ready');
          return;
        }
        if (!response.ok) {
          throw new Error(`GitHub Releases returned HTTP ${response.status}.`);
        }
        const release = (await response.json()) as { assets?: ReleaseDownloadAsset[] };
        setReleaseAssets(release.assets ?? []);
        setReleaseLoadState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setReleaseLoadError(error instanceof Error ? error.message : 'Could not load the latest release.');
        setReleaseLoadState('error');
      });

    return () => controller.abort();
  }, [activePlatform]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
            Device &amp; OS · Writable Drive Images &amp; Mobile APKs
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            Choose Target Platform
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Writable USB images for Windows, Kali, and Parrot, standalone SSD image for Raspberry Pi 5, plus signed APKs for Android Phones and Samsung Galaxy Watch.
          </p>
        </div>

        <nav
          aria-label="Device image platform"
          className="inline-flex w-full flex-wrap gap-1.5 rounded-lg border border-white/10 bg-zinc-950/90 p-1.5 sm:w-fit"
        >
          {PLATFORM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePlatform === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`device-os-tab-${tab.id}`}
                aria-pressed={isActive}
                onClick={() => setActivePlatform(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/40'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div
          data-testid="device-evolution-sync-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-500/30 bg-[#081116] px-4 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 text-zinc-200">
            <Sparkles className="h-4 w-4 text-teal-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-white">Gotchi Evolution Sync Active</span>
            <span className="text-zinc-500">·</span>
            <span className="font-mono text-teal-300">
              {evoSummary.evolvedCount}/9 Evolved (Max S{evoSummary.maxStage})
            </span>
            <span className="text-zinc-500">·</span>
            <span className="text-zinc-400">
              Android Phone ↔ Galaxy Watch ↔ OS Images ({formatGotchiSyncSourceLabel(syncStatus?.lastSource ?? 'web-host')})
            </span>
          </div>
          {onTriggerEvolutionSync && (
            <button
              type="button"
              data-testid="device-studio-sync-evolutions-btn"
              onClick={onTriggerEvolutionSync}
              disabled={syncStatus?.syncing}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-200 transition-colors hover:bg-teal-500/25 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus?.syncing ? 'animate-spin' : ''}`} />
              <span>{syncStatus?.syncing ? 'Syncing…' : 'Sync Evolutions'}</span>
            </button>
          )}
        </div>
      </div>

      {activePlatform === 'windows' && (
        <WindowsUsbBuilderPanel
          versionName={versionName}
          captures={captures}
          getWorkspaceSnapshotJson={getWorkspaceSnapshotJson}
          onMarkUsbBackupDone={() =>
            onMarkBackupDone(
              'PlatyPi OS Windows writable USB image built with workspace snapshot embedded.'
            )
          }
        />
      )}

      {activePlatform === 'linux' && (
        <LinuxUsbBuilderPanel
          versionName={versionName}
          captures={captures}
          getWorkspaceSnapshotJson={getWorkspaceSnapshotJson}
          onMarkUsbBackupDone={() =>
            onMarkBackupDone(
              'PlatyPi OS Kali & Parrot writable USB image built with workspace snapshot embedded.'
            )
          }
        />
      )}

      {activePlatform === 'pi5' && (
        <Pi5StandaloneSsdPanel
          captures={captures}
          getWorkspaceSnapshotJson={getWorkspaceSnapshotJson}
          onMarkUsbBackupDone={() =>
            onMarkBackupDone(
              'Standalone Raspberry Pi 5 write-to-SSD OS image built with workspace snapshot embedded.'
            )
          }
        />
      )}

      {activePlatform === 'android' && (
        <AndroidAndWatchOsPanel
          versionName={versionName}
          phoneLinkMode={phoneLinkMode}
          onOpenPi5SshLinkPopup={onOpenPi5SshLinkPopup}
          onMarkBackupDone={onMarkBackupDone}
          activeCompanion={resolvedCompanion}
          companionXp={companionXp ?? DEFAULT_XP_RECORD}
          unlockedStages={unlockedStages ?? INITIAL_UNLOCKED_STAGES}
          vitals={vitals ?? INITIAL_VITALS}
          cooldowns={cooldowns ?? {}}
          onSelectCompanion={onSelectCompanion ?? setFallbackCompanion}
          onCareAction={onCareAction}
          onAwardWatchXp={onAwardWatchXp}
          onOpenWatchMode={onOpenWatchMode}
          syncStatus={syncStatus}
          onTriggerEvolutionSync={onTriggerEvolutionSync}
        />
      )}

      {activePlatform === 'downloads' && (
        <section
          aria-labelledby="latest-downloads-title"
          className="space-y-5 rounded-xl border border-emerald-500/20 bg-zinc-950/70 p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-emerald-300">
                Official GitHub release assets
              </p>
              <h3 id="latest-downloads-title" className="mt-1 text-xl font-semibold text-white">
                Latest PlatyPi downloads
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-zinc-400">
                The list is read from the newest published GitHub release and includes available OS images, Android APKs, and installation kits.
              </p>
            </div>
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/15 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-white/5"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              All release files
            </a>
          </div>

          {releaseLoadState === 'loading' && (
            <p role="status" className="text-sm text-zinc-400">Loading latest release assets…</p>
          )}
          {releaseLoadState === 'error' && (
            <p role="alert" className="text-sm text-rose-300">
              Could not load the latest release assets: {releaseLoadError}
            </p>
          )}
          {releaseLoadState === 'ready' && releaseAssets.length === 0 && (
            <p className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-amber-100">
              No published release downloads are available yet. Use a recent image workflow below to browse its build artifacts.
            </p>
          )}
          {releaseAssets.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {releaseAssets.map((asset) => {
                const category = /^SHA256SUMS\.txt$/i.test(asset.name)
                  ? 'Verification'
                  : /\.apk$/i.test(asset.name)
                    ? 'Android APK'
                    : /\.img(?:\.(?:xz|gz))?$/i.test(asset.name)
                      ? 'OS image'
                      : /\.zip$/i.test(asset.name)
                        ? 'Installation kit'
                        : 'Other download';
                return (
                  <article
                    key={asset.name}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-white/10 bg-black/30 p-4"
                  >
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
                        {category}
                      </p>
                      <h4 className="mt-1 font-semibold text-zinc-100">{asset.name}</h4>
                      <p className="mt-1 text-sm text-zinc-400">
                        {(asset.size / 1024 / 1024).toFixed(1)} MB · latest published version
                      </p>
                    </div>
                    <a
                      href={asset.browser_download_url}
                      className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-md bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-500/30 hover:bg-emerald-500/25"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download latest
                    </a>
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-sm">
            <span className="text-zinc-400">Need a build artifact before a tagged release?</span>
            <a
              href="https://github.com/greatwhitek9-lab/PlatyPI-OS/actions/workflows/build-rpi-sd-image.yml"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200"
            >
              Raspberry Pi image workflow <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href="https://github.com/greatwhitek9-lab/PlatyPI-OS/actions/workflows/build-linux-usb-image.yml"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200"
            >
              Linux USB image workflow <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

      <div className="border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={() => setShowLegacyTools((prev) => !prev)}
          aria-expanded={showLegacyTools}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md px-2 py-1.5 text-sm font-medium text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
        >
          {showLegacyTools ? (
            <ChevronUp className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" />
          )}
          <span>More Desktop &amp; Custom Pi 5 Provisioning Tools</span>
        </button>

        {showLegacyTools && (
          <div className="mt-5 space-y-8">
            <WindowsDesktopAppCard
              defaultOnlineServerOrigin={defaultOnlineServerOrigin}
              isDeviceOnline={isDeviceOnline}
            />
            <FlashDriveBuilderPanel
              releaseManifest={releaseManifest}
              captures={captures}
              getWorkspaceSnapshotJson={getWorkspaceSnapshotJson}
              phoneLinkMode={phoneLinkMode}
              onOpenPi5SshLinkPopup={onOpenPi5SshLinkPopup}
              onMarkUsbBackupDone={() =>
                onMarkBackupDone('Flash drive provisioned and workspace snapshot embedded.')
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
