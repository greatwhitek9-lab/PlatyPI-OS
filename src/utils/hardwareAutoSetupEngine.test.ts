/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriverInstallPlanForProfile,
  buildHardwareModeSetupScript,
  buildWlanHelperTargets,
  formatWindowsMonitorFailureMessage,
  HARDWARE_SETUP_PROFILES,
  isWlanHelperOutputFailure,
  matchProfileInBusLines,
  matchWindowsNetAdapterForProfile,
  normalizeWlanHelperGuid,
  parseHciconfigOutput,
  parseIwDevOutput,
  parseNetshWlanInterfaces,
  parseWlanHelperModeOutput,
  resolveSetupProfileForItem,
  shouldAcceptHardwareSetupUpdate,
  type HardwareAutoSetupResult,
} from './hardwareAutoSetupEngine.ts';
import { HARDWARE_INVENTORY_CATEGORIES } from './hardwareInventoryEngine.ts';

test('every catalog hardware item has a mapped auto-setup profile with safe modes', () => {
  for (const cat of HARDWARE_INVENTORY_CATEGORIES) {
    for (const item of cat.items) {
      const profile = HARDWARE_SETUP_PROFILES[item.id];
      assert.ok(profile, `Missing auto-setup profile for ${item.id}`);
      assert.ok(profile.availableModes.length >= 1, `No modes for ${item.id}`);
      assert.ok(
        profile.availableModes.some((m) => m.id === profile.defaultMode),
        `defaultMode ${profile.defaultMode} missing from availableModes for ${item.id}`
      );
    }
  }
});

test('parseIwDevOutput strictly parses valid wireless interfaces and ignores unsafe names', () => {
  const sample = `
phy#1
  Interface wlan1
    ifindex 4
    wdev 0x100000001
    addr aa:bb:cc:dd:ee:ff
    type monitor
phy#0
  Interface wlan0
    type managed
  Interface bad;rm -rf /
    type managed
`;
  const parsed = parseIwDevOutput(sample);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { name: 'wlan1', phy: 'phy1', type: 'monitor' });
  assert.deepEqual(parsed[1], { name: 'wlan0', phy: 'phy0', type: 'managed' });
});

test('parseHciconfigOutput detects UP vs DOWN Bluetooth adapters accurately', () => {
  const sample = `
hci1: Type: Primary  Bus: USB
  BD Address: 00:1A:7D:DA:71:13  ACL MTU: 310:10
  UP RUNNING PSCAN
hci0: Type: Primary  Bus: UART
  BD Address: DC:A6:32:01:02:03
  DOWN
`;
  const parsed = parseHciconfigOutput(sample);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { name: 'hci1', isUp: true });
  assert.deepEqual(parsed[1], { name: 'hci0', isUp: false });
});

test('matchProfileInBusLines returns detected=false when hardware is absent (zero false positives)', () => {
  const profile = resolveSetupProfileForItem('wifi-rtl8812au');
  const unrelatedUsb = ['Bus 001 Device 002: ID 046d:c52b Logitech, Inc. Unifying Receiver'];
  const miss = matchProfileInBusLines(profile, unrelatedUsb, []);
  assert.equal(miss.detected, false);
  assert.equal(miss.via, 'none');
  assert.equal(miss.matchedLine, null);

  const realUsb = ['Bus 002 Device 004: ID 0bda:8812 Realtek Semiconductor Corp. RTL8812AU'];
  const hit = matchProfileInBusLines(profile, realUsb, []);
  assert.equal(hit.detected, true);
  assert.equal(hit.via, 'usb');
  assert.match(hit.matchedLine ?? '', /0bda:8812/);
});

