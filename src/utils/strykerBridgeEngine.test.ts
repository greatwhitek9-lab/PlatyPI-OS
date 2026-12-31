import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PLATYPI_TOOL_CATALOG } from './platypiToolsAndA11y.ts';
import {
  buildStrykerToolLinkMatrix,
  evaluateToolAdapterReadiness,
  isExternalUsbAdapter,
  parseAdbDevicesOutput,
  parseStrykerPackageInfo,
  resolveToolAdapterRequirement,
} from './strykerBridgeEngine.ts';
import type { DetectedOsAdapter } from './sensorFusionEngine.ts';

describe('strykerBridgeEngine', () => {
  it('parses real adb devices -l output including unauthorized and ready phones', () => {
    const sample = `
List of devices attached
R5CT1234ABC            device usb:1-2 product:dm3qsq model:SM_S918U transport_id:4
192.168.1.44:5555      unauthorized transport_id:7
emulator-5554          offline transport_id:9
`;
    const parsed = parseAdbDevicesOutput(sample);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].state, 'device');
    assert.equal(parsed[0].model, 'SM S918U');
    assert.equal(parsed[1].state, 'unauthorized');
    assert.equal(parsed[2].state, 'offline');
  });

  it('detects installed Stryker package name and versionName accurately', () => {
    const pm = `
package:com.android.settings
package:com.zalexdev.stryker
package:com.termux
`;
    const dump = '    versionCode=42 minSdk=26 targetSdk=34\n    versionName=2.4.1-oss\n';
    const info = parseStrykerPackageInfo(pm, dump);
    assert.equal(info.installed, true);
    assert.equal(info.packageName, 'com.zalexdev.stryker');
    assert.equal(info.versionName, '2.4.1-oss');

    const missing = parseStrykerPackageInfo('package:com.android.chrome');
    assert.equal(missing.installed, false);
    assert.equal(missing.packageName, null);
  });

  it('blocks monitor-mode Stryker Wi-Fi tools when no external wifi-usb adapter is attached', () => {
    const handshakeTool = PLATYPI_TOOL_CATALOG.find((t) => t.id === 'stryker-handshake-mgr')!;
    const req = resolveToolAdapterRequirement(handshakeTool);
    assert.equal(req.level, 'required');
    assert.equal(req.kind, 'wifi-monitor-usb');

    // Internal Wi-Fi alone must NOT satisfy external monitor-mode requirement
    const internalOnly: DetectedOsAdapter[] = [
      {
        id: 'wifi0',
        name: 'Host Built-In Wi-Fi',
        kind: 'wifi-internal',
        transport: 'WIFI',
        interfaceOrPort: 'wlan0',
        active: true,
      },
    ];
    const blocked = evaluateToolAdapterReadiness(handshakeTool, internalOnly);
    assert.equal(blocked.ready, false);
    assert.equal(blocked.severity, 'blocked');
    assert.ok(blocked.requirement.recommendedHardware.length >= 2);

    // External USB Wi-Fi adapter satisfies requirement cleanly
    const withUsb: DetectedOsAdapter[] = [
      ...internalOnly,
      {
        id: 'wifi1',
        name: 'Alfa AWUS036ACH (USB)',
        kind: 'wifi-usb',
        transport: 'WIFI',
        interfaceOrPort: 'wlan1',
        active: true,
      },
    ];
    const ready = evaluateToolAdapterReadiness(handshakeTool, withUsb);
    assert.equal(ready.ready, true);
    assert.equal(ready.severity, 'ok');
    assert.equal(isExternalUsbAdapter(withUsb[1]), true);
    assert.equal(isExternalUsbAdapter(internalOnly[0]), false);
  });

  it('builds the live 18-tool StrykerOSS link matrix accurately', () => {
    const matrix = buildStrykerToolLinkMatrix(PLATYPI_TOOL_CATALOG, {
      checkedAtIso: '2026-12-28T10:00:00.000Z',
      platform: 'linux',
      adbAvailable: true,
      adbDevices: [{ serial: 'R5CT1234', state: 'device', model: 'Pixel 8', product: 'shiba', transportId: '1' }],
      authorizedAndroidSerial: 'R5CT1234',
      strykerPackage: { installed: true, packageName: 'com.zalexdev.stryker', versionName: '2.4.1' },
      bridgeConnected: true,
      adapters: [],
      externalAdapterCount: 0,
      hostBinaries: { nmap: true },
      note: 'Connected',
    });

    assert.equal(matrix.length, 18);
    assert.equal(matrix.find((m) => m.toolId === 'stryker-nmap-scanner')?.status, 'linked');
    assert.equal(matrix.find((m) => m.toolId === 'stryker-handshake-mgr')?.status, 'adapter-needed');
  });
});
