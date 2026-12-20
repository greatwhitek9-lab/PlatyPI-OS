import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_NAV_TAB_IDS,
  CORE_WORKSPACES,
  cycleWorkspaceTab,
  getNavTabLabel,
  getSubTabsForWorkspace,
  getWorkspaceDefaultTab,
  getWorkspaceForTab,
  isValidNavTabId,
  type NavTabId,
} from './workspaceNavigation';

const EXPECTED_ALL_20_TABS: NavTabId[] = [
  'studio',
  'tools',
  'radar',
  'captures',
  'ble-audio',
  'defense',
  'akademia',
  'bounty',
  'arena',
  'tutorials',
  'terminal',
  'openwrt',
  'tor',
  'drivers',
  'hardware',
  'assistant',
  'api-keys',
  'flash-drive',
  'control-center',
  'guide',
];

test('CORE_WORKSPACES defines exactly 6 core workspaces covering all 20 tabs without duplicates', () => {
  assert.equal(CORE_WORKSPACES.length, 6);
  assert.equal(ALL_NAV_TAB_IDS.length, 20);
  assert.equal(new Set(ALL_NAV_TAB_IDS).size, 20);
  for (const expected of EXPECTED_ALL_20_TABS) {
    assert.ok(ALL_NAV_TAB_IDS.includes(expected), `Missing tab: ${expected}`);
    assert.equal(isValidNavTabId(expected), true);
  }
  assert.equal(isValidNavTabId('nonexistent-tab'), false);
});

test('getWorkspaceForTab resolves parent workspace accurately for every deep link', () => {
  assert.equal(getWorkspaceForTab('studio').id, 'cockpit');
  assert.equal(getWorkspaceForTab('hardware').id, 'cockpit');
  assert.equal(getWorkspaceForTab('assistant').id, 'cockpit');
  assert.equal(getWorkspaceForTab('radar').id, 'recon');
  assert.equal(getWorkspaceForTab('captures').id, 'recon');
  assert.equal(getWorkspaceForTab('ble-audio').id, 'recon');
  assert.equal(getWorkspaceForTab('api-keys').id, 'recon');
  assert.equal(getWorkspaceForTab('tools').id, 'tools');
  assert.equal(getWorkspaceForTab('terminal').id, 'tools');
  assert.equal(getWorkspaceForTab('drivers').id, 'tools');
  assert.equal(getWorkspaceForTab('bounty').id, 'tools');
  assert.equal(getWorkspaceForTab('defense').id, 'defense');
  assert.equal(getWorkspaceForTab('openwrt').id, 'defense');
  assert.equal(getWorkspaceForTab('tor').id, 'defense');
  assert.equal(getWorkspaceForTab('akademia').id, 'akademia');
  assert.equal(getWorkspaceForTab('arena').id, 'akademia');
  assert.equal(getWorkspaceForTab('tutorials').id, 'akademia');
  assert.equal(getWorkspaceForTab('flash-drive').id, 'device');
  assert.equal(getWorkspaceForTab('control-center').id, 'device');
  assert.equal(getWorkspaceForTab('guide').id, 'device');
});

test('getSubTabsForWorkspace and default tabs stay consistent', () => {
  for (const ws of CORE_WORKSPACES) {
    const subs = getSubTabsForWorkspace(ws.id);
    assert.ok(subs.length >= 2, `Workspace ${ws.id} should have at least 2 sub-tabs`);
    assert.ok(subs.some((s) => s.id === getWorkspaceDefaultTab(ws.id)));
    assert.ok(getNavTabLabel(ws.defaultTab).length > 0);
  }
});

test('cycleWorkspaceTab rotates cleanly across the 6 workspaces', () => {
  assert.equal(cycleWorkspaceTab('studio', 'next'), 'radar');
  assert.equal(cycleWorkspaceTab('hardware', 'next'), 'radar');
  assert.equal(cycleWorkspaceTab('studio', 'prev'), 'flash-drive');
  assert.equal(cycleWorkspaceTab('arena', 'next'), 'flash-drive');
  assert.equal(cycleWorkspaceTab('guide', 'prev'), 'akademia');
});