test('buildDriverInstallPlanForProfile and buildHardwareModeSetupScript produce safe scripts', () => {
  const profile = resolveSetupProfileForItem('wifi-rtl8812au');
  const plan = buildDriverInstallPlanForProfile(
    profile,
    'kali-debian',
    ['88XXau'],
    ['realtek-rtl88xxau-dkms']
  );
  assert.ok(plan);
  assert.equal(plan.driverId, 'rtl8812au-8821au');
  assert.ok(plan.packages.length > 0);
  assert.match(plan.installCommandSummary, /apt-get/);

  const script = buildHardwareModeSetupScript({
    profile,
    mode: profile.availableModes[0],
    interfaceName: 'wlan1',
    driverPlan: plan,
  });
  assert.match(script.filename, /wifi-rtl8812au-monitor\.sh$/);
  assert.match(script.content, /iw dev "\$IFACE" set type monitor/);
  assert.match(script.commandPreview, /wlan1/);
});

test('custom hardware item fallback safely resolves modes without throwing', () => {
  const profile = resolveSetupProfileForItem({
    id: 'custom-wifi-123',
    name: 'Panda PAU09 Dual Band',
    chipset: 'RT5572',
    category: 'wifi',
  });
  assert.equal(profile.defaultMode, 'monitor');
  assert.equal(profile.availableModes.length, 3);
  assert.deepEqual(
    profile.availableModes.map((m) => m.id),
    ['monitor', 'managed', 'promiscuous']
  );
});

