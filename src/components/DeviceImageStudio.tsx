import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, HardDrive, Monitor, RefreshCw, Smartphone, Sparkles, Terminal } from 'lucide-react';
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

export type DevicePlatformTab = 'windows' | 'linux' | 'pi5' | 'android';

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
  onReplayBootSplash?: () => void;
  requestedPlatform?: { platform: DevicePlatformTab; nonce: number } | null;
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
    label: 'Pi 5 Standalone OS',
    subtitle: 'Full standalone OS for microSD, USB SSD & NVMe',
    icon: HardDrive,
  },
  {
    id: 'android',
    label: 'Android & Watch APK',
    subtitle: 'Signed Android Phone & Galaxy Watch Wear OS APKs',
    icon: Smartphone,
  },
];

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
  onReplayBootSplash,
  requestedPlatform,
}: DeviceImageStudioProps) {
  const [activePlatform, setActivePlatform] = useState<DevicePlatformTab>(
    requestedPlatform?.platform ?? 'windows'
  );
  const [showLegacyTools, setShowLegacyTools] = useState(false);
  const [fallbackCompanion, setFallbackCompanion] = useState<CompanionId>('platygotchi');

  useEffect(() => {
    if (requestedPlatform?.platform) {
      setActivePlatform(requestedPlatform.platform);
    }
  }, [requestedPlatform?.platform, requestedPlatform?.nonce]);

  const versionName = releaseManifest?.versionName || '1.1.0';
  const resolvedCompanion = activeCompanion ?? fallbackCompanion;
  const resolvedStages = unlockedStages ?? INITIAL_UNLOCKED_STAGES;
  const evoSummary = summarizeUnlockedEvolutionCount(resolvedStages);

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
            Writable USB images for Windows, Kali, and Parrot, true standalone OS for Raspberry Pi 5 (microSD, USB SSD &amp; NVMe), plus signed APKs for Android Phones and Samsung Galaxy Watch.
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
          onReplayBootSplash={onReplayBootSplash}
          onMarkUsbBackupDone={() =>
            onMarkBackupDone(
              'Standalone Raspberry Pi 5 OS image built with workspace snapshot embedded.'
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
