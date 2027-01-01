/**
 * Pure navigation taxonomy consolidating all 20 PlatyPi / GotchiDesk views into
 * 6 core workspaces with concise sub-tabs for desktop and Android touch screens.
 */

export type NavTabId =
  | 'studio'
  | 'tools'
  | 'radar'
  | 'captures'
  | 'ble-audio'
  | 'defense'
  | 'akademia'
  | 'bounty'
  | 'arena'
  | 'tutorials'
  | 'terminal'
  | 'openwrt'
  | 'tor'
  | 'drivers'
  | 'hardware'
  | 'assistant'
  | 'api-keys'
  | 'flash-drive'
  | 'control-center'
  | 'guide';

export type WorkspaceId =
  | 'cockpit'
  | 'recon'
  | 'tools'
  | 'defense'
  | 'akademia'
  | 'device';

export interface WorkspaceSubTabSpec {
  id: NavTabId;
  label: string;
  shortLabel: string;
}

export interface CoreWorkspaceSpec {
  id: WorkspaceId;
  label: string;
  mobileLabel: string;
  description: string;
  defaultTab: NavTabId;
  subTabs: WorkspaceSubTabSpec[];
}

export const CORE_WORKSPACES: CoreWorkspaceSpec[] = [
  {
    id: 'cockpit',
    label: 'Cockpit',
    mobileLabel: 'Cockpit',
    description: '3D Gotchis, evolutions, gear & scripts',
    defaultTab: 'studio',
    subTabs: [
      { id: 'studio', label: 'Overview', shortLabel: 'Overview' },
      { id: 'hardware', label: 'Hardware Gear', shortLabel: 'Gear' },
      { id: 'assistant', label: 'Scripts', shortLabel: 'Scripts' },
    ],
  },
  {
    id: 'recon',
    label: 'Recon & RF',
    mobileLabel: 'Recon',
    description: 'Radar, pcaps, Koalagotchi BLE & audio',
    defaultTab: 'radar',
    subTabs: [
      { id: 'radar', label: 'Radar Skymap', shortLabel: 'Radar' },
      { id: 'captures', label: 'Captures', shortLabel: 'Pcaps' },
      { id: 'ble-audio', label: 'Audio & BLE', shortLabel: 'BLE' },
      { id: 'api-keys', label: 'API Keys', shortLabel: 'Keys' },
    ],
  },
  {
    id: 'tools',
    label: 'Tools & CLI',
    mobileLabel: 'Tools',
    description: 'GitHub arsenal, Kali CLI, drivers & bounty',
    defaultTab: 'tools',
    subTabs: [
      { id: 'tools', label: 'GitHub Tools', shortLabel: 'Tools' },
      { id: 'terminal', label: 'Kali CLI', shortLabel: 'CLI' },
      { id: 'drivers', label: 'Drivers', shortLabel: 'Drivers' },
      { id: 'bounty', label: 'Bug Bounty', shortLabel: 'Bounty' },
    ],
  },
  {
    id: 'defense',
    label: 'Defense & Net',
    mobileLabel: 'Defense',
    description: 'Gatorgotchi monitor, squad modules & AP',
    defaultTab: 'defense',
    subTabs: [
      { id: 'defense', label: 'Defense Lab', shortLabel: 'Defense' },
      { id: 'openwrt', label: 'OpenWrt AP', shortLabel: 'OpenWrt' },
      { id: 'tor', label: 'Tor', shortLabel: 'Tor' },
    ],
  },
  {
    id: 'akademia',
    label: 'Akademia',
    mobileLabel: 'Akademia',
    description: 'Training drills, versus arena & tutorials',
    defaultTab: 'akademia',
    subTabs: [
      { id: 'akademia', label: 'Training Hub', shortLabel: 'Training' },
      { id: 'arena', label: 'Versus Arena', shortLabel: 'Arena' },
      { id: 'tutorials', label: 'Tutorials', shortLabel: 'Tutorials' },
    ],
  },
  {
    id: 'device',
    label: 'Device & OS',
    mobileLabel: 'Device',
    description: 'Pi 5 images, APK, settings & guide',
    defaultTab: 'flash-drive',
    subTabs: [
      { id: 'flash-drive', label: 'Pi 5 OS & APK', shortLabel: 'OS & APK' },
      { id: 'control-center', label: 'Control Center', shortLabel: 'Control' },
      { id: 'guide', label: 'User Guide', shortLabel: 'Guide' },
    ],
  },
];

export const ALL_NAV_TAB_IDS: NavTabId[] = CORE_WORKSPACES.flatMap((ws) =>
  ws.subTabs.map((sub) => sub.id)
);

const TAB_TO_WORKSPACE = new Map<NavTabId, CoreWorkspaceSpec>();
const TAB_LABELS = new Map<NavTabId, string>();

for (const ws of CORE_WORKSPACES) {
  for (const sub of ws.subTabs) {
    TAB_TO_WORKSPACE.set(sub.id, ws);
    TAB_LABELS.set(sub.id, sub.label);
  }
}

export function getWorkspaceForTab(tab: NavTabId): CoreWorkspaceSpec {
  return TAB_TO_WORKSPACE.get(tab) ?? CORE_WORKSPACES[0];
}

export function getWorkspaceById(id: WorkspaceId): CoreWorkspaceSpec {
  return CORE_WORKSPACES.find((ws) => ws.id === id) ?? CORE_WORKSPACES[0];
}

export function getSubTabsForWorkspace(id: WorkspaceId): WorkspaceSubTabSpec[] {
  return getWorkspaceById(id).subTabs;
}

export function getWorkspaceDefaultTab(id: WorkspaceId): NavTabId {
  return getWorkspaceById(id).defaultTab;
}

export function getNavTabLabel(tab: NavTabId): string {
  return TAB_LABELS.get(tab) ?? tab;
}

export function cycleWorkspaceTab(
  currentTab: NavTabId,
  direction: 'next' | 'prev'
): NavTabId {
  const currentWs = getWorkspaceForTab(currentTab);
  const idx = CORE_WORKSPACES.findIndex((ws) => ws.id === currentWs.id);
  const safeIdx = idx < 0 ? 0 : idx;
  const nextIdx =
    direction === 'next'
      ? (safeIdx + 1) % CORE_WORKSPACES.length
      : (safeIdx - 1 + CORE_WORKSPACES.length) % CORE_WORKSPACES.length;
  return CORE_WORKSPACES[nextIdx].defaultTab;
}

export function isValidNavTabId(value: string): value is NavTabId {
  return TAB_TO_WORKSPACE.has(value as NavTabId);
}