test('isModeAvailableForProfile accurately assesses monitor, regular, and promiscuous mode', async () => {
  const { isModeAvailableForProfile } = await import('./hardwareAutoSetupEngine.ts');
  const wifiProfile = { itemId: 'wifi-rtl8812au', category: 'wifi' as const, chipset: 'RTL8812AU' };
  assert.equal(isModeAvailableForProfile(wifiProfile, 'monitor', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'managed', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'promiscuous', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(wifiProfile, 'monitor', 'darwin').available, false);

  const bleDongle = { itemId: 'ble-csr40', category: 'ble' as const, chipset: 'CSR8510' };
  assert.equal(isModeAvailableForProfile(bleDongle, 'hci-up', 'linux').available, true);
  assert.equal(isModeAvailableForProfile(bleDongle, 'passive-ble', 'linux').available, true);
  const csrPromisc = isModeAvailableForProfile(bleDongle, 'promiscuous', 'linux');
  assert.equal(csrPromisc.available, false);
  assert.match(csrPromisc.reason ?? '', /Ubertooth One/i);

  const ubertooth = { itemId: 'ble-ubertooth', category: 'ble' as const, chipset: 'CC2400' };
  assert.equal(isModeAvailableForProfile(ubertooth, 'promiscuous', 'linux').available, true);
});

test('detectAndConfigureHardwareItem strictly reports Device not found when USB adapter is absent', async () => {
  const { detectAndConfigureHardwareItem } = await import('./hardwareAutoSetupServer.ts');
  const res = await detectAndConfigureHardwareItem({
    itemId: 'wifi-rtl8812au',
    requestedMode: 'monitor',
    executeModeSwitch: true,
    confirmedDriverInstall: false,
  });
  assert.equal(res.ok, true);
  assert.equal(res.detected, false);
  assert.equal(res.modeApplied, false);
  assert.match(res.message, /^Device not found/i);
  assert.doesNotMatch(res.message, /Device connected|Device found/i);
  assert.equal(res.steps.find((s) => s.id === 'detect')?.status, 'error');
});

test('ble-heltec-t114 profile is configured for passive-ble mode and resolves safely', () => {
  const profile = resolveSetupProfileForItem('ble-heltec-t114');
  assert.equal(profile.itemId, 'ble-heltec-t114');
  assert.equal(profile.category, 'ble');
  assert.equal(profile.defaultMode, 'passive-ble');
  assert.match(profile.displayName, /Heltec T114/i);
  assert.match(profile.chipset, /nRF52840/i);
  assert.ok(profile.usbMatchHints.includes('platypus'));
  assert.ok(profile.usbMatchHints.includes('naughty'));
});

test('scanAllHostAttachedHardware returns array of results on host bus scan without errors', async () => {
  const { scanAllHostAttachedHardware } = await import('./hardwareAutoSetupServer.ts');
  const results = await scanAllHostAttachedHardware({ targetOs: 'pi-os' });
  assert.ok(Array.isArray(results));
});

test('sdr-pandwarf profile matches CC1111 USB IDs and defaults to passive Sub-1 GHz inspection', () => {
  const profile = resolveSetupProfileForItem('sdr-pandwarf');
  assert.equal(profile.itemId, 'sdr-pandwarf');
  assert.equal(profile.driverId, 'pandwarf-cc1111');
  assert.equal(profile.category, 'sdr');
  assert.equal(profile.defaultMode, 'subghz-rx-audit');

  const hit = matchProfileInBusLines(
    profile,
    ['Bus 001 Device 007: ID 1d50:60ff OpenMoko, Inc. PandwaRF'],
    []
  );
  assert.equal(hit.detected, true);
  assert.equal(hit.via, 'usb');

  const fallback = resolveSetupProfileForItem({
    id: 'custom-pandwarf',
    name: 'PandwaRF Marauder',
    chipset: 'TI CC1111',
    category: 'sdr',
  });
  assert.equal(fallback.driverId, 'pandwarf-cc1111');
});

test('parseWlanHelperModeOutput strictly parses real modes and ignores error text mentioning monitor', () => {
  assert.equal(parseWlanHelperModeOutput('monitor\r\n'), 'monitor');
  assert.equal(parseWlanHelperModeOutput('Current mode: monitor'), 'monitor');
  assert.equal(parseWlanHelperModeOutput('managed'), 'managed');
  assert.equal(parseWlanHelperModeOutput('master'), 'managed');
  assert.equal(parseWlanHelperModeOutput('extsta'), 'managed');
  assert.equal(parseWlanHelperModeOutput('station'), 'managed');
  assert.equal(parseWlanHelperModeOutput('mode: managed'), 'managed');
  assert.equal(parseWlanHelperModeOutput('Current mode = station'), 'managed');
  assert.equal(parseWlanHelperModeOutput('promiscuous'), 'promiscuous');
  assert.equal(parseWlanHelperModeOutput('networkmonitor'), 'promiscuous');
  assert.equal(parseWlanHelperModeOutput('mode: networkmonitor'), 'promiscuous');
  assert.equal(parseWlanHelperModeOutput('\r\nNpcap WLAN Helper\r\nmonitor\r\n'), 'monitor');
  assert.equal(parseWlanHelperModeOutput('Error: monitor mode is not supported by driver'), null);
  assert.equal(parseWlanHelperModeOutput('Failed to set monitor mode: Access denied'), null);
  assert.equal(parseWlanHelperModeOutput(''), null);
});

test('matchWindowsNetAdapterForProfile binds by PnPDeviceID VID:PID, RZ608 hints, and USB Wi-Fi fallback without MT7612U collision', () => {
  const profile = resolveSetupProfileForItem('wifi-mt7921au');

  // Must not falsely match MT7612U on USB bus line
  const mt7612Miss = matchProfileInBusLines(
    profile,
    ['Bus 001 Device 009: ID 0e8d:7612 MediaTek Inc. MT7612U 802.11ac'],
    []
  );
  assert.equal(mt7612Miss.detected, false);

  // Exact PnPDeviceID VID:PID match even with generic Windows adapter name
  const byVidPid = matchWindowsNetAdapterForProfile(
    [
      {
        Name: 'Wi-Fi',
        InterfaceDescription: 'Intel(R) Wi-Fi 6 AX201 160MHz',
        PnPDeviceID: 'PCI\\VEN_8086&DEV_06F0\\3&11583659&0&A3',
      },
      {
        Name: 'Wi-Fi 2',
        InterfaceDescription: 'Generic Wireless LAN USB Adapter',
        PnPDeviceID: 'USB\\VID_0E8D&PID_7961\\000000000',
      },
    ],
    profile.usbIds,
    profile.usbMatchHints,
    true
  );
  assert.equal(byVidPid?.Name, 'Wi-Fi 2');

  // RZ608 label match via hints when PnPDeviceID is missing
  const byHint = matchWindowsNetAdapterForProfile(
    [
      { Name: 'Ethernet', InterfaceDescription: 'Realtek PCIe GbE Family Controller' },
      { Name: 'Wi-Fi 3', InterfaceDescription: 'RZ608 Wi-Fi 6E 80MHz' },
    ],
    profile.usbIds,
    profile.usbMatchHints,
    false
  );
  assert.equal(byHint?.Name, 'Wi-Fi 3');

  // Single USB Wi-Fi fallback when bus already confirmed detection
  const byUsbFallback = matchWindowsNetAdapterForProfile(
    [
      {
        Name: 'Wi-Fi',
        InterfaceDescription: 'Built-in PCIe Wireless',
        PnPDeviceID: 'PCI\\VEN_8086&DEV_2725\\0',
      },
      {
        Name: 'Wi-Fi 2',
        InterfaceDescription: '802.11ax USB Adapter',
        PnPDeviceID: 'USB\\VID_1234&PID_5678\\1',
      },
    ],
    profile.usbIds,
    profile.usbMatchHints,
    true
  );
  assert.equal(byUsbFallback?.Name, 'Wi-Fi 2');

  // Returns null when bus not detected and neither VID:PID nor hints match
  const noMatch = matchWindowsNetAdapterForProfile(
    [
      {
        Name: 'Wi-Fi',
        InterfaceDescription: 'Intel(R) Wi-Fi 6 AX201 160MHz',
        PnPDeviceID: 'PCI\\VEN_8086&DEV_06F0\\0',
      },
    ],
    profile.usbIds,
    profile.usbMatchHints,
    false
  );
  assert.equal(noMatch, null);
});

test('shouldAcceptHardwareSetupUpdate rejects stale background scan responses', () => {
  const base: HardwareAutoSetupResult = {
    ok: true,
    itemId: 'wifi-mt7921au',
    displayName: 'Panda PAU0F',
    chipset: 'MT7921AU',
    category: 'wifi',
    state: 'detected-ready',
    detected: true,
    detectedVia: 'iw',
    matchedDeviceLine: 'wlan1',
    interfaceName: 'wlan1',
    currentMode: 'managed',
    targetMode: 'managed',
    targetModeLabel: 'Regular',
    modeApplied: true,
    needsElevation: false,
    driverStatus: 'installed',
    needsDriverConfirmation: false,
    driverInstallPlan: null,
    hostPlatform: 'linux',
    hostSupportsDirectUsb: true,
    isElevated: true,
    message: 'Verified wlan1 in managed mode.',
    steps: [],
    setupScriptFilename: 'setup.sh',
    setupScriptContent: '',
    modeCommandPreview: '',
    checkedAt: '2026-12-31T10:00:10.000Z',
  };
  assert.equal(
    shouldAcceptHardwareSetupUpdate(base, {
      ...base,
      currentMode: 'monitor',
      checkedAt: '2026-12-31T10:00:05.000Z',
    }),
    false
  );
  assert.equal(
    shouldAcceptHardwareSetupUpdate(base, {
      ...base,
      currentMode: 'promiscuous',
      checkedAt: '2026-12-31T10:00:15.000Z',
    }),
    true
  );
});

test('normalizeWlanHelperGuid strips curly braces and rejects invalid strings', () => {
  const bare = '12345678-90ab-cdef-1234-567890abcdef';
  assert.equal(normalizeWlanHelperGuid(`{${bare.toUpperCase()}}`), bare);
  assert.equal(normalizeWlanHelperGuid(`{{${bare}}}`), bare);
  assert.equal(normalizeWlanHelperGuid(`  ${bare}  `), bare);
  assert.equal(normalizeWlanHelperGuid('Marx'), null);
  assert.equal(normalizeWlanHelperGuid('{not-a-guid}'), null);
  assert.equal(normalizeWlanHelperGuid(''), null);
  assert.equal(normalizeWlanHelperGuid(null), null);
});

test('parseNetshWlanInterfaces extracts adapter name, description, and bare GUID from CRLF output', () => {
  const sample = [
    'There are 2 interfaces on the system:',
    '',
    '    Name                   : Wi-Fi',
    '    Description            : Intel(R) Wi-Fi 6 AX201 160MHz',
    '    GUID                   : {AAAAAAAA-1111-2222-3333-444444444444}',
    '    State                  : connected',
    '',
    '    Name                   : Marx',
    '    Description            : MediaTek Wi-Fi 6 MT7921 Wireless LAN Card',
    '    GUID                   : {BBBBBBBB-1111-2222-3333-555555555555}',
    '    State                  : disconnected',
    '',
  ].join('\r\n');

  const parsed = parseNetshWlanInterfaces(sample);
  assert.deepEqual(parsed, [
    {
      name: 'Wi-Fi',
      description: 'Intel(R) Wi-Fi 6 AX201 160MHz',
      guid: 'aaaaaaaa-1111-2222-3333-444444444444',
    },
    {
      name: 'Marx',
      description: 'MediaTek Wi-Fi 6 MT7921 Wireless LAN Card',
      guid: 'bbbbbbbb-1111-2222-3333-555555555555',
    },
  ]);
  assert.deepEqual(parseNetshWlanInterfaces(''), []);
});

test('buildWlanHelperTargets puts bare GUID before friendly name, deduplicates, and rejects unsafe names', () => {
  const bare = 'bbbbbbbb-1111-2222-3333-555555555555';
  assert.deepEqual(buildWlanHelperTargets('Marx', `{${bare.toUpperCase()}}`), [bare, 'Marx']);
  assert.deepEqual(buildWlanHelperTargets(`{${bare}}`, `{${bare}}`), [bare]);
  assert.deepEqual(buildWlanHelperTargets('Marx;whoami', `{${bare}}`), [bare]);
  assert.deepEqual(buildWlanHelperTargets('Marx', null), ['Marx']);
});

test('isWlanHelperOutputFailure detects exit-0 failure messages and ignores valid mode output', () => {
  assert.equal(
    isWlanHelperOutputFailure('Error: SetWlanOperationMode::myGUIDFromString error Failure', ''),
    true
  );
  assert.equal(isWlanHelperOutputFailure('SetWlanOperationMode error code = 50', ''), true);
  assert.equal(isWlanHelperOutputFailure('', 'Access is denied'), true);
  assert.equal(isWlanHelperOutputFailure('monitor\r\n', ''), false);
  assert.equal(isWlanHelperOutputFailure('managed', ''), false);
  assert.equal(isWlanHelperOutputFailure('', ''), false);
});

test('formatWindowsMonitorFailureMessage distinguishes admin, GUID, and MT7921AU NDIS rejection', () => {
  const bare = 'bbbbbbbb-1111-2222-3333-555555555555';

  const adminMsg = formatWindowsMonitorFailureMessage({
    interfaceName: 'Marx',
    afterMode: 'managed',
    adapterGuid: `{${bare}}`,
    chipset: 'MT7921AU',
    detail: 'error code = 5: Access is denied',
    isElevated: false,
  });
  assert.match(adminMsg, /Administrator rights required/i);
  assert.match(adminMsg, new RegExp(bare));

  const guidMsg = formatWindowsMonitorFailureMessage({
    interfaceName: 'Marx',
    afterMode: 'managed',
    adapterGuid: `{${bare}}`,
    chipset: 'MT7921AU',
    detail: 'Error: SetWlanOperationMode::myGUIDFromString error Failure',
    isElevated: true,
  });
  assert.match(guidMsg, /could not resolve a valid WLAN GUID/i);
  assert.match(guidMsg, new RegExp(bare));

  const ndisMsg = formatWindowsMonitorFailureMessage({
    interfaceName: 'Marx',
    afterMode: 'managed',
    adapterGuid: `{${bare}}`,
    chipset: 'MT7921AU',
    detail: 'error code = 50: The request is not supported',
    isElevated: true,
  });
  assert.match(ndisMsg, /rejected monitor mode/i);
  assert.match(ndisMsg, /wifit3/i);
  assert.match(ndisMsg, /WinUSB/i);
});

