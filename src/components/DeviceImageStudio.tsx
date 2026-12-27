import React, { useState } from 'react';
import { ChevronDown, ChevronUp, HardDrive, Monitor, Terminal } from 'lucide-react';
import type { CaptureRecord } from '../data/seedData';
import type { SignedReleaseManifest } from '../utils/releaseIntegrityLogic';
import { WindowsUsbBuilderPanel } from './WindowsUsbBuilderPanel';
import { LinuxUsbBuilderPanel } from './LinuxUsbBuilderPanel';
import { Pi5StandaloneSsdPanel } from './Pi5StandaloneSsdPanel';
import { WindowsDesktopAppCard } from './WindowsDesktopAppCard';
import { FlashDriveBuilderPanel } from './FlashDriveBuilderPanel';

export type DevicePlatformTab = 'windows' | 'linux' | 'pi5';

export interface DeviceImageStudioProps {
  releaseManifest: SignedReleaseManifest | null;
  captures: CaptureRecord[];
  getWorkspaceSnapshotJson: () => string;
  phoneLinkMode: 'standalone-wifi' | 'linked-pi5-ssh';
  defaultOnlineServerOrigin: string;
  isDeviceOnline: boolean;
  onOpenPi5SshLinkPopup: (simulateOnline?: boolean) => void;
  onMarkBackupDone: (message: string) => void;
}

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
}: DeviceImageStudioProps) {
  const [activePlatform, setActivePlatform] = useState<DevicePlatformTab>('windows');
  const [showLegacyTools, setShowLegacyTools] = useState(false);

  const versionName = releaseManifest?.versionName || '1.1.0';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
            Device &amp; OS · Writable Drive Images
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            Choose Target Platform
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Writable USB images that run on top of Windows, Kali, and Parrot — plus one standalone write-to-SSD image for Raspberry Pi 5.
          </p>
        </div>

        <nav
          aria-label="Device image platform"
          className="inline-flex w-full overflow-x-auto rounded-lg border border-white/10 bg-zinc-950/90 p-1 sm:w-auto"
        >
          {PLATFORM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePlatform === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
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
