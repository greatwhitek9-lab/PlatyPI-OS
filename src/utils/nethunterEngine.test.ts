import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNetHunterAutonomousPlan,
  buildNetHunterSetupScript,
  buildNetHunterToolMatrix,
  evaluateCatalogToolNetHunterGate,
  evaluateNetHunterToolUsability,
  findAllowlistedNetHunterTool,
  isNetHunterPresent,
  NETHUNTER_TOOL_CATALOG,
  normalizeNetHunterStatus,
  parseNetHunterChrootOutput,
  parseNetHunterPackagesOutput,
  parseNetHunterToolProbeOutput,
  wrapNetHunterCommand,
  type NetHunterStatus,
} from './nethunterEngine.ts';

describe('nethunterEngine', () => {
  it('parses Android pm list packages output for Kali NetHunter suite and version', () => {
    const pm = `
package:com.android.settings
package:com.offsec.nethunter
package:com.offsec.nhterm
package:com.offsec.nethunter.kex
`;
    const dump = `  versionName=2025.2\n  versionCode=20250200`;
    const parsed = parseNetHunterPackagesOutput(pm, dump);
    assert.equal(parsed.nethunterApp, true);
    assert.equal(parsed.nhTerm, true);
    assert.equal(parsed.nhKex, true);
    assert.equal(parsed.nhStore, false);
    assert.equal(parsed.nethunterVersion, '2025.2');
    assert.equal(parsed.installedPackages.length, 3);
  });

  it('parses chroot path, kernel, arch, and HID gadgets cleanly', () => {
    const raw = `
CHROOT=/data/local/nhsystem/kali-arm64
KERNEL=5.15.148-kali-nethunter
ARCH=aarch64
HID=/dev/hidg0
HID=/dev/hidg1
HID=/etc/passwd
`;
    const info = parseNetHunterChrootOutput(raw, true);
    assert.equal(info.rootAvailable, true);
    assert.equal(info.chrootPath, '/data/local/nhsystem/kali-arm64');
    assert.equal(info.kernelRelease, '5.15.148-kali-nethunter');
    assert.equal(info.arch, 'aarch64');
    assert.deepEqual(info.hidGadgets, ['/dev/hidg0', '/dev/hidg1']);
  });

  it('parses binary probe results and plans autonomous missions with only available tools', () => {
    const probe = parseNetHunterToolProbeOutput('BIN:nmap=1\nBIN:iw=1\nBIN:hciconfig=1\nBIN:tshark=0\n');
    assert.ok(probe.availableBinaries.includes('nmap'));
    assert.ok(probe.availableBinaries.includes('iw'));
    assert.ok(probe.missingBinaries.includes('tshark'));

    const status: NetHunterStatus = {
      checkedAtIso: '2026-12-28T20:00:00.000Z',
      platform: 'linux',
      mode: 'adb-nethunter-root',
      netHunterPresent: true,
      adbAvailable: true,
      adbDevices: [],
      authorizedAndroidSerial: 'R5CT1234ABC',
      packages: {
        nethunterApp: true,
        nethunterVersion: '2025.2',
        nhTerm: true,
        nhKex: false,
        nhStore: false,
        nhSystem: true,
        installedPackages: ['com.offsec.nethunter'],
      },
      chroot: {
        rootAvailable: true,
        chrootPath: '/data/local/nhsystem/kali-arm64',
        kernelRelease: '5.15.148',
        arch: 'aarch64',
        hidGadgets: ['/dev/hidg0'],
      },
      availableBinaries: probe.availableBinaries,
      missingBinaries: probe.missingBinaries,
      adapters: [],
      externalAdapterCount: 0,
      gotchiAutoReady: true,
      note: 'Connected',
    };

    const matrix = buildNetHunterToolMatrix(status);
    const nmapItem = matrix.find((i) => i.id === 'nh-nmap')!;
    const tsharkItem = matrix.find((i) => i.id === 'nh-tshark')!;
    assert.equal(nmapItem.available, true);
    assert.equal(nmapItem.usable, true);
    assert.equal(nmapItem.unavailableReason, 'none');
    assert.equal(nmapItem.executionPath, 'nh-chroot-root');
    assert.match(nmapItem.wrappedCommand, /adb -s R5CT1234ABC shell "su -c 'nh -r nmap --version'"/);

    assert.equal(tsharkItem.available, false);
    assert.equal(tsharkItem.usable, false);
    assert.equal(tsharkItem.unavailableReason, 'tool-not-installed');
    assert.equal(tsharkItem.executionPath, 'unavailable');

    const plan = buildNetHunterAutonomousPlan(status, 'full-defensive');
    assert.equal(plan.blockedByMissingNetHunter, false);
    assert.equal(plan.runnableCount, 3);
    assert.ok(plan.skippedMissingCount > 0);
    assert.ok(plan.steps.every((s) => probe.availableBinaries.includes(s.binary)));
  });

  it('locks every NetHunter tool when NetHunter is absent even if host binaries are listed', () => {
    const offlineStatus: NetHunterStatus = {
      checkedAtIso: '2026-12-28T20:00:00.000Z',
      platform: 'linux',
      mode: 'offline',
      netHunterPresent: false,
      adbAvailable: false,
      adbDevices: [],
      authorizedAndroidSerial: null,
      packages: {
        nethunterApp: false,
        nethunterVersion: null,
        nhTerm: false,
        nhKex: false,
        nhStore: false,
        nhSystem: false,
        installedPackages: [],
      },
      chroot: {
        rootAvailable: false,
        chrootPath: null,
        kernelRelease: '6.6.0',
        arch: 'x64',
        hidGadgets: [],
      },
      availableBinaries: ['nmap', 'python3', 'uname'],
      missingBinaries: [],
      adapters: [],
      externalAdapterCount: 0,
      gotchiAutoReady: false,
      note: 'Offline',
    };

    assert.equal(isNetHunterPresent(offlineStatus), false);
    assert.equal(evaluateNetHunterToolUsability(offlineStatus, 'nmap').usable, false);
    assert.equal(
      evaluateNetHunterToolUsability(offlineStatus, 'nmap').reason,
      'nethunter-not-present'
    );

    const matrix = buildNetHunterToolMatrix(offlineStatus);
    assert.ok(matrix.every((t) => !t.usable && !t.available && t.unavailableReason === 'nethunter-not-present'));

    const plan = buildNetHunterAutonomousPlan(offlineStatus, 'full-defensive');
    assert.equal(plan.blockedByMissingNetHunter, true);
    assert.equal(plan.runnableCount, 0);
    assert.equal(plan.steps.length, 0);

    const nhCatalogGate = evaluateCatalogToolNetHunterGate('android-nethunter-rootless', offlineStatus);
    assert.equal(nhCatalogGate.gated, true);
    assert.equal(nhCatalogGate.usable, false);
    assert.equal(nhCatalogGate.reason, 'nethunter-not-present');

    const termuxGate = evaluateCatalogToolNetHunterGate('android-termux-shell', offlineStatus);
    assert.equal(termuxGate.gated, false);
    assert.equal(termuxGate.usable, true);
  });

  it('wraps commands safely across modes and only allows cataloged tools', () => {
    assert.equal(wrapNetHunterCommand('iw dev', 'local-nethunter'), 'iw dev');
    assert.equal(
      wrapNetHunterCommand('iw dev', 'adb-nethunter-rootless', '192.168.1.5:5555'),
      'adb -s 192.168.1.5:5555 shell "nh iw dev"'
    );
    assert.ok(findAllowlistedNetHunterTool('nh-nmap'));
    assert.equal(findAllowlistedNetHunterTool('arbitrary-shell'), null);
    assert.ok(NETHUNTER_TOOL_CATALOG.length >= 20);
    const rtl = findAllowlistedNetHunterTool('nh-rtl-power')!;
    assert.equal(rtl.binary, rtl.execFile);
  });

  it('generates valid setup scripts for root full and rootless KeX modes', () => {
    assert.match(buildNetHunterSetupScript('root-full'), /\/data\/local\/nhsystem/);
    assert.match(buildNetHunterSetupScript('rootless-kex'), /NetHunter Rootless/);
  });

  it('normalizes partial or malformed status payloads without throwing on missing packages/chroot', () => {
    assert.equal(normalizeNetHunterStatus(null), null);
    assert.equal(normalizeNetHunterStatus({ ok: false, error: 'offline' }), null);

    const partial = normalizeNetHunterStatus({ ok: true, mode: 'local-nethunter' });
    assert.ok(partial);
    assert.equal(partial.packages.nethunterApp, false);
    assert.equal(partial.chroot.chrootPath, null);
    assert.deepEqual(partial.availableBinaries, []);

    const gate = evaluateCatalogToolNetHunterGate(
      'android-nethunter-rootless',
      { mode: 'local-nethunter' } as unknown as NetHunterStatus
    );
    assert.equal(gate.gated, true);
    assert.equal(gate.usable, false);
    assert.equal(gate.reason, 'tool-not-installed');
  });
});
